import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { AstroCookies } from 'astro';
import { getSupabaseConfig } from './config';

interface SupabaseServerClientOptions {
  request: Request;
  cookies: AstroCookies;
  /** Cabeceras de caché que Supabase pide aplicar a la respuesta. */
  headers?: Headers;
}

/**
 * Cliente de Supabase para el servidor. Lee y escribe la sesión en cookies,
 * por lo que cada petición conserva y refresca el token del usuario.
 */
export function createSupabaseServerClient({
  request,
  cookies,
  headers,
}: SupabaseServerClientOptions) {
  const { url, key } = getSupabaseConfig();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        const header = request.headers.get('Cookie') ?? '';
        return parseCookieHeader(header);
      },
      setAll(cookiesToSet, cacheHeaders) {
        for (const { name, value, options } of cookiesToSet) {
          cookies.set(name, value, options);
        }

        if (headers && cacheHeaders) {
          for (const [name, value] of Object.entries(cacheHeaders)) {
            headers.set(name, value);
          }
        }
      },
    },
  });
}
