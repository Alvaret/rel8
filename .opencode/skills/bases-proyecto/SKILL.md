---
name: Bases del proyecto
description: Inventario actual de Rel8 (stack, arquitectura, rutas, features) y principios base que debe respetar cualquier desarrollo posterior.
---

# Bases del proyecto Rel8

## 1. Qué es Rel8

Rel8 es un **centro de finanzas personales** mobile first, en español, para controlar ingresos, gastos mensuales, proyectos de ahorro, aportes extra de ahorro y un resumen agregado. **No es un banco**: no gestiona cuentas, tarjetas ni saldos reales; el `0,00 €` que aparece hoy es un placeholder de la UI anterior.

Mantiene la estética **Revolut**: fondo casi negro, superficies redondeadas, tipografía Inter, botones blancos y navegación inferior en las zonas privadas. Es una **PWA instalable** y se despliega en **Vercel** con Supabase como backend.

La fuente de verdad de **qué se va a construir** es `specs.md`. Este skill describe **qué ya existe**. Para reglas de código detalladas, carga el skill `patrones-app`.

## 2. Stack y versiones

| Pieza | Elección |
| --- | --- |
| Framework | Astro 7 con `output: 'server'` (SSR) |
| Adaptador | `@astrojs/vercel` (Node.js 24 en Vercel) |
| Auth / datos | Supabase hosted + `@supabase/ssr` + `@supabase/supabase-js` |
| CSS | Tailwind CSS 4 con tokens propios en `src/styles/global.css` |
| Tipos | TypeScript 6.0.3 (`@astrojs/check` no soporta TS 7) |
| PWA | `@vite-pwa/astro` v2 + `@vite-pwa/assets-generator` |
| Gestor | pnpm (usar siempre `pnpm`, nunca `npm install`) |

## 3. Configuración

`.env` (ignorado por Git) contiene:

```env
PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

- `PUBLIC_SUPABASE_ANON_KEY` se admite como fallback.
- **Nunca** usar `service_role` key ni poner secretos en variables `PUBLIC_*`.
- `src/lib/supabase/config.ts` valida las variables de forma perezosa para que `astro check` y `pnpm build` funcionen sin `.env`.

## 4. Mapa de archivos

| Archivo / carpeta | Responsabilidad |
| --- | --- |
| `astro.config.mjs` | SSR, adaptador Vercel, Tailwind, alias `@` → `src`, integración PWA |
| `tsconfig.json` | Astro strict + alias `@/*` |
| `src/env.d.ts` | Tipos de `ImportMetaEnv`, `App.Locals` y `virtual:pwa-register` |
| `src/middleware.ts` | Crea cliente Supabase por request, llama `getClaims()`, guarda `locals`, protege `/app`, aplica `Cache-Control: private, no-store` |
| `src/lib/supabase/server.ts` | Cliente SSR con cookies (`parseCookieHeader` + `setAll`) |
| `src/lib/supabase/browser.ts` | Cliente de navegador reutilizable (solo realtime / mutaciones puntuales) |
| `src/lib/supabase/config.ts` | Lectura validada de variables públicas |
| `src/lib/supabase/types.ts` | `AuthClaims` y `Profile` |
| `src/lib/auth.ts` | `safeNextPath`, `resolveDisplayName`, `firstName`, `initials`, `resolveAvatarUrl` |
| `src/lib/profile.ts` | `loadProfile()` con `maybeSingle()` y fallback a claims |
| `src/lib/client/forms.ts` | `readableError`, `showFormMessage`, `hideFormMessage`, `setSubmitting` |
| `src/actions/index.ts` | Astro Actions: `auth.login`, `auth.register`, `auth.forgotPassword`, `auth.resetPassword` |
| `src/pages/api/auth/google.ts` | Inicia OAuth de Google con `prompt=select_account` y propaga `next` |
| `src/pages/api/auth/logout.ts` | `signOut()` y redirect a `/login`, con comprobación de Origin |
| `src/pages/auth/callback.ts` | `exchangeCodeForSession(code)` para Google |
| `src/pages/auth/confirm.ts` | Confirma email / recovery con `token_hash` o `code` |
| `src/layouts/BaseLayout.astro` | `<head>`, metas PWA, fuente local, hide scrollbar y registro del service worker |
| `src/layouts/AuthLayout.astro` | Shell de páginas de auth con `px-safe pt-safe pb-safe` |
| `src/layouts/AppLayout.astro` | Shell privado con `BottomNav` |
| `src/components/ui/*` | Primitivos: `Button`, `Input`, `FormMessage`, `Icon`, `Logo` |
| `src/components/*` | Componentes de dominio: `Avatar`, `BottomNav`, `GoogleButton` |
| `src/pages/*.astro` | Páginas públicas: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/legal`, `/404` |
| `src/pages/app/*` | Páginas privadas: `/app`, `/app/actividad`, `/app/perfil` |
| `public/` | Iconos PWA generados, `offline.html`, fuente Inter local, `robots.txt` |
| `supabase/migrations/0001_profiles.sql` | Tabla `profiles`, RLS, trigger `on_auth_user_created`, `updated_at` |
| `supabase/seed_test_user.sql` | Usuario de pruebas `prueba@rel8.app` / `Rel8Test123!` |
| `README.md` | Guía exacta de configuración de Supabase, local y Vercel |

## 5. Estado implementado

### Público

- **Landing** `/`: hero Revolut, tarjeta demo con saldo `0,00 €` heredada del enfoque bancario (a sustituir por “Resumen del mes” en F-001), CTA a registro/login.
- **Login** `/login`: email + contraseña con Astro Actions, `next` seguro, enlace a recuperación y botón de Google.
- **Registro** `/register`: nombre, email, contraseña, aceptación de términos; panel de confirmación por email.
- **Recuperación** `/forgot-password`: `resetPasswordForEmail`, mensaje uniforme para no filtrar emails.
- **Nueva contraseña** `/reset-password`: requiere sesión temporal del link de recovery.
- **Legal** `/legal` y **404** `/404`.
- **Offline** `/offline.html` con estilo inline oscuro.

### Privado

- **Dashboard** `/app`: saludo con nombre, tarjeta saldo demo heredada (a sustituir por resumen de ingresos/gastos/ahorro), accesos rápidos, resumen de cuenta, aviso de contraseña actualizada.
- **Actividad** `/app/actividad`: estado vacío con icono y CTA.
- **Perfil** `/app/perfil`: avatar, email, miembro desde, seguridad y logout.

### Transversal

- Sesión en **cookies HTTP** managed por `@supabase/ssr`, con refresh en middleware.
- Protección de `/app` y redirección de páginas de auth si ya hay sesión.
- Google OAuth, confirmación de email y recovery con `token_hash`/`code`.
- PWA con `manifest.webmanifest`, `sw.js`, precache de icons/fuentes, `navigateFallback: '/offline.html'` y denylist de `/api/` y `/auth/`.
- Safe area iOS corregida: `black` status bar + utilities `calc(env(...) + margen)`.
- Scrollbar oculto globalmente.

## 6. Base de datos

- `public.profiles`: `id uuid PK → auth.users`, `email`, `full_name`, `avatar_url`, `created_at`, `updated_at`.
- RLS activado con policies `profiles_select_own` y `profiles_update_own` usando `(select auth.uid()) = id`.
- Trigger `on_auth_user_created` crea el perfil desde `raw_user_meta_data` (email o Google).
- Trigger `profiles_set_updated_at` mantiene `updated_at`.
- La UI cae a los claims del token si `profiles` no devuelve fila.
- Aún no existen tablas de dominio financiero (`income`, `expenses`, `savings_projects`, `savings_contributions`): se crearán con RLS cuando se implementen sus features.

## 7. Flujos críticos

1. **Login**: `auth.login` → `signInWithPassword` → `ActionError` en español → `redirectTo: safeNextPath(next)`.
2. **Registro**: `auth.register` → `signUp` con `emailRedirectTo: /auth/confirm?next=...` → panel de confirmación.
3. **Google**: `/api/auth/google?next=...` → Supabase OAuth → `/auth/callback?next=...` → `exchangeCodeForSession`.
4. **Recovery**: `/forgot-password` → email → `/auth/confirm?type=recovery&next=/reset-password` → `/reset-password` → `updateUser({ password })`.
5. **Logout**: `POST /api/auth/logout` → `signOut()` → `/login`.

## 8. Principios base

1. SSR primero: los datos del usuario se leen en servidor desde `Astro.locals.supabase`.
2. Autorización con `getClaims()` en middleware; **nunca** `getSession()` para decidir acceso.
3. Sesión en cookies, nunca `localStorage`.
4. Solo publishable key en frontend; service role jamás.
5. Todo mensaje de error al usuario en español y sin stack traces.
6. UI dark, minimalista, mobile first, `max-w-[440px]`, botones redondeados, safe areas respetadas.
7. Toda tabla nueva se crea con RLS habilitado desde la primera migración.
8. Toda ruta nueva privada vive bajo `/app` y comprueba `Astro.locals.claims` como defensa en profundidad.
9. Antes de entregar: `pnpm check` y `pnpm build` en verde.
10. `.env` nunca se commitea; los commits se hacen con `git` y `pnpm`, no con `npm`.
11. Rel8 no es un banco: el saldo `0,00 €` es un placeholder visual y debe sustituirse por un resumen derivado de ingresos, gastos y ahorro.
12. El modelo de producto se basa en ingresos, gastos mensuales, proyectos de ahorro, aportes extra y resumen; ningún importe se presenta como saldo bancario.

## 9. Cómo continuar

- `specs.md` define **qué** hacer (features e IDs `F-###`).
- Este skill define **qué ya hay**.
- El skill `patrones-app` define **cómo** escribirlo.
- El agente `Speculador` mantiene `specs.md`.
- El agente `Programador` implementa las features siguiendo los tres documentos anteriores.
