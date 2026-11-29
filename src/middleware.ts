import { defineMiddleware } from 'astro:middleware';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { AuthClaims } from '@/lib/supabase/types';

/** Recursos estáticos que no necesitan sesión ni cliente de Supabase. */
const STATIC_ASSET_PATTERN =
  /^\/(?:_astro\/|favicon|icon\.svg|pwa-|maskable-|apple-touch-|manifest\.webmanifest|sw\.js|workbox-|offline\.html|robots\.txt)/;

const AUTH_PAGES = new Set(['/login', '/register', '/forgot-password']);

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;

  if (STATIC_ASSET_PATTERN.test(pathname)) {
    return next();
  }

  // Cabeceras que Supabase pide propagar cuando refresca el token.
  const cacheHeaders = new Headers();

  const supabase = createSupabaseServerClient({
    request: context.request,
    cookies: context.cookies,
    headers: cacheHeaders,
  });

  let claims: AuthClaims | null = null;

  try {
    const { data } = await supabase.auth.getClaims();
    claims = (data?.claims as AuthClaims | undefined) ?? null;
  } catch {
    claims = null;
  }

  context.locals.supabase = supabase;
  context.locals.claims = claims;

  const isPrivate = pathname === '/app' || pathname.startsWith('/app/');

  let response: Response;

  if (isPrivate && !claims) {
    response = context.redirect(`/login?next=${encodeURIComponent(pathname + search)}`);
  } else if (claims && AUTH_PAGES.has(pathname)) {
    response = context.redirect('/app');
  } else if (pathname === '/reset-password' && !claims) {
    response = context.redirect('/forgot-password');
  } else {
    response = await next();
  }

  for (const [name, value] of cacheHeaders) {
    response.headers.set(name, value);
  }

  if (!response.headers.has('Cache-Control')) {
    response.headers.set('Cache-Control', 'private, no-store');
  }

  return response;
});
