import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { safeNextPath } from '@/lib/auth';
import { income } from './income';
import { expense } from './expense';
import { savings } from './savings';

const emailSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.email('Introduce un email válido.'),
);

const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(72, 'La contraseña no puede superar los 72 caracteres.');

const nextSchema = z.string().optional();

function isRateLimit(message: string): boolean {
  return message.includes('rate limit') || message.includes('too many');
}

export const server = {
  auth: {
    login: defineAction({
      accept: 'form',
      input: z.object({
        email: emailSchema,
        password: z.string().min(1, 'Introduce tu contraseña.'),
        next: nextSchema,
      }),
      handler: async ({ email, password, next }, context) => {
        const { data, error } = await context.locals.supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          if (error.code === 'email_not_confirmed') {
            throw new ActionError({
              code: 'FORBIDDEN',
              message: 'Confirma tu email antes de entrar. Revisa tu bandeja de entrada.',
            });
          }

          if (error.code === 'over_request_rate_limit' || isRateLimit(error.message)) {
            throw new ActionError({
              code: 'TOO_MANY_REQUESTS',
              message: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
            });
          }

          throw new ActionError({
            code: 'UNAUTHORIZED',
            message: 'Email o contraseña incorrectos.',
          });
        }

        if (!data.session) {
          throw new ActionError({
            code: 'INTERNAL_SERVER_ERROR',
            message: 'No se pudo iniciar sesión. Inténtalo de nuevo.',
          });
        }

        return { redirectTo: safeNextPath(next) };
      },
    }),

    register: defineAction({
      accept: 'form',
      input: z.object({
        fullName: z
          .string()
          .trim()
          .min(2, 'Escribe tu nombre.')
          .max(80, 'El nombre es demasiado largo.'),
        email: emailSchema,
        password: passwordSchema,
        acceptTerms: z
          .string()
          .optional()
          .refine((value) => value === 'on', {
            message: 'Debes aceptar los términos para continuar.',
          }),
        next: nextSchema,
      }),
      handler: async ({ fullName, email, password, next }, context) => {
        const redirectTo = `${context.url.origin}/auth/confirm?next=${encodeURIComponent(
          safeNextPath(next),
        )}`;

        const { data, error } = await context.locals.supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: redirectTo,
          },
        });

        if (error) {
          if (
            error.code === 'user_already_exists' ||
            error.message.toLowerCase().includes('already registered')
          ) {
            throw new ActionError({
              code: 'CONFLICT',
              message: 'Ya existe una cuenta con este email. Inicia sesión.',
            });
          }

          if (isRateLimit(error.message)) {
            throw new ActionError({
              code: 'TOO_MANY_REQUESTS',
              message: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
            });
          }

          throw new ActionError({
            code: 'BAD_REQUEST',
            message: 'No se pudo crear la cuenta. Inténtalo de nuevo.',
          });
        }

        if (data.session) {
          return { requiresConfirmation: false, redirectTo: safeNextPath(next), email };
        }

        return { requiresConfirmation: true, redirectTo: safeNextPath(next), email };
      },
    }),

    forgotPassword: defineAction({
      accept: 'form',
      input: z.object({ email: emailSchema }),
      handler: async ({ email }, context) => {
        // No revelamos si el email existe: siempre devolvemos el mismo resultado.
        await context.locals.supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${context.url.origin}/auth/confirm?next=${encodeURIComponent(
            '/reset-password',
          )}`,
        });

        return { ok: true };
      },
    }),

    resetPassword: defineAction({
      accept: 'form',
      input: z
        .object({
          password: passwordSchema,
          confirmPassword: z.string(),
        })
        .refine((value) => value.password === value.confirmPassword, {
          message: 'Las contraseñas no coinciden.',
          path: ['confirmPassword'],
        }),
      handler: async ({ password }, context) => {
        const {
          data: { user },
        } = await context.locals.supabase.auth.getUser();

        if (!user) {
          throw new ActionError({
            code: 'UNAUTHORIZED',
            message: 'Tu enlace ha caducado. Solicita uno nuevo.',
          });
        }

        const { error } = await context.locals.supabase.auth.updateUser({ password });

        if (error) {
          throw new ActionError({
            code: 'BAD_REQUEST',
            message:
              error.message.toLowerCase().includes('different')
                ? 'La nueva contraseña debe ser diferente a la anterior.'
                : 'No se pudo actualizar la contraseña. Inténtalo de nuevo.',
          });
        }

        await context.locals.supabase.auth.signOut({ scope: 'others' });

        return { ok: true };
      },
    }),
  },
  income,
  expense,
  savings,
};
