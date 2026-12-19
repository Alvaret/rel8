# Especificación de Rel8

> Última actualización: 19 de diciembre de 2026

## Estado actual

Rel8 es un centro de finanzas personales mobile first, en español, para controlar ingresos, gastos mensuales, proyectos de ahorro, aportes extra de ahorro y un resumen agregado. No es un banco: no gestiona cuentas, tarjetas ni importes reales de ninguna entidad.

Ya están implementadas la landing pública, el registro y login con email/contraseña, Google OAuth, la recuperación y cambio de contraseña, el cierre de sesión, el dashboard privado, la pantalla de actividad (aún vacía), el perfil, legal, 404 y la página offline. La sesión se gestiona en cookies SSR verificadas en middleware con `getClaims()`, y la app es una PWA instalable desplegada en Vercel.

El modelo financiero existe en código: `0002_income.sql`, `0003_expenses.sql` y `0004_savings.sql` definen ingresos, gastos y ahorro con RLS, con actions y rutas bajo `/app/ingresos`, `/app/gastos` y `/app/ahorros`; las migraciones siguen pendientes de aplicar en Supabase. La landing `/` ya muestra el «Resumen del mes» (F-001).

El usuario ha confirmado un cambio de navegación y home que **está pendiente de implementar**: la barra inferior pasa a solo Inicio / Gestión / Perfil; `/app` será la nueva home «Inicio» con tres slides deslizables (Resumen / Ahorros / Gastos) y selector de mes `YYYY-MM`; el dashboard actual de `/app` se mueve a `/app/gestion` como «Gestión», con accesos a Ingresos, Gastos, Ahorros, Actividad y Perfil. Las rutas CRUD existentes se mantienen.

Pendiente: implementar F-008 (nuevo Inicio), F-023 (Gestión), F-024 (slide Ahorros), F-025 (slide Gastos) y F-026 (barra inferior), y ajustar F-022 para alimentar el slide Resumen; además, aplicar las migraciones en Supabase y cerrar las decisiones de dominio abiertas al final de este documento.

## Principios

- Rel8 no es un banco: ningún importe se presenta como saldo bancario; todo se deriva de ingresos, gastos y ahorro registrados por el usuario.
- SSR primero; los datos privados se leen en servidor desde `Astro.locals.supabase`.
- Autorización con `getClaims()` en middleware, nunca con `getSession()`.
- Sesión en cookies, nunca en `localStorage`.
- Solo publishable key en frontend; service role key prohibida.
- Todos los importes se almacenan como enteros en céntimos y se muestran en EUR con formato español (p. ej. `1.234,56 €`); nunca como coma flotante en la base de datos.
- Todo período se identifica con `YYYY-MM` (mes natural).
- Toda tabla nueva se crea con RLS activado desde la primera migración y policies que comparan `user_id` con `(select auth.uid())`.
- El resumen es derivado: se calcula a partir de los registros de ingresos, gastos y ahorro; no se almacena como dato de entrada ni se edita manualmente.
- UI en español, dark, minimalista, mobile first, `max-w-[440px]` y estética Revolut, con safe areas respetadas.
- La navegación inferior consta solo de Inicio (`/app`), Gestión (`/app/gestion`) y Perfil (`/app/perfil`); Ingresos, Gastos, Ahorros y Actividad se alcanzan desde Gestión, no desde la barra.
- La home `/app` es mobile first con scroll-snap horizontal: tres slides (Resumen / Ahorros / Gastos) que comparten un único mes seleccionable en `YYYY-MM`, con defecto el mes actual.
- Los resúmenes del Inicio son derivados de registros del usuario (aportes y ocurrencias con su `period`), nunca saldos bancarios ni estados nuevos no registrados.
- `pnpm check` y `pnpm build` deben pasar antes de entregar cualquier feature.
- `.env` nunca se versiona.

## Features

### Implementadas

#### F-001 · Landing pública
- **Estado:** implementada
- **Usuario:** visitante no autenticado
- **Descripción:** presentación de Rel8 como centro de finanzas personales. El hero «Tus finanzas. En un solo sitio.» comunica control de ingresos, gastos y ahorro; la tarjeta muestra un «Resumen del mes» con Ingresos, Gastos y Ahorro y el pie «Proyectos de ahorro · 0 activos», sin importes de cuenta. Redirige a `/app` si ya hay sesión.
- **Rutas / archivos:** `/`, `src/pages/index.astro`
- **Criterios de aceptación:**
  - [x] Se ve correctamente en móvil y escritorio.
  - [x] Con sesión activa redirige a `/app`.
  - [x] Incluye enlace a términos y privacidad.
  - [x] El hero dice «Tus finanzas. En un solo sitio.» y la descripción menciona ingresos, gastos del mes y proyectos de ahorro.
  - [x] La tarjeta muestra el título «Resumen del mes» y tres conceptos etiquetados: Ingresos, Gastos y Ahorro.
  - [x] La tarjeta incluye el pie «Proyectos de ahorro · 0 activos».
  - [x] No aparece el texto «Saldo disponible» ni ningún importe presentado como saldo; los `0,00 €` son ejemplos de los tres conceptos del resumen.
  - [x] No aparecen elementos de tarjeta bancaria (p. ej. `•••• 4821`, icono de tarjeta).
  - [x] El distintivo `Demo` acompaña a los importes de ejemplo del resumen, no a un saldo.
- **Notas:** los importes de ejemplo se formatean en EUR con dos decimales; el resumen real se deriva en F-022. `pnpm check` y `pnpm build` pasan con este cambio.

#### F-002 · Registro con email
- **Estado:** implementada
- **Usuario:** visitante que quiere crear cuenta
- **Descripción:** formulario con nombre completo, email, contraseña y aceptación de términos. Tras `signUp` muestra un panel para confirmar el email.
- **Rutas / archivos:** `/register`, `src/actions/index.ts` (`auth.register`), `src/pages/auth/confirm.ts`
- **Criterios de aceptación:**
  - [x] Valida email, nombre (2-80), contraseña (8-72) y términos.
  - [x] Envía `emailRedirectTo` a `/auth/confirm?next=...`.
  - [x] Muestra mensaje de revisar correo si no hay sesión inmediata.
  - [x] Errores en español (`CONFLICT`, `TOO_MANY_REQUESTS`, `BAD_REQUEST`).
- **Notas:** sin cambios por el nuevo dominio.

#### F-003 · Login con email y contraseña
- **Estado:** implementada
- **Usuario:** usuario registrado
- **Descripción:** formulario con email y contraseña que crea la sesión en cookies y respeta el parámetro `next`.
- **Rutas / archivos:** `/login`, `src/actions/index.ts` (`auth.login`), `src/lib/auth.ts`
- **Criterios de aceptación:**
  - [x] Credenciales inválidas devuelven `UNAUTHORIZED` en español.
  - [x] Email sin confirmar devuelve `FORBIDDEN`.
  - [x] `next` se sanitiza con `safeNextPath()` (sin redirecciones abiertas).
  - [x] Si ya hay sesión, el middleware redirige a `/app`.

#### F-004 · Google OAuth
- **Estado:** implementada
- **Usuario:** usuario con cuenta de Google
- **Descripción:** botón que inicia `signInWithOAuth` con `prompt=select_account`, intercambia el código en `/auth/callback` y conserva `next`.
- **Rutas / archivos:** `/api/auth/google`, `/auth/callback`, `src/components/GoogleButton.astro`
- **Criterios de aceptación:**
  - [x] El destino posterior al login se propaga en `redirectTo`.
  - [x] El callback usa `exchangeCodeForSession(code)`.
  - [x] Errores de OAuth redirigen a `/login?error=oauth`.

#### F-005 · Recuperación de contraseña
- **Estado:** implementada
- **Usuario:** usuario que olvidó su contraseña
- **Descripción:** envía un email de recovery y siempre muestra el mismo mensaje para no revelar si el email existe.
- **Rutas / archivos:** `/forgot-password`, `src/actions/index.ts` (`auth.forgotPassword`)
- **Criterios de aceptación:**
  - [x] `redirectTo` apunta a `/auth/confirm?next=/reset-password`.
  - [x] La respuesta es idéntica para emails existentes y no existentes.
  - [x] Mensaje final en español con aviso de spam.

#### F-006 · Cambio de contraseña
- **Estado:** implementada
- **Usuario:** usuario con sesión temporal de recovery o autenticado
- **Descripción:** valida nueva contraseña y repetición, llama a `updateUser({ password })` y cierra otras sesiones.
- **Rutas / archivos:** `/reset-password`, `src/actions/index.ts` (`auth.resetPassword`)
- **Criterios de aceptación:**
  - [x] Requiere claims; si no, redirige a `/forgot-password`.
  - [x] Valida coincidencia de contraseñas y mínimo 8 caracteres.
  - [x] Tras guardar redirige a `/app?updated=password`.
  - [x] El dashboard muestra confirmación visual.

#### F-007 · Cierre de sesión
- **Estado:** implementada
- **Usuario:** usuario autenticado
- **Descripción:** endpoint POST que hace `signOut()` y vuelve a `/login`, validando el `Origin`.
- **Rutas / archivos:** `POST /api/auth/logout`, `src/pages/app/perfil.astro`
- **Criterios de aceptación:**
  - [x] Solo acepta peticiones del mismo origen.
  - [x] Elimina las cookies de sesión.
  - [x] Redirige a `/login`.

#### F-009 · Actividad
- **Estado:** implementada (placeholder)
- **Usuario:** usuario autenticado
- **Descripción:** pantalla de estado vacío preparada para mostrar el listado de ingresos y gastos del usuario; no muestra movimientos bancarios. Se mantiene como está: ya no aparece en la barra inferior y solo se enlaza desde Gestión (`/app/gestion`, F-023).
- **Rutas / archivos:** `/app/actividad`, `src/pages/app/actividad.astro`, `src/components/BottomNav.astro` (sin enlace a Actividad, F-026)
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp%2Factividad`.
  - [x] Estado vacío claro con CTA «Volver al inicio» a `/app`.
  - [ ] El texto del estado vacío habla de «ingresos y gastos» y no de «movimientos» ni de actividad bancaria.
  - [ ] Sustituir el estado vacío por el listado real de ingresos y gastos cuando existan F-018 y F-019.
  - [ ] La ruta `/app/actividad` no figura en la barra inferior; el único acceso desde la navegación principal es el enlace «Actividad» en `/app/gestion`.
- **Notas:** la sustitución completa se especifica en F-016. La ruta CRUD `/app/actividad` se conserva sin cambios funcionales.

#### F-010 · Perfil
- **Estado:** implementada
- **Usuario:** usuario autenticado
- **Descripción:** avatar, email, fecha de miembro, enlace a cambio de contraseña, sección de seguridad y logout.
- **Rutas / archivos:** `/app/perfil`, `src/pages/app/perfil.astro`, `src/lib/profile.ts`
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp%2Fperfil`.
  - [x] Cae a claims si `profiles` no tiene fila.
  - [x] Ancla `#seguridad` funciona desde Gestión (`/app/gestion`), que sustituye al antiguo dashboard como origen del enlace.
  - [x] Botón de cerrar sesión usa `POST /api/auth/logout`.

#### F-011 · PWA instalable y offline
- **Estado:** implementada
- **Usuario:** usuario móvil
- **Descripción:** manifest, iconos generados, service worker con precache y fallback offline.
- **Rutas / archivos:** `astro.config.mjs`, `public/`, `public/offline.html`, `src/layouts/BaseLayout.astro`
- **Criterios de aceptación:**
  - [x] `manifest.webmanifest` expone nombre, colores, `start_url: /app` e iconos.
  - [x] `sw.js` precachea iconos, fuente y `offline.html`.
  - [x] `/api/` y `/auth/` quedan fuera del fallback de navegación.
  - [x] El service worker se registra solo en producción con `autoUpdate`.
  - [x] Safe area iOS y scrollbar oculto aplicados.

#### F-012 · Legal y 404
- **Estado:** implementada (borrador legal)
- **Usuario:** visitante
- **Descripción:** página de términos/privacidad y página de error 404 con estilo de la app.
- **Rutas / archivos:** `/legal`, `/404`, `src/pages/legal.astro`, `src/pages/404.astro`
- **Criterios de aceptación:**
  - [x] Accesibles sin sesión.
  - [x] Usan el mismo sistema visual.
  - [ ] Sustituir los textos legales borrador por los definitivos.

#### F-013 · Seguridad de sesión en middleware
- **Estado:** implementada
- **Usuario:** todos
- **Descripción:** verificación JWT por request, protección de `/app`, redirect de páginas de auth con sesión y cabeceras privadas.
- **Rutas / archivos:** `src/middleware.ts`, `src/lib/supabase/server.ts`, `src/env.d.ts`
- **Criterios de aceptación:**
  - [x] `getClaims()` se ejecuta en cada petición no estática.
  - [x] `locals.supabase` y `locals.claims` disponibles en páginas/actions.
  - [x] `/app` sin sesión → 302 a login con `next`.
  - [x] `Cache-Control: private, no-store` en todas las respuestas.
  - [x] Cabeceras de caché de Supabase se propagan al refrescar token.

#### F-014 · Perfiles y RLS
- **Estado:** implementada
- **Usuario:** usuario autenticado
- **Descripción:** tabla `public.profiles` ligada a `auth.users`, creada automáticamente al registrarse y protegida por RLS.
- **Rutas / archivos:** `supabase/migrations/0001_profiles.sql`, `src/lib/profile.ts`, `supabase/seed_test_user.sql`
- **Criterios de aceptación:**
  - [x] Trigger `on_auth_user_created` crea el perfil desde metadata.
  - [x] Policies `profiles_select_own` y `profiles_update_own`.
  - [x] `updated_at` se mantiene automáticamente.
  - [x] Usuario de pruebas documentado en `seed_test_user.sql`.
- **Notas:** las tablas del dominio financiero se crearán en migraciones nuevas con RLS por `user_id` (F-018 a F-021).

#### F-015 · Configuración y despliegue
- **Estado:** implementada
- **Usuario:** equipo de desarrollo
- **Descripción:** entorno local y Vercel con variables públicas, README con pasos exactos de Supabase y Google OAuth.
- **Rutas / archivos:** `.env.example`, `README.md`, `package.json`, `opencode.jsonc`
- **Criterios de aceptación:**
  - [x] `pnpm dev`, `pnpm check`, `pnpm build`, `pnpm icons` disponibles.
  - [x] `.env` ignorado por Git; `.env.example` versionado.
  - [x] README cubre creación de proyecto, migración, Auth, Google, emails y Vercel.
  - [x] Repo remoto `Alvaret/rel8` con rama `main`.

#### F-018 · Ingresos
- **Estado:** implementada
- **Usuario:** usuario autenticado
- **Descripción:** apartado `/app/ingresos` para crear ingresos **puntuales** y **periódicos**. Cada ingreso periódico genera todos sus hijos/ocurrencias hasta una fecha fin obligatoria. Cada hijo tiene fecha prevista, importe y estado **recibido / pendiente**, que se puede marcar y desmarcar. Los ingresos se pueden editar, incluido el importe con efecto «desde un mes concreto».
- **Rutas / archivos:** `/app/ingresos` (`index.astro`, `nuevo.astro`, `[id].astro`, `[id]/editar.astro`), `supabase/migrations/0002_income.sql`, `src/actions/income.ts` y `src/actions/index.ts` (`income.create`, `income.updateSource`, `income.toggleReceived`, `income.updateEntryAmount`), `src/lib/income.ts`, `src/lib/supabase/types.ts`, `src/lib/client/income.ts`, `src/components/income/` (`PeriodPicker.astro`, `RadioChips.astro`, `SourceCard.astro`, `EntryCard.astro`), `src/components/BottomNav.astro` (sin enlace a Ingresos; se accede desde Gestión, F-026), `src/components/ui/Input.astro`.

**Modelo de datos**

`income_sources` (plantilla del ingreso):

| Campo | Regla |
| --- | --- |
| `id`, `user_id` | PK + RLS por `auth.uid()` |
| `name` | 1-80 |
| `amount_cents` | > 0, importe base de la plantilla |
| `currency` | defecto `EUR` |
| `type` | `one_time` / `recurring` |
| `recurrence` | `monthly` / `selected_months` si es recurrente |
| `start_period` | `YYYY-MM` |
| `end_period` | `YYYY-MM`, **obligatorio** |
| `selected_months` | `smallint[]` 1-12 si aplica |
| `created_at`, `updated_at` | timestamptz |

`income_entries` (hijos / ocurrencias):

| Campo | Regla |
| --- | --- |
| `id`, `user_id`, `source_id` | PK + RLS + FK |
| `amount_cents` | importe efectivo del hijo |
| `uses_template_amount` | boolean; si `true`, hereda `income_sources.amount_cents` |
| `expected_date` | date, **obligatorio también en puntuales** |
| `period` | `YYYY-MM` |
| `received_at` | timestamptz nullable; null = pendiente, se puede alternar |

**Comportamiento**

- Al crear un ingreso recurrente se generan **todos los hijos** desde `start_period` hasta `end_period` (inclusive). En `selected_months` solo se generan los meses elegidos.
- Al editar:
  - Se pueden cambiar nombre, fechas, meses e importe.
  - Si cambia el importe, el formulario pregunta «¿desde cuándo?»; el nuevo importe se aplica a los hijos pendientes desde ese periodo en adelante. Los hijos ya recibidos no se modifican.
  - Si se amplía `end_period`, se generan los hijos nuevos que faltaban; nunca se duplican periodos existentes.
  - Si cambia el calendario, se recalculan solo los hijos **pendientes**; los recibidos se conservan.
- Importe por hijo: cada ocurrencia puede usar el importe de la plantilla o tener un importe propio para ese mes concreto.
- Recibido: botón que alterna `received_at` entre `null` y `now()`. Se puede desmarcar.

**UI**

- `/app/ingresos` (privada, enlazada desde `/app/gestion` —F-023— y no desde la barra inferior —F-026—; icono `receive` en el acceso de Gestión):
  - Cards de ingresos recurrentes con nombre, importe, «Próximo ingreso: <fecha>» y «Hasta <mes/año>».
  - Card contenedora **Ingresos puntuales** con todos los ingresos no periódicos, su fecha prevista y estado.
- `/app/ingresos/[id]`:
  - Detalle del ingreso con botón **Editar**.
  - Cards con **todos sus hijos**, fecha prevista, importe y estado recibido/pendiente, con toggle.
- Formulario nuevo: nombre, importe, tipo, periodicidad, selector mes/año de inicio y fin obligatorio, meses seleccionados si aplica, fecha prevista si es puntual.
- Formulario de edición: mismos campos + selector «Desde cuándo aplica el nuevo importe».

**Criterios de aceptación**

- [x] `end_period` es obligatorio al crear y editar.
- [x] Se generan todos los hijos hasta `end_period`; al ampliarlo aparecen solo los nuevos.
- [x] Cada hijo muestra fecha prevista, importe y estado recibido/pendiente.
- [x] «Marcar como recibido» y «Desmarcar» funcionan y son idempotentes.
- [x] El detalle del ingreso lista todos sus hijos.
- [x] Editar importe pregunta «desde cuándo» y no altera hijos ya recibidos.
- [x] Un hijo puede tener importe propio distinto de la plantilla.
- [x] La card de ingresos puntuales agrupa todos los `one_time` con fecha prevista.
- [x] RLS por `user_id`, importes en céntimos y periodos `YYYY-MM`.
- [x] `pnpm check` y `pnpm build` en verde.

- **Dependencias:** F-013, F-014, F-016, F-022, F-008, F-023.
- **Notas:** Decisiones ya resueltas con el usuario: fin obligatorio (editable después); todos los hijos generados al crear y al ampliar el fin; se puede desmarcar; importe por hijo editable desde la plantilla; ingresos puntuales con fecha prevista y estado recibido/pendiente. Tras el cambio de navegación, Ingresos sale de la barra inferior y se enlaza desde Gestión (F-023/F-026); las rutas CRUD no cambian. Requiere ejecutar `supabase/migrations/0002_income.sql` en el SQL Editor de Supabase antes de usar la feature. `pnpm check` y `pnpm build` en verde; rutas privadas verificadas con 302 a `/login?next=...`.

### En progreso

#### F-008 · Inicio (home con resumen mensual deslizable)
- **Estado:** en progreso (contenido nuevo pendiente; la ruta `/app` ya existe)
- **Usuario:** usuario autenticado
- **Descripción:** nueva home que se ve al entrar, en `/app`. Muestra tres slides deslizables por swipe (scroll-snap, mobile first): **Resumen** (F-022), **Ahorros** (F-024) y **Gastos** (F-025). Un selector de mes compartido por los tres slides permite elegir el periodo en formato `YYYY-MM`, con defecto el mes actual. Sustituye al antiguo dashboard, que se traslada a `/app/gestion` (F-023).
- **Rutas / archivos previstos:** `/app`, `src/pages/app/index.astro` (reemplazo del dashboard actual), `src/layouts/AppLayout.astro`, componentes nuevos bajo `src/components/home/` (contenedor de slides, selector de mes), `src/components/BottomNav.astro` (ver F-026).
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp`.
  - [ ] `/app` muestra los tres slides en orden Resumen / Ahorros / Gastos y se puede navegar entre ellos con swipe horizontal mediante scroll-snap.
  - [ ] Un selector de mes compartido fija el `period` (formato `YYYY-MM`) usado por los tres slides; por defecto selecciona el mes actual y al cambiarlo se recalculan los tres slides sin recargar la página.
  - [ ] El slide Resumen muestra los totales del mes seleccionado (ingresos, gastos y ahorro), un gráfico simple en SVG sin librería (barras o donut) y un desglose, alimentados por F-022.
  - [ ] Los importes del Inicio son datos derivados de registros del usuario y no se presentan como saldo bancario: no aparecen «Saldo disponible», el fondo fijo `0,00 €` como saldo ni iconografía de tarjeta bancaria.
  - [ ] Sin registros en el mes, cada total muestra `0,00 €` con etiqueta «sin datos» y los slides muestran estados vacíos en español.
  - [ ] La home usa `px-safe pt-safe` y respeta la safe area inferior por encima de la barra de navegación.
  - [ ] `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-022 (totales del slide Resumen), F-023 (antigua home reubicada), F-024 y F-025 (slides), F-026 (barra inferior).
- **Notas:** F-008 conserva el ID del antiguo dashboard, pero su contenido cambia por completo: el saludo/avatar/accesos rápidos/seguridad pasan a F-023. No se introduce ninguna tabla nueva; todo se deriva de las tablas de F-018, F-019, F-020 y F-021. Los importes reales dependen de que las migraciones estén aplicadas en Supabase.

#### F-023 · Gestión (antigua home)
- **Estado:** en progreso (contenido implementado hoy en `/app`; pendiente de trasladar a `/app/gestion` y reenlazar)
- **Usuario:** usuario autenticado
- **Descripción:** pantalla `/app/gestion`, denominada «Gestión», que conserva el contenido del dashboard actual (saludo personalizado, avatar, accesos rápidos y sección de cuenta/seguridad) y actúa como hub de las rutas CRUD: desde ella se enlaza a Ingresos, Gastos, Ahorros, Actividad y Perfil. Es el destino del antiguo dashboard cuando `/app` pasa a ser el Inicio de F-008.
- **Rutas / archivos previstos:** `/app/gestion`, `src/pages/app/gestion.astro` (mover/duplicar el contenido actual de `src/pages/app/index.astro`), `src/layouts/AppLayout.astro`, `src/components/BottomNav.astro` (ver F-026).
- **Criterios de aceptación:**
  - [x] El contenido (saludo con nombre derivado de `profiles` o claims, avatar con imagen de perfil/Google o iniciales, sección de cuenta/seguridad y aviso de contraseña actualizada) ya está implementado en el dashboard actual.
  - [x] El aviso «Contraseña actualizada correctamente.» se muestra cuando llega `?updated=password` (F-006).
  - [ ] Existe la ruta privada `/app/gestion` con el contenido anterior del dashboard; sin sesión redirige a `/login?next=%2Fapp%2Fgestion`.
  - [ ] Muestra accesos explícitos a `/app/ingresos`, `/app/gastos`, `/app/ahorros`, `/app/actividad` y `/app/perfil` (y `/app/perfil#seguridad` cuando aplique).
  - [ ] Los enlaces «Ayuda» a `/legal` y el pie de versión se conservan.
  - [ ] Usa `px-safe pt-safe pb-8` y deja espacio para la barra inferior (F-026), donde «Gestión» aparece activa en esta ruta.
  - [ ] Las rutas CRUD destino siguen siendo `/app/ingresos*`, `/app/gastos*`, `/app/ahorros*` y `/app/actividad`, sin cambios de ruta.
  - [ ] `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-008 (libera `/app`), F-026 (barra inferior), F-013, F-010
- **Notas:** no se crean tablas ni acciones nuevas: es un cambio de ruta y de enlaces. El contenido ya existente se reutiliza; conviene eliminar la tarjeta de saldo demo heredada si aún queda al trasladarlo, en coherencia con F-008. El enlace a `#seguridad` que antes partía del dashboard ahora parte de Gestión (F-010).

### Propuestas

#### F-016 · Registro de ingresos y gastos
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** convertir `/app/actividad` en el listado de ingresos y gastos registrados por el usuario, con formularios de alta y edición y filtro por mes (`YYYY-MM`). Sustituye el concepto de «movimientos bancarios» por operaciones introducidas por el propio usuario. La ruta se mantiene y se enlaza desde Gestión (`/app/gestion`, F-023), no desde la barra inferior (F-026).
- **Criterios de aceptación:**
  - [ ] La pantalla lista ingresos y gastos ordenados por fecha descendente, con descripción, categoría cuando exista e importe en EUR.
  - [ ] Existe una acción para crear un ingreso y otra para crear un gasto, con validación en español de descripción, importe positivo en céntimos y mes `YYYY-MM`.
  - [ ] El usuario solo ve y modifica registros con su `user_id` (RLS).
  - [ ] Hay estados vacío, de carga y de error en español, sin referencias a cuentas bancarias.
  - [ ] La ruta permanece bajo `/app` y comprueba `Astro.locals.claims`.
  - [ ] Actividad no aparece en la barra inferior; se accede desde el enlace «Actividad» de `/app/gestion`.
  - [ ] Tras crear, editar o borrar un registro, el listado y el resumen (F-022) reflejan el cambio, incluido el slide Resumen del Inicio (F-008).
- **Dependencias:** F-009, F-013, F-014, F-018, F-019, F-022, F-023
- **Notas:** F-018 y F-019 definen el modelo de cada tipo de registro; esta feature define la experiencia de registro y consulta. No se importan movimientos de bancos.

#### F-017 · Edición de perfil
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** permitir cambiar `full_name` y `avatar_url` desde `/app/perfil`.
- **Criterios de aceptación:**
  - [ ] Action con Zod y `supabase.from('profiles').update(...)`.
  - [ ] RLS impide editar otro perfil.
  - [ ] La UI refleja el nuevo nombre y avatar sin recargar manualmente.
- **Dependencias:** F-010, F-014
- **Notas:** validar longitud y URL del avatar.

#### F-019 · Gastos
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** apartado `/app/gastos` para registrar gastos **puntuales** y **periódicos** (recurrentes) con el mismo patrón plantilla+ocurrencias que ingresos (F-018). Cada plantilla define el gasto y genera ocurrencias («hijos»); cada ocurrencia tiene fecha prevista, importe y estado de pago (pagada/pendiente) con fecha de pago. Categorías de dos niveles: categoría padre cerrada (`Planificados`, `Financiaciones`) y subcategoría global del usuario, reutilizable en ambas categorías padre.
- **Rutas / archivos previstos:** `/app/gastos` (`index.astro`, `nuevo.astro`, `[id].astro`, `[id]/editar.astro`), `supabase/migrations/0003_expenses.sql` (`expense_subcategories`, `expense_sources`, `expense_entries` + RLS/policies/índices/trigger `updated_at`), `src/actions/expense.ts` y registro en `src/actions/index.ts` (`expense.create`, `expense.updateSource`, `expense.togglePaid`, `expense.updateEntryAmount`, `expense.deleteSource`), `src/lib/expense.ts`, `src/lib/supabase/types.ts` (tipos de filas), `src/lib/client/expense.ts`, `src/components/expense/` (`SourceCard.astro`, `EntryCard.astro`, reutilizando `PeriodPicker`/patrones de `src/components/income/` cuando aplique), `src/components/BottomNav.astro` (sin enlace a Gastos; se accede desde Gestión, F-026).

**Modelo de datos**

`expense_subcategories` (subcategoría global, compartida por ambas categorías padre):
| Campo | Regla |
| --- | --- |
| `id`, `user_id` | PK + RLS por `(select auth.uid()) = user_id` |
| `name` | 1-60, nombre visible |
| `normalized_name` | normalizado (p. ej. trim + minúsculas/colapso de espacios) para evitar duplicados por usuario |
| `created_at` | timestamptz |

`expense_sources` (plantilla):
| Campo | Regla |
| --- | --- |
| `id`, `user_id` | PK + RLS por `(select auth.uid()) = user_id` |
| `name` | 1-80 |
| `category` | enum/campo cerrado: `planned` (`Planificados`) o `financing` (`Financiaciones`); solo cambia por código |
| `subcategory_id` | FK nullable/controlada a `expense_subcategories.id` (misma `user_id`) |
| `amount_cents` | entero > 0, céntimos EUR (importe base) |
| `currency` | defecto `EUR` |
| `type` | `one_time` / `recurring` |
| `recurrence` | `monthly` / `selected_months` si recurrente; null si puntual |
| `start_period` | `YYYY-MM` |
| `end_period` | `YYYY-MM`, obligatorio en recurrentes; en puntual derivado de la fecha prevista |
| `selected_months` | `smallint[]` 1-12 cuando aplica |
| `created_at`, `updated_at` | timestamptz |

`expense_entries` (ocurrencias/hijos):
| Campo | Regla |
| --- | --- |
| `id`, `user_id`, `source_id` | PK + RLS + FK a `expense_sources` |
| `amount_cents` | entero > 0, importe efectivo de la ocurrencia |
| `uses_template_amount` | boolean; si `true`, hereda el importe de la plantilla |
| `expected_date` | date, obligatoria (también en puntuales) |
| `period` | `YYYY-MM` derivado de `expected_date` |
| `paid_at` | timestamptz nullable; null = pendiente, valor = pagada |

**Comportamiento**

- Puntual: el usuario elige fecha concreta; el periodo se deriva de esa fecha. Se genera su ocurrencia con fecha prevista.
- Recurrente: el usuario define recurrencia `monthly` o `selected_months`, periodo inicio y fin (`YYYY-MM`, fin obligatorio). Al crear se generan todas las ocurrencias desde inicio hasta fin (inclusive); en `selected_months` solo los meses elegidos.
- Pago: cada ocurrencia se puede marcar como pagada y desmarcar; al marcar se guarda `paid_at` (fecha/hora de pago) y al desmarcar vuelve a `null`. Acción idempotente.
- Importe por ocurrencia: se puede cambiar el importe de una ocurrencia concreta sin cambiar la plantilla (`uses_template_amount = false` en esa ocurrencia). No se permiten importes 0 ni negativos.
- Edición de plantilla: se pueden cambiar nombre, categoría padre, subcategoría, fechas/meses/periodos e importe. Si cambia el importe, se aplica a ocurrencias futuras pendientes desde un periodo elegido («desde cuándo»), sin modificar ocurrencias ya pagadas. Si se amplía `end_period`, se generan solo las ocurrencias nuevas que faltan (sin duplicar). Si cambia el calendario, se recalculan solo las ocurrencias pendientes; las pagadas se conservan.
- Subcategorías: selector con búsqueda sobre subcategorías propias del usuario (globales, válidas para ambas categorías padre). Si no existe, se puede seleccionar el texto escrito y se crea en el momento de guardar el gasto (no antes). Se normaliza el nombre para evitar duplicados (`unique(user_id, normalized_name)` o equivalente).
- Borrado: no se permite borrar una plantilla que tenga ocurrencias pagadas (error claro en español). Si no tiene pagadas, se borra la plantilla y sus ocurrencias pendientes en cascada.
- Actividad (`/app/actividad`) y el Inicio (`/app`) no forman parte de esta entrega, salvo ajustes mínimos para no romper navegación/enlaces existentes. Gastos se enlaza desde Gestión (`/app/gestion`, F-023), no desde la barra inferior (F-026).

**UI**

- `/app/gastos` (privada, enlazada desde `/app/gestion` —F-023— y no desde la barra inferior —F-026—; icono adecuado, p. ej. `send`/gasto): listado de plantillas como cards.
  - Cada card muestra nombre, categoría padre/subcategoría, importe y **«Próximo pago: <fecha>»** = próxima ocurrencia no pagada por `expected_date`; si no hay, **«Sin pagos pendientes»**.
  - Las cards de categoría **Financiaciones** muestran además, en texto secundario más pequeño, **«Lo que queda por pagar: <importe>»** = suma de `amount_cents` de ocurrencias no pagadas de esa plantilla (todas, incluidas vencidas).
  - Filtros/listado útil y mobile first (al menos por mes y por categoría padre; estado vacío y de error en español).
- `/app/gastos/nuevo`: formulario para crear puntual/recurrente (nombre, categoría padre, subcategoría con búsqueda/alta al guardar, importe EUR, tipo, recurrencia, selector mes/año inicio-fin cuando aplica, meses seleccionados cuando aplica, fecha prevista cuando es puntual).
- `/app/gastos/[id]`: detalle de la plantilla con botón Editar, resumen (incluido «lo que queda por pagar» cuando sea Financiación) y lista de todas las ocurrencias con fecha prevista, importe, estado pagada/pendiente y toggle de pago. Permite editar el importe de una ocurrencia concreta.
- `/app/gastos/[id]/editar`: edición de plantilla + selector «Desde cuándo aplica el nuevo importe» cuando cambie el importe.
- Todas las rutas privadas comprueban `Astro.locals.claims` (defensa en profundidad) y redirigen a login con `next` si no hay sesión.

- **Criterios de aceptación:**
  - [ ] Existen `expense_subcategories`, `expense_sources` y `expense_entries` con RLS activado desde la migración y policies de select/insert/update/delete restringidas a `(select auth.uid()) = user_id`.
  - [ ] `amount_cents` es entero en céntimos, siempre > 0; moneda por defecto `EUR`; periodos en formato `YYYY-MM`; no se aceptan importes 0 ni negativos.
  - [ ] `category` solo admite `Planificados` o `Financiaciones` (valor cerrado en BD/código); la subcategoría es global para el usuario y reutilizable en ambas categorías padre.
  - [ ] La subcategoría se crea solo al guardar el gasto; el selector permite buscar y, si no existe, seleccionar el texto escrito para crearla al guardar; los nombres se normalizan para evitar duplicados por usuario.
  - [ ] Al crear un gasto puntual se exige fecha prevista, se deriva su periodo y se crea su ocurrencia.
  - [ ] Al crear un gasto recurrente (`monthly` o `selected_months`) se exige inicio y fin (`YYYY-MM`) y se generan todas las ocurrencias del rango (sin duplicados); al ampliar `end_period` solo se añaden las faltantes.
  - [ ] Cada ocurrencia muestra/almacena fecha prevista, importe efectivo y estado pendiente/pagada; `paid_at` se guarda al marcar pagada y se limpia al desmarcar (idempotente).
  - [ ] Se puede cambiar el importe de una ocurrencia concreta sin modificar la plantilla (`uses_template_amount = false` en esa ocurrencia).
  - [ ] Al editar el importe de la plantilla se pregunta «¿desde cuándo?» y el cambio se propaga solo a ocurrencias futuras pendientes; las ocurrencias pagadas no se modifican.
  - [ ] Si cambia el calendario de la plantilla, solo se recalculan ocurrencias pendientes; las pagadas se conservan.
  - [ ] No se puede borrar una plantilla con ocurrencias pagadas; si no tiene pagadas, borrar la plantilla elimina también sus ocurrencias pendientes en cascada.
  - [ ] `/app/gastos` muestra una card por plantilla con «Próximo pago» (o «Sin pagos pendientes»); las plantillas de Financiaciones muestran además «Lo que queda por pagar» (suma de ocurrencias no pagadas, en texto secundario más pequeño).
  - [ ] El listado incluye filtros útiles mobile first (al menos por mes y categoría padre) y estados vacío/error en español.
  - [ ] Existen `/app/gastos`, `/app/gastos/nuevo`, `/app/gastos/[id]` y `/app/gastos/[id]/editar`; «Gastos» se enlaza desde `/app/gestion` y no aparece en el `BottomNav`.
  - [ ] `/app/actividad` y `/app` no se rompen (sin cambios funcionales requeridos en esta entrega, salvo enlaces/navegación necesarios).
  - [ ] Mensajes de validación/error en español; `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-013, F-014, F-018 (patrón de referencia), F-022, F-023
- **Notas:** `Financiaciones` es solo una categoría padre con el mismo formulario que `Planificados` (sin campos de préstamo/cuota/interés); la diferencia es el indicador «Lo que queda por pagar» en listado/detalle. La subcategoría es una entidad propia (`expense_subcategories`) y no un enum cerrado. Requiere ejecutar la migración `0003_expenses.sql` en Supabase antes de usar la feature. Decisiones de usuario ya confirmadas y recogidas aquí: una sola feature, nombre «Gastos», patrón plantilla+ocurrencias, pago con `paid_at`, propagación a futuras pendientes, borrado bloqueado si hay pagadas, subcategoría global creada al guardar.

#### F-020 · Proyectos de ahorro
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** apartado `/app/ahorros` para crear y seguir proyectos de ahorro. Se implementa junto con F-021 (entrega conjunta). Cada proyecto define un objetivo y una cantidad inicial ya ahorrada; el progreso se calcula sumando la cantidad inicial y los aportes registrados (F-021), sin introducir saldo bancario. La cuota mensual es solo una referencia de planificación y no genera aportes automáticos.
- **Rutas / archivos previstos:** `/app/ahorros` (`index.astro`, `nuevo.astro`, `[id].astro`, `[id]/editar.astro`), `supabase/migrations/0004_savings.sql` (`savings_projects`, `savings_contributions` + RLS/policies/índices/trigger `updated_at`), `src/actions/savings.ts` y registro en `src/actions/index.ts`, `src/lib/savings.ts`, `src/lib/supabase/types.ts` (tipos de filas), `src/lib/client/savings.ts`, `src/components/savings/` (`ProjectCard.astro`, `ContributionCard.astro`/formulario de aporte según convenga), `src/components/BottomNav.astro` (sin enlace a Ahorros; se accede desde Gestión, F-026).

**Modelo de datos (`savings_projects`)**

| Campo | Regla |
| --- | --- |
| `id`, `user_id` | PK + RLS por `(select auth.uid()) = user_id` |
| `name` | texto, 1-80 |
| `target_cents` | entero > 0, objetivo en céntimos EUR |
| `initial_amount_cents` | entero >= 0, defecto `0` (cantidad inicial ya ahorrada) |
| `monthly_contribution_cents` | entero >= 0, defecto `0` (cuota mensual de referencia; no se contabiliza hasta registrar aporte) |
| `target_date` | date nullable (fecha objetivo opcional) |
| `archived_at` | timestamptz nullable; no null = archivado (oculto de activos, sin borrar) |
| `created_at`, `updated_at` | timestamptz |

**Cálculo de progreso (derivado, no almacenado)**

- `ahorrado = initial_amount_cents + sum(savings_contributions.amount_cents del proyecto)`.
- `progreso = min(max(ahorrado / target_cents, 0), 1)` (mostrado como 0-100 %).
- `falta = max(target_cents - ahorrado, 0)`; si `ahorrado >= target_cents`, la UI muestra «Objetivo conseguido».

- **Criterios de aceptación:**
  - [ ] Existe la tabla `savings_projects` con los campos del modelo anterior; RLS activado desde la migración y policies de select/insert/update/delete restringidas a `(select auth.uid()) = user_id`.
  - [ ] `target_cents` es entero > 0; `initial_amount_cents` y `monthly_contribution_cents` son enteros >= 0; moneda EUR; `target_date` y `archived_at` son opcionales (nullables).
  - [ ] `/app/ahorros` lista proyectos en cards mostrando nombre, ahorrado/objetivo en EUR, barra/progreso %, «Falta» o «Objetivo conseguido», y badge «Archivado» cuando aplique; incluye filtro de activos/archivados.
  - [ ] Existen `/app/ahorros/nuevo` y `/app/ahorros/[id]/editar` para crear/editar proyecto con validación en español (nombre 1-80, objetivo > 0, cantidad inicial >= 0, cuota mensual >= 0, fecha objetivo válida o vacía).
  - [ ] La interfaz permite archivar/desarchivar proyecto (actualiza `archived_at`) sin borrar sus datos ni sus aportes.
  - [ ] El borrado de un proyecto pide confirmación y elimina el proyecto y sus aportes en cascada.
  - [ ] El progreso mostrado usa `initial_amount_cents + sum(aportes)` y nunca presenta los importes como saldo bancario; importes en EUR con formato español y dos decimales.
  - [ ] La ruta `/app/ahorros` y sus subrutas están bajo `/app`, comprueban `Astro.locals.claims` y se enlazan desde `/app/gestion` (F-023), sin aparecer en el `BottomNav` (F-026).
  - [ ] `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-013, F-014, F-021, F-022, F-023
- **Notas:** entrega conjunta con F-021 (mismo apartado `/app/ahorros` y misma migración). La cuota mensual es referencia de planificación; no se contabiliza hasta que exista un aporte en F-021. Los datos quedan listos para el resumen F-022 y para el slide Ahorros del Inicio (F-024). `/app/actividad` y `/app` no se modifican en esta entrega, salvo enlaces/navegación necesarios.

#### F-021 · Aportes de ahorro
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** registro manual de aportes a un proyecto de ahorro (F-020). Cada aporte suma al ahorro acumulado del proyecto y, por periodo, al ahorro del resumen (F-022). Los «gastos extra de ahorro» se modelan como aportes adicionales registrados aquí; la cuota mensual del proyecto no genera aportes automáticos.
- **Rutas / archivos previstos:** `/app/ahorros/[id]` (bloque de alta + listado), `supabase/migrations/0004_savings.sql` (`savings_contributions`), `src/actions/savings.ts` (`savings.addContribution`, `savings.deleteContribution` y, opcionalmente, `savings.updateContribution`), `src/lib/savings.ts`, `src/components/savings/ContributionCard.astro` o equivalente.

**Modelo de datos (`savings_contributions`)**

| Campo | Regla |
| --- | --- |
| `id`, `user_id` | PK + RLS por `(select auth.uid()) = user_id` |
| `project_id` | FK a `savings_projects.id` del mismo usuario; borrado del proyecto elimina aportes en cascada |
| `amount_cents` | entero > 0, céntimos EUR |
| `contribution_date` | date, fecha del aporte |
| `period` | `YYYY-MM`, derivado de `contribution_date` |
| `note` | text nullable, corta/opcional |
| `created_at` | timestamptz |

- **Criterios de aceptación:**
  - [ ] Existe la tabla `savings_contributions` con los campos del modelo anterior; RLS activado desde la migración y policies de select/insert/update/delete restringidas a `(select auth.uid()) = user_id`.
  - [ ] `project_id` referencia un proyecto del mismo `user_id`; no se puede crear un aporte para un proyecto ajeno (validación en servidor + RLS/FK coherente).
  - [ ] `amount_cents` es entero > 0; `contribution_date` es obligatoria; `period` se calcula como `YYYY-MM` a partir de `contribution_date`; `note` es opcional (nullable) y se valida como texto corto.
  - [ ] En `/app/ahorros/[id]` hay un bloque/formulario «Añadir aporte» con importe, fecha y nota opcional; al guardar, el aporte aparece en la lista y el progreso del proyecto se actualiza.
  - [ ] El detalle `/app/ahorros/[id]` muestra resumen del proyecto (ahorrado/objetivo, progreso, falta u objetivo conseguido) y lista de aportes ordenada por `contribution_date` descendente (y desempate estable), con importes en EUR.
  - [ ] El usuario puede eliminar un aporte (con confirmación) y, si se implementa edición, editarlo; tras crear/editar/borrar, el progreso de F-020 y los totales de ahorro consumibles por F-022 quedan coherentes en la siguiente lectura de datos.
  - [ ] No existen aportes automáticos por cuota mensual; solo se registran aportes manuales.
  - [ ] Mensajes de validación/error en español; `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-013, F-014, F-020, F-022
- **Notas:** entrega conjunta con F-020. «Gastos extra de ahorro» = aportes adicionales registrados en esta feature (decisión resuelta en coherencia con el modelo). Los datos (`amount_cents`, `period`, `user_id`) quedan listos para que F-022 agregue el ahorro del mes y para que F-024 calcule «Ahorrado este mes» y el estado «Cumplido», sin cambiar el modelo ni añadir un estado «confirmado». No se añaden tablas nuevas: el aporte registrado cuenta desde que se guarda. No se modifica `/app/actividad` ni el dashboard en esta entrega. La acción existente `savings.addContribution` es la que reutiliza el popup del slide Ahorros (F-024).

#### F-022 · Resumen
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** agregación derivada que muestra ingresos, gastos y ahorro del mes, el acumulado y una proyección a fin de mes. Es la fuente de las tarjetas «Resumen del mes» de F-001 y del slide **Resumen** del nuevo Inicio (F-008), incluido su gráfico simple y desglose.
- **Rutas / archivos previstos:** lógica compartida en `src/lib/summary.ts` (o equivalente) consumida por `src/pages/app/index.astro` (F-008); sin tabla propia.
- **Criterios de aceptación:**
  - [ ] Muestra, para el mes `YYYY-MM` seleccionado por F-008, total de ingresos, total de gastos y total de ahorro, cada uno en EUR con formato español.
  - [ ] Muestra el acumulado de esos tres conceptos hasta el mes seleccionado, calculado desde los registros.
  - [ ] La proyección a fin de mes se calcula con la regla que se acuerde en Decisiones pendientes y se etiqueta explícitamente como «proyección».
  - [ ] El ahorro del mes es la suma de aportes de F-021 (`savings_contributions.amount_cents` por `period`); la cuota mensual de F-020 no cuenta hasta que exista un aporte registrado, y `initial_amount_cents` no se imputa como ahorro del mes salvo que se modelen decisiones futuras explícitas.
  - [ ] Si no hay registros, cada total se muestra como `0,00 €` sin presentarlo como saldo bancario.
  - [ ] El resumen no se almacena como tabla de datos: se calcula en servidor desde las tablas de F-018, F-019 y F-021, respetando RLS por `user_id`.
  - [ ] Todas las cifras son coherentes con el listado de F-016 para el mismo mes.
  - [ ] Expone los totales del mes en una forma reutilizable por el slide Resumen de F-008 (gráfico SVG sin librería —barras o donut— y desglose) sin duplicar la lógica de agregación.
  - [ ] Al cambiar el selector de mes de F-008, los totales, el gráfico y el desglose se recalculan para el nuevo `period`.
- **Dependencias:** F-018, F-019, F-020, F-021, F-008, F-016
- **Notas:** la fórmula concreta de proyección y la moneda siguen siendo decisiones abiertas; no se introduce ningún concepto de saldo disponible. Los modelos de F-020/F-021 exponen datos suficientes (`period`, importes en céntimos, `user_id`) para el agregado sin migraciones adicionales. F-022 no posee UI propia: se consume desde F-008 y F-001.

#### F-024 · Slide Ahorros del Inicio
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** segundo slide del Inicio (F-008). Arriba muestra «Ahorrado este mes» = suma de aportes registrados en el mes seleccionado (`savings_contributions.amount_cents` filtrando `period` = mes elegido, `YYYY-MM`). Abajo muestra una card por cada proyecto de ahorro **activo** con `monthly_contribution_cents > 0`, con su cuota mensual y lo aportado en ese mes. Al tocar una card se abre un popup para registrar/confirmar el aporte usando la acción existente `savings.addContribution`, con importe por defecto = cuota mensual y fecha por defecto = hoy. Si en ese mes se ha aportado >= la cuota mensual, la card muestra el estado «Cumplido».
- **Rutas / archivos previstos:** `src/pages/app/index.astro` (slide 2), `src/components/home/SavingsSlide.astro`, `src/components/savings/ContributionPopup.astro` (nuevo, reutiliza lógica de `src/components/savings/`), `src/actions/savings.ts` (`savings.addContribution`, existente), `src/lib/savings.ts` (`periodFromDate`), `supabase/migrations/0004_savings.sql` (sin cambios).
- **Criterios de aceptación:**
  - [ ] «Ahorrado este mes» muestra la suma de `savings_contributions.amount_cents` cuyo `period` es el mes seleccionado por F-008, en EUR con formato español; sin aportes muestra `0,00 €` con etiqueta «sin datos».
  - [ ] Se lista una card por proyecto con `archived_at IS NULL` y `monthly_contribution_cents > 0`, mostrando nombre, cuota mensual y aportado en el mes seleccionado.
  - [ ] El importe «aportado en el mes» de cada card es la suma de aportes de ese proyecto con `period` = mes seleccionado; la cuota mensual sola no cuenta como aporte.
  - [ ] Si el aportado en el mes es >= `monthly_contribution_cents`, la card muestra el badge/estado «Cumplido»; si es menor, no lo muestra.
  - [ ] Al tocar una card se abre un popup con importe inicial = `monthly_contribution_cents` del proyecto y fecha inicial = hoy (`YYYY-MM-DD`), ambos editables, y una acción «Registrar aporte» que llama a `savings.addContribution`.
  - [ ] Tras registrar el aporte, el popup se cierra, «Ahorrado este mes», la card y el slide Resumen (F-022) reflejan el nuevo valor sin recargar manualmente.
  - [ ] No se introduce un estado «confirmado» ni tabla nueva: el aporte registrado cuenta desde que se guarda (coherente con F-021).
  - [ ] El popup valida importe > 0 y fecha válida con mensajes en español, y muestra errores sin stack traces.
  - [ ] `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-008, F-020, F-021, F-022
- **Notas:** no se modifica el modelo de datos ni la migración `0004_savings.sql`. «Cumplido» es un estado derivado de la comparación aportado/cuota para el mes, no un campo en BD. La gestión completa de proyectos y aportes sigue en `/app/ahorros` (F-020/F-021), enlazada desde Gestión (F-023).

#### F-025 · Slide Gastos del Inicio
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** tercer slide del Inicio (F-008). Arriba muestra «Pendiente por pagar» = suma de las ocurrencias de gasto no pagadas (`expense_entries.paid_at IS NULL`) del mes seleccionado. Abajo muestra cards de esas ocurrencias pendientes del mes; al tocar una card se abre un popup con el detalle y un botón «Marcar pagado» que usa `paid_at` mediante la acción existente `expense.togglePaid`.
- **Rutas / archivos previstos:** `src/pages/app/index.astro` (slide 3), `src/components/home/ExpensesSlide.astro`, `src/components/expense/ExpensePaymentPopup.astro` (nuevo, reutiliza `src/components/expense/ExpenseEntryCard.astro`), `src/actions/expense.ts` (`expense.togglePaid`, existente), `supabase/migrations/0003_expenses.sql` (sin cambios).
- **Criterios de aceptación:**
  - [ ] «Pendiente por pagar» muestra la suma de `expense_entries.amount_cents` con `period` = mes seleccionado por F-008 y `paid_at IS NULL`, en EUR con formato español; sin pendientes muestra `0,00 €` con etiqueta «sin datos».
  - [ ] Se listan solo las ocurrencias pendientes cuyo `period` es el mes seleccionado, con nombre del gasto (plantilla), fecha prevista e importe.
  - [ ] Al tocar una card se abre un popup con el detalle de la ocurrencia (nombre, categoría/subcategoría cuando exista, fecha prevista e importe) y el botón «Marcar pagado».
  - [ ] «Marcar pagado» llama a `expense.togglePaid` y fija `paid_at` a la fecha/hora actual; la acción es idempotente y se puede desmarcar desde `/app/gastos/[id]`.
  - [ ] Tras marcar pagada, el popup se cierra, la ocurrencia desaparece del listado pendiente, «Pendiente por pagar» se recalcula y el slide Resumen (F-022) refleja el cambio sin recargar manualmente.
  - [ ] No se introduce tabla ni campo nuevo: se reutiliza `paid_at` de `expense_entries` (F-019).
  - [ ] Mensajes de validación/error en español y sin stack traces; `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-008, F-019, F-022
- **Notas:** no se modifica la migración `0003_expenses.sql` ni la acción `expense.togglePaid`. La edición completa de gastos y ocurrencias sigue en `/app/gastos` (F-019), enlazada desde Gestión (F-023). No se muestra actividad bancaria.

#### F-026 · Barra inferior: Inicio / Gestión / Perfil
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** reducir la navegación inferior de las zonas privadas a tres entradas: **Inicio** (`/app`), **Gestión** (`/app/gestion`) y **Perfil** (`/app/perfil`). Se retiran Ingresos, Gastos, Ahorros y Actividad de la barra; esas secciones se alcanzan desde Gestión (F-023). Las rutas CRUD existentes no se eliminan ni se renombran.
- **Rutas / archivos previstos:** `src/components/BottomNav.astro` (lista `items` reducida a 3), `src/layouts/AppLayout.astro`, rutas `/app`, `/app/gestion`, `/app/perfil` que consumen la barra.
- **Criterios de aceptación:**
  - [ ] La barra inferior muestra exactamente tres entradas, en orden Inicio / Gestión / Perfil, con sus iconos correspondientes.
  - [ ] No aparecen las entradas Ingresos, Gastos, Ahorros ni Movs./Actividad en la barra inferior de ninguna ruta bajo `/app`.
  - [ ] «Inicio» enlaza a `/app` y se marca activo solo en `/app`; «Gestión» enlaza a `/app/gestion` y se marca activa en `/app/gestion` y sus subrutas enlazadas; «Perfil» enlaza a `/app/perfil`.
  - [ ] Al entrar en `/app` se ve la home de F-008; desde la barra se puede ir a Gestión y desde Gestión a Ingresos, Gastos, Ahorros, Actividad y Perfil.
  - [ ] Las rutas `/app/ingresos*`, `/app/gastos*`, `/app/ahorros*` y `/app/actividad` siguen existiendo y son alcanzables por enlace directo y desde Gestión.
  - [ ] La barra mantiene el estilo Revolut, safe area inferior y `aria-current="page"` en la entrada activa.
  - [ ] `pnpm check` y `pnpm build` en verde.
- **Dependencias:** F-008, F-023, F-010
- **Notas:** cambio exclusivo de navegación: no añade tablas, acciones ni rutas CRUD nuevas. Coordina las notas de F-018, F-019, F-020, F-009 y F-016, que dejan de anunciar esas secciones en la barra.

## Fuera de alcance

- No es un banco: no gestionamos cuentas, tarjetas ni saldos reales; ningún importe del Inicio es un saldo bancario.
- Importación o sincronización de movimientos bancarios o de otras entidades financieras.
- Almacenar contraseñas o tokens en el cliente.
- Panel de administración.
- Textos legales definitivos (actualmente borrador en `/legal`).
- Añadir un estado «confirmado» a los aportes de ahorro: el aporte registrado cuenta desde que se guarda (F-021/F-024).
- Aportes automáticos generados por la cuota mensual de un proyecto de ahorro.
- Tablas nuevas para el Inicio o el resumen: todo se deriva de ingresos, gastos y ahorro ya modelados.
- Eliminar o renombrar las rutas CRUD existentes (`/app/ingresos*`, `/app/gastos*`, `/app/ahorros*`, `/app/actividad`); el cambio de navegación solo reubica sus accesos.

## Decisiones pendientes

- **(Resuelto, modelo F-020/F-021)** «Gastos extra de ahorro» = aportes adicionales a un proyecto de ahorro, además de su cuota mensual (F-021). La cuota mensual es solo referencia de planificación y no genera aportes automáticos; los aportes se registran manualmente.
- **(Resuelto, modelo F-020/F-021)** Ahorro de un proyecto = `initial_amount_cents + sum(aportes)`; progreso = ahorro/objetivo limitado a 0-100 %. `initial_amount_cents` cuenta para el progreso del proyecto, pero no se imputa automáticamente al ahorro mensual de F-022 (que suma aportes por periodo).
- **(Resuelto 19-12-2026, «ok defaults»)** Barra inferior = solo Inicio / Gestión / Perfil; Ingresos, Gastos, Ahorros y Actividad salen de la barra y se enlazan desde Gestión (F-026/F-023).
- **(Resuelto 19-12-2026, «ok defaults»)** `/app` = nueva home «Inicio» con tres slides (Resumen / Ahorros / Gastos) por swipe con scroll-snap y selector de mes `YYYY-MM` por defecto el actual (F-008); el dashboard anterior pasa a `/app/gestion` (F-023).
- **(Resuelto 19-12-2026, «ok defaults»)** Slide Ahorros: «Ahorrado este mes» = suma de aportes del mes por `savings_contributions.period`; sin estado «confirmado» nuevo; «Cumplido» cuando lo aportado en el mes >= cuota mensual; popup con importe por defecto = cuota y fecha = hoy usando `savings.addContribution` (F-024).
- **(Resuelto 19-12-2026, «ok defaults»)** Slide Gastos: «Pendiente por pagar» = suma de ocurrencias no pagadas (`paid_at IS NULL`) del mes; popup con detalle y «Marcar pagado» mediante `expense.togglePaid` (F-025).
- **(Resuelto en F-019, pendiente de validar en implementación)** «Gastos» = cualquier gasto puntual o periódico del mes, modelado como plantilla+ocurrencias con categoría padre cerrada (`Planificados`/`Financiaciones`) y subcategoría global del usuario. Confirmar antes de implementar la UI si se mantiene esta taxonomía.
- **(Provisional, aceptado por defecto)** «Resumen» = mensual + acumulado con proyección a fin de mes (F-022), consumido por el slide Resumen de F-008. Confirmar antes de implementar la agregación.
- ¿Qué categorías tendrán ingresos y gastos? Opciones: lista cerrada en código; categorías editables por usuario; ninguna categoría en el MVP.
- ¿Se admite más de una moneda? Opciones: solo EUR fijo; EUR con opción de cambiar la moneda de visualización sin conversión; multimoneda con tipo de cambio.
- ¿Cómo se define el período de imputación? Opciones: mes natural `YYYY-MM`; mes natural con día de corte configurable; período personalizado por el usuario.
- ¿Cómo se calcula la proyección a fin de mes? Opciones: lineal por días transcurridos del mes; media de los últimos tres meses; sin proyección en el MVP (solo mensual y acumulado).
- ¿Se permitirá edición del avatar mediante upload a Supabase Storage o solo por URL? (F-017)
- ¿Necesitaremos factor de segundo paso (TOTP/SMS) antes de añadir operaciones sensibles?
