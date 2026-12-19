import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { isValidDate, periodFromDate } from '@/lib/savings';

const uuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Identificador no válido.');

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,9}(?:[.,]\d{1,2})?$/, 'Introduce un importe válido (por ejemplo, 50,00).');

function parseAmount(value: string, options?: { allowZero?: boolean }): number {
  if (!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(value)) {
    throw new ActionError({ code: 'BAD_REQUEST', message: 'Introduce un importe válido (por ejemplo, 50,00).' });
  }
  const cents = Math.round(Number(value.replace(',', '.')) * 100);
  if (cents < 0 || (!options?.allowZero && cents === 0)) {
    throw new ActionError({
      code: 'BAD_REQUEST',
      message: options?.allowZero ? 'El importe no puede ser negativo.' : 'El importe debe ser mayor que cero.',
    });
  }
  if (options?.allowZero === false && cents <= 0) {
    throw new ActionError({ code: 'BAD_REQUEST', message: 'El importe debe ser mayor que cero.' });
  }
  return cents;
}

function fail(message = 'No se pudo guardar. Inténtalo de nuevo.'): never {
  throw new ActionError({ code: 'INTERNAL_SERVER_ERROR', message });
}

const projectShape = z.object({
  projectId: uuidSchema.optional(),
  name: z.string().trim().min(1, 'Escribe un nombre para el proyecto.').max(80, 'El nombre no puede superar los 80 caracteres.'),
  targetAmount: amountSchema,
  initialAmount: amountSchema,
  monthlyContribution: amountSchema,
  targetDate: z.string().nullish(),
});

export const savings = {
  createProject: defineAction({
    accept: 'form',
    input: projectShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para guardar ahorros.' });

      const targetCents = parseAmount(input.targetAmount);
      if (targetCents <= 0) throw new ActionError({ code: 'BAD_REQUEST', message: 'El objetivo debe ser mayor que cero.' });
      const initialCents = parseAmount(input.initialAmount, { allowZero: true });
      const monthlyCents = parseAmount(input.monthlyContribution, { allowZero: true });
      const targetDate = input.targetDate?.trim() || null;
      if (targetDate && !isValidDate(targetDate)) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Introduce una fecha objetivo válida.' });
      }

      const { data, error } = await context.locals.supabase
        .from('savings_projects')
        .insert({
          user_id: claims.sub,
          name: input.name,
          target_cents: targetCents,
          initial_amount_cents: initialCents,
          monthly_contribution_cents: monthlyCents,
          currency: 'EUR',
          target_date: targetDate,
        })
        .select('id')
        .single();

      if (error || !data) fail('No se pudo crear el proyecto de ahorro.');
      return { ok: true, projectId: data.id as string };
    },
  }),

  updateProject: defineAction({
    accept: 'form',
    input: projectShape,
    handler: async (input, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para editar ahorros.' });
      if (!input.projectId) throw new ActionError({ code: 'BAD_REQUEST', message: 'Falta el proyecto que quieres editar.' });

      const targetCents = parseAmount(input.targetAmount);
      if (targetCents <= 0) throw new ActionError({ code: 'BAD_REQUEST', message: 'El objetivo debe ser mayor que cero.' });
      const initialCents = parseAmount(input.initialAmount, { allowZero: true });
      const monthlyCents = parseAmount(input.monthlyContribution, { allowZero: true });
      const targetDate = input.targetDate?.trim() || null;
      if (targetDate && !isValidDate(targetDate)) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Introduce una fecha objetivo válida.' });
      }

      const { error } = await context.locals.supabase
        .from('savings_projects')
        .update({
          name: input.name,
          target_cents: targetCents,
          initial_amount_cents: initialCents,
          monthly_contribution_cents: monthlyCents,
          target_date: targetDate,
        })
        .eq('id', input.projectId)
        .eq('user_id', claims.sub);

      if (error) fail('No se pudo actualizar el proyecto de ahorro.');
      return { ok: true, projectId: input.projectId };
    },
  }),

  setArchived: defineAction({
    accept: 'form',
    input: z.object({ projectId: uuidSchema, archived: z.enum(['true', 'false']) }),
    handler: async ({ projectId, archived }, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para actualizar este proyecto.' });

      const { error } = await context.locals.supabase
        .from('savings_projects')
        .update({ archived_at: archived === 'true' ? new Date().toISOString() : null })
        .eq('id', projectId)
        .eq('user_id', claims.sub);

      if (error) fail('No se pudo actualizar el proyecto.');
      return { ok: true };
    },
  }),

  deleteProject: defineAction({
    accept: 'form',
    input: z.object({ projectId: uuidSchema }),
    handler: async ({ projectId }, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para eliminar este proyecto.' });

      const { error } = await context.locals.supabase
        .from('savings_projects')
        .delete()
        .eq('id', projectId)
        .eq('user_id', claims.sub);

      if (error) fail('No se pudo eliminar el proyecto.');
      return { ok: true };
    },
  }),

  addContribution: defineAction({
    accept: 'form',
    input: z.object({
      projectId: uuidSchema,
      amount: amountSchema,
      contributionDate: z.string(),
      note: z.string().trim().max(120, 'La nota no puede superar los 120 caracteres.').nullish(),
    }),
    handler: async ({ projectId, amount, contributionDate, note }, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para añadir aportes.' });
      if (!isValidDate(contributionDate)) {
        throw new ActionError({ code: 'BAD_REQUEST', message: 'Introduce una fecha válida para el aporte.' });
      }
      const amountCents = parseAmount(amount);
      if (amountCents <= 0) throw new ActionError({ code: 'BAD_REQUEST', message: 'El aporte debe ser mayor que cero.' });

      const { data: project } = await context.locals.supabase
        .from('savings_projects')
        .select('id')
        .eq('id', projectId)
        .eq('user_id', claims.sub)
        .maybeSingle();
      if (!project) throw new ActionError({ code: 'FORBIDDEN', message: 'No encontramos ese proyecto de ahorro.' });

      const { error } = await context.locals.supabase.from('savings_contributions').insert({
        user_id: claims.sub,
        project_id: projectId,
        amount_cents: amountCents,
        contribution_date: contributionDate,
        period: periodFromDate(contributionDate),
        note: note?.trim() || null,
      });

      if (error) fail('No se pudo guardar el aporte.');
      return { ok: true };
    },
  }),

  deleteContribution: defineAction({
    accept: 'form',
    input: z.object({ contributionId: uuidSchema }),
    handler: async ({ contributionId }, context) => {
      const claims = context.locals.claims;
      if (!claims) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Inicia sesión para eliminar el aporte.' });

      const { error } = await context.locals.supabase
        .from('savings_contributions')
        .delete()
        .eq('id', contributionId)
        .eq('user_id', claims.sub);

      if (error) fail('No se pudo eliminar el aporte.');
      return { ok: true };
    },
  }),
};
