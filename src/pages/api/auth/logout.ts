import type { APIRoute } from 'astro';

export const POST: APIRoute = async (context) => {
  const origin = context.request.headers.get('Origin');

  if (origin) {
    try {
      if (new URL(origin).origin !== context.url.origin) {
        return new Response('Forbidden', { status: 403 });
      }
    } catch {
      return new Response('Forbidden', { status: 403 });
    }
  }

  await context.locals.supabase.auth.signOut();

  return context.redirect('/login');
};
