import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthClaims, Profile } from '@/lib/supabase/types';

/**
 * Carga el perfil del usuario autenticado. Si la tabla todavía no existe
 * o RLS no devuelve filas, se usa null y la UI cae a los claims del token.
 */
export async function loadProfile(
  supabase: SupabaseClient,
  claims: AuthClaims,
): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select('id, email, full_name, avatar_url, created_at, updated_at')
    .eq('id', claims.sub)
    .maybeSingle();

  return (data as Profile | null) ?? null;
}
