interface SupabaseConfig {
  url: string;
  key: string;
}

/**
 * Lee la configuración pública de Supabase.
 * Se valida de forma perezosa para que `astro check` y el build no fallen
 * cuando todavía no existe un `.env` local.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key =
    import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Faltan las variables PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copia .env.example a .env y rellena los valores de tu proyecto de Supabase.',
    );
  }

  return { url, key };
}
