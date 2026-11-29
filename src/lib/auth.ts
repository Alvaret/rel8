import type { AuthClaims, Profile } from '@/lib/supabase/types';

/** Evita redirecciones abiertas: solo se permiten rutas internas. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return '/app';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/app';
  }

  return value;
}

/** Nombre visible a partir del perfil o de los claims del token. */
export function resolveDisplayName(
  profile: Pick<Profile, 'full_name' | 'email'> | null,
  claims: AuthClaims | null,
): string {
  const metadataName = claims?.user_metadata?.full_name;

  if (profile?.full_name?.trim()) return profile.full_name.trim();
  if (typeof metadataName === 'string' && metadataName.trim()) return metadataName.trim();

  const email = profile?.email ?? claims?.email;
  if (email) return email.split('@')[0] ?? 'Ahí';

  return 'Ahí';
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return 'R';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();

  return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}

/** Avatar del perfil o, si no existe, el de Google. */
export function resolveAvatarUrl(
  profile: Pick<Profile, 'avatar_url'> | null,
  claims: AuthClaims | null,
): string | null {
  if (profile?.avatar_url) return profile.avatar_url;

  const metadata = claims?.user_metadata;
  const avatar = metadata?.avatar_url ?? metadata?.picture;

  return typeof avatar === 'string' && avatar.length > 0 ? avatar : null;
}
