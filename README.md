# Rel8

App web mobile first (Astro 7 SSR + Supabase + Tailwind 4) con login por email/contraseña y Google, sesión en cookies, PWA instalable y rutas privadas.

## 1. Crear el proyecto en Supabase (paso a paso)

1. Entra en https://supabase.com/dashboard y pulsa **New project**.
2. Elige tu **Organization**, un **Name** (por ejemplo `rel8`), una **Database Password** guárdala bien y una **Region** cercana (Europe West / Frankfurt).
3. Pulsa **Create new project** y espera 1-2 minutos a que esté listo.

### 1.1. Copiar la URL y la key

1. En el proyecto, abre **Project Settings** (engranaje abajo en el menú lateral) → **API**.
2. Copia **Project URL** (parece `https://abcdefgh.supabase.co`).
3. Copia la **Publishable key** (`sb_publishable_...`). Si tu proyecto aún solo muestra *anon key*, cópiala también; el código admite ambas.

### 1.2. Variables de entorno

En la raíz del proyecto, copia `.env.example` a `.env` y rellena:

```env
PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> La *service role key* **no** se usa: nunca la pongas en `PUBLIC_*` ni la subas al frontend.

### 1.3. Ejecutar la migración de perfiles

1. En el menú lateral abre **SQL Editor** → **New query**.
2. Pega todo el contenido de `supabase/migrations/0001_profiles.sql`.
3. Pulsa **Run**. Debes ver `Success. No rows returned`.
4. Comprueba en **Table Editor** que existe la tabla `public.profiles`.

### 1.3b. Ejecutar la migración de ingresos

1. En **SQL Editor** → **New query**, pega todo el contenido de `supabase/migrations/0002_income.sql`.
2. Pulsa **Run**. Debes ver `Success. No rows returned`.
3. Comprueba en **Table Editor** que existen `public.income_sources` y `public.income_entries`.

Sin esta migración el apartado `/app/ingresos` no podrá guardar ingresos.

### 1.4. Configurar Auth

En **Authentication → Sign In / Providers**:

1. Asegúrate de que **Email** está activo.
2. Activa **Confirm email** (recomendado).
3. En **Email** → *Secure password policy*, deja mínimo 8 caracteres o más.
4. Activa **Google** y rellena:
   - **Client ID** y **Client Secret** de Google Cloud (ver punto 1.5).
   - Deja **Skip nonce check** desactivado.
   - Copia el **Callback URL** que muestra Supabase (parece `https://abcdefgh.supabase.co/auth/v1/callback`).

En **Authentication → URL Configuration**:

1. **Site URL**:
   - Desarrollo: `http://localhost:4321`
   - Producción: `https://TU-DOMINIO.vercel.app`
2. **Redirect URLs** (añade una línea por cada una):
   - `http://localhost:4321/auth/callback`
   - `http://localhost:4321/auth/confirm`
   - `https://TU-DOMINIO.vercel.app/auth/callback`
   - `https://TU-DOMINIO.vercel.app/auth/confirm`

> En local, `context.url.origin` genera los `redirectTo`; estas URLs deben estar permitidas o Supabase rechazará el login con Google y los enlaces de email.

### 1.5. Google Cloud (OAuth)

1. Entra en https://console.cloud.google.com/apis/credentials → **Create credentials → OAuth client ID**.
2. Tipo: **Web application**. Nombre: `Rel8`.
3. En **Authorized redirect URIs** añade el Callback URL de Supabase del punto 1.4.
4. Copia **Client ID** y **Client secret** y pégalos en Supabase (Google provider).
5. En **OAuth consent screen**, configura el nombre de la app, usuario de prueba y, si aplica, publica la app.

### 1.6. Plantillas de email (recomendado)

En **Authentication → Email Templates**, para **Confirm signup** y **Reset password**, usa enlaces a nuestro endpoint con `TokenHash`:

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/app">Confirmar email</a>
```

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Restablecer contraseña</a>
```

Si no cambias las plantillas, el fallback con `code` sigue funcionando.

## 2. Ejecutar en local

```bash
pnpm install
cp .env.example .env   # rellena con tus valores
pnpm dev
```

Abre http://localhost:4321.

### URL de cambio de contraseña

El flujo de "Cambiar contraseña" desde `/app` usa `/reset-password`, que solicita un enlace de recuperación. Para probarlo:

1. Cierra sesión o usa otro navegador.
2. Entra en `/forgot-password` y escribe tu email.
3. Abre el enlace del correo → `/auth/confirm?...&type=recovery` → te lleva a `/reset-password` con la sesión temporal activa.

## 3. Desplegar en Vercel

1. Sube el proyecto a GitHub (el directorio actual aún no es repo Git; inicialízalo si quieres).
2. En https://vercel.com/new importa el repositorio. Vercel detecta Astro.
3. En **Environment Variables** añade:
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Despliega. El adaptador usa **Node.js 24** en Vercel.
5. Copia la URL de producción y vuelve a Supabase → **URL Configuration** para actualizar **Site URL** y **Redirect URLs** (punto 1.4).

## 4. Scripts

```bash
pnpm dev      # servidor local en :4321
pnpm check    # astro check (TypeScript)
pnpm build    # build SSR + service worker PWA
pnpm preview  # preview local del build
pnpm icons    # regenera iconos PWA desde public/icon.svg
```

## 5. Estructura relevante

- `src/middleware.ts`: refresca la sesión en cada request, protege `/app`, redirige las páginas de auth si ya hay sesión.
- `src/lib/supabase/server.ts`: cliente Supabase con cookies (`@supabase/ssr`).
- `src/actions/index.ts`: login, registro, recuperación y cambio de contraseña (Astro Actions + Zod).
- `src/actions/income.ts`: creación y edición de ingresos, generación de hijos y estado recibido (F-018).
- `src/pages/auth/callback.ts`: intercambia el `code` de Google por una sesión.
- `src/pages/auth/confirm.ts`: confirma email / recovery con `token_hash` o `code`.
- `src/pages/api/auth/logout.ts`: cierra la sesión y borra cookies.
- `supabase/migrations/0001_profiles.sql`: tabla `profiles`, trigger de creación y policies RLS.
- `supabase/migrations/0002_income.sql`: tablas `income_sources` e `income_entries`, RLS y generación de ocurrencias.

## 6. Notas de seguridad

- La verificación de sesión usa `getClaims()` (JWT verificado), no `getSession()`.
- Las cookies se escriben en el middleware y se propagan en las respuestas.
- Todas las respuestas llevan `Cache-Control: private, no-store`.
- El saldo "0,00 €" es un placeholder visual, marcado como **Demo**.
