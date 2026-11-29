import type { APIRoute } from 'astro';
import { safeNextPath } from '@/lib/auth';

export const GET: APIRoute = async (context) => {
  const next = safeNextPath(context.url.searchParams.get('next'));
  const redirectTo = new URL('/auth/callback', context.url.origin);
  redirectTo.searchParams.set('next', next);

  const { data, error } = await context.locals.supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectTo.toString(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });

  if (error || !data.url) {
    return context.redirect('/login?error=oauth');
  }

  return context.redirect(data.url);
};
