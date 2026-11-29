import type { APIRoute } from 'astro';
import { safeNextPath } from '@/lib/auth';

const OTP_TYPES = new Set([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

export const GET: APIRoute = async (context) => {
  const params = context.url.searchParams;
  const tokenHash = params.get('token_hash');
  const type = params.get('type');
  const code = params.get('code');
  const next = safeNextPath(params.get('next'));

  if (params.get('error')) {
    return context.redirect('/login?error=confirm');
  }

  if (tokenHash && type && OTP_TYPES.has(type)) {
    const otpType = type as Parameters<
      typeof context.locals.supabase.auth.verifyOtp
    >[0]['type'];

    const { error } = await context.locals.supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });

    if (!error) {
      return context.redirect(next);
    }
  }

  if (code) {
    const { error } = await context.locals.supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return context.redirect(next);
    }
  }

  return context.redirect('/login?error=confirm');
};
