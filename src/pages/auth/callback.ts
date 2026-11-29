import type { APIRoute } from 'astro';
import { safeNextPath } from '@/lib/auth';

export const GET: APIRoute = async (context) => {
  const code = context.url.searchParams.get('code');
  const next = safeNextPath(context.url.searchParams.get('next'));

  if (!code) {
    return context.redirect('/login?error=oauth');
  }

  const { error } = await context.locals.supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return context.redirect('/login?error=oauth');
  }

  return context.redirect(next);
};
