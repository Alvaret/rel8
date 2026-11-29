-- Usuario de pruebas para Rel8. Ejecutar manualmente en Supabase SQL Editor.
-- No es una migración: no se aplica automáticamente en despliegues.
--
-- Credenciales:
--   email: prueba@rel8.app
--   password: Rel8Test123!

begin;

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  last_sign_in_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  phone_change,
  phone_change_token,
  is_sso_user,
  is_anonymous
)
values (
  '00000000-0000-0000-0000-000000000000'::uuid,
  '11111111-1111-1111-1111-111111111111'::uuid,
  'authenticated',
  'authenticated',
  'prueba@rel8.app',
  extensions.crypt('Rel8Test123!', extensions.gen_salt('bf')),
  now(),
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', 'Usuario Prueba'),
  now(),
  now(),
  '',
  '',
  '',
  '',
  '',
  '',
  false,
  false
)
on conflict (id) do update set
  email = excluded.email,
  encrypted_password = excluded.encrypted_password,
  email_confirmed_at = excluded.email_confirmed_at,
  raw_app_meta_data = excluded.raw_app_meta_data,
  raw_user_meta_data = excluded.raw_user_meta_data,
  updated_at = excluded.updated_at;

insert into auth.identities (
  id,
  user_id,
  provider_id,
  provider,
  identity_data,
  last_sign_in_at,
  created_at,
  updated_at
)
values (
  gen_random_uuid(),
  '11111111-1111-1111-1111-111111111111'::uuid,
  '11111111-1111-1111-1111-111111111111'::text,
  'email',
  jsonb_build_object(
    'sub', '11111111-1111-1111-1111-111111111111',
    'email', 'prueba@rel8.app',
    'email_verified', true,
    'phone_verified', false
  ),
  now(),
  now(),
  now()
)
on conflict (provider_id, provider) do update set
  user_id = excluded.user_id,
  identity_data = excluded.identity_data,
  last_sign_in_at = excluded.last_sign_in_at,
  updated_at = excluded.updated_at;

insert into public.profiles (id, email, full_name, created_at, updated_at)
values (
  '11111111-1111-1111-1111-111111111111'::uuid,
  'prueba@rel8.app',
  'Usuario Prueba',
  now(),
  now()
)
on conflict (id) do update set
  email = excluded.email,
  full_name = excluded.full_name,
  updated_at = excluded.updated_at;

commit;
