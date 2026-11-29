import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

let client: SupabaseClient | undefined;

/**
 * Cliente de Supabase para el navegador. Reutiliza la sesión guardada en
 * cookies y sirve para realtime, suscripciones o mutaciones puntuales.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (client) return client;

  const { url, key } = getSupabaseConfig();
  client = createBrowserClient(url, key);

  return client;
}
