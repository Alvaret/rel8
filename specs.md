# Especificación de Rel8

> Última actualización: 29 de noviembre de 2026

## Estado actual

Rel8 es un centro de finanzas personales mobile first, en español, para controlar ingresos, gastos mensuales, proyectos de ahorro, aportes extra de ahorro y un resumen agregado. No es un banco: no gestiona cuentas, tarjetas ni importes reales de ninguna entidad.

Ya están implementadas la landing pública, el registro y login con email/contraseña, Google OAuth, la recuperación y cambio de contraseña, el cierre de sesión, el dashboard privado, la pantalla de actividad (aún vacía), el perfil, legal, 404 y la página offline. La sesión se gestiona en cookies SSR verificadas en middleware con `getClaims()`, y la app es una PWA instalable desplegada en Vercel.

El modelo financiero empieza a existir: `supabase/migrations/0002_income.sql` define `income_sources` e `income_entries` con RLS, pero aún está pendiente de aplicar en Supabase; las tablas de gastos mensuales, proyectos de ahorro y aportes extra siguen sin crearse. La landing `/` ya muestra el «Resumen del mes» con ingresos, gastos y ahorro (F-001, implementada); el dashboard `/app` todavía muestra una tarjeta de saldo demo y debe sustituirla por el resumen (F-008, en progreso).

Pendiente: aplicar la migración de ingresos en Supabase, crear con RLS las tablas de gastos mensuales, proyectos de ahorro y aportes extra; implementar el resumen derivado y cerrar las decisiones de dominio abiertas al final de este documento.

F-018 (ingresos puntuales y periódicos con hijos) ya está implementada en código —migración, actions, utilidades, componentes y rutas bajo `/app/ingresos`— y pendiente de aplicar su migración en Supabase.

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
- **Descripción:** pantalla de estado vacío preparada para mostrar el listado de ingresos y gastos del usuario; no muestra movimientos bancarios.
- **Rutas / archivos:** `/app/actividad`, `src/pages/app/actividad.astro`
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp%2Factividad`.
  - [x] Estado vacío claro con CTA a `/app`.
  - [ ] El texto del estado vacío habla de «ingresos y gastos» y no de «movimientos» ni de actividad bancaria.
  - [ ] Sustituir el estado vacío por el listado real de ingresos y gastos cuando existan F-018 y F-019.
- **Notas:** la sustitución completa se especifica en F-016.

#### F-010 · Perfil
- **Estado:** implementada
- **Usuario:** usuario autenticado
- **Descripción:** avatar, email, fecha de miembro, enlace a cambio de contraseña, sección de seguridad y logout.
- **Rutas / archivos:** `/app/perfil`, `src/pages/app/perfil.astro`, `src/lib/profile.ts`
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp%2Fperfil`.
  - [x] Cae a claims si `profiles` no tiene fila.
  - [x] Ancla `#seguridad` funciona desde el dashboard.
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
- **Rutas / archivos:** `/app/ingresos` (`index.astro`, `nuevo.astro`, `[id].astro`, `[id]/editar.astro`), `supabase/migrations/0002_income.sql`, `src/actions/income.ts` y `src/actions/index.ts` (`income.create`, `income.updateSource`, `income.toggleReceived`, `income.updateEntryAmount`), `src/lib/income.ts`, `src/lib/supabase/types.ts`, `src/lib/client/income.ts`, `src/components/income/` (`PeriodPicker.astro`, `RadioChips.astro`, `SourceCard.astro`, `EntryCard.astro`), `src/components/BottomNav.astro`, `src/components/ui/Input.astro`.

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

- `/app/ingresos` (privada, en `BottomNav` con icono `receive`):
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

- **Dependencias:** F-013, F-014, F-016, F-022, F-008.
- **Notas:** Decisiones ya resueltas con el usuario: fin obligatorio (editable después); todos los hijos generados al crear y al ampliar el fin; se puede desmarcar; importe por hijo editable desde la plantilla; ingresos puntuales con fecha prevista y estado recibido/pendiente. Requiere ejecutar `supabase/migrations/0002_income.sql` en el SQL Editor de Supabase antes de usar la feature. `pnpm check` y `pnpm build` en verde; rutas privadas verificadas con 302 a `/login?next=...`.

### En progreso

#### F-008 · Dashboard privado
- **Estado:** en progreso
- **Usuario:** usuario autenticado
- **Descripción:** saludo personalizado, tarjeta central con el resumen de ingresos, gastos y ahorro del mes, accesos rápidos y sección de cuenta/seguridad. Sustituye la tarjeta de saldo demo del enfoque anterior.
- **Rutas / archivos:** `/app`, `src/pages/app/index.astro`, `src/layouts/AppLayout.astro`
- **Criterios de aceptación:**
  - [x] Sin sesión redirige a `/login?next=%2Fapp`.
  - [x] Muestra nombre derivado de `profiles` o claims.
  - [x] Avatar con imagen de perfil/Google o iniciales.
  - [x] Usa `px-safe pt-safe pb-8`.
  - [ ] La tarjeta central se titula «Resumen del mes» y muestra ingresos, gastos y ahorro con importes en EUR.
  - [ ] No aparece el texto «Saldo disponible» ni el importe fijo `0,00 €`.
  - [ ] No aparece iconografía de tarjeta bancaria ni el distintivo `Demo` aplicado a un saldo.
  - [ ] Al no haber registros, el resumen muestra `0,00 €` en cada concepto con etiqueta de «sin datos» en lugar de presentarlo como saldo.
- **Notas:** depende de F-022 para los importes reales; mientras tanto los valores son de ejemplo y deben ir marcados como tal.

### Propuestas

#### F-016 · Registro de ingresos y gastos
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** convertir `/app/actividad` en el listado de ingresos y gastos registrados por el usuario, con formularios de alta y edición y filtro por mes (`YYYY-MM`). Sustituye el concepto de «movimientos bancarios» por operaciones introducidas por el propio usuario.
- **Criterios de aceptación:**
  - [ ] La pantalla lista ingresos y gastos ordenados por fecha descendente, con descripción, categoría cuando exista e importe en EUR.
  - [ ] Existe una acción para crear un ingreso y otra para crear un gasto, con validación en español de descripción, importe positivo en céntimos y mes `YYYY-MM`.
  - [ ] El usuario solo ve y modifica registros con su `user_id` (RLS).
  - [ ] Hay estados vacío, de carga y de error en español, sin referencias a cuentas bancarias.
  - [ ] La ruta permanece bajo `/app` y comprueba `Astro.locals.claims`.
  - [ ] Tras crear, editar o borrar un registro, el listado y el resumen (F-022) reflejan el cambio.
- **Dependencias:** F-009, F-013, F-014, F-018, F-019, F-022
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

#### F-019 · Gastos mensuales
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** modelo y operaciones para registrar cualquier gasto del mes, sea puntual o repetitivo, con importe, descripción, fecha, mes y categoría opcional. Alimentan el resumen mensual y acumulado (F-022).
- **Criterios de aceptación:**
  - [ ] Existe una tabla de gastos con `user_id` uuid, descripción, importe en céntimos como entero, fecha, período `YYYY-MM` y `created_at`.
  - [ ] RLS activado con policies de selección, inserción, actualización y borrado solo para `(select auth.uid()) = user_id`.
  - [ ] Se pueden registrar gastos puntuales sin necesidad de marcarlos como recurrentes.
  - [ ] Un gasto con importe menor o igual que cero o período con formato distinto de `YYYY-MM` se rechaza.
  - [ ] La interfaz permite crear, editar y eliminar gastos con mensajes de validación en español e importes en EUR.
- **Dependencias:** F-013, F-014, F-016, F-022
- **Notas:** supuesto provisional: «gastos mensuales» significa cualquier gasto del mes, no solo gastos recurrentes; pendiente de confirmación en Decisiones pendientes.

#### F-020 · Proyectos de ahorro
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** crear y seguir proyectos de ahorro con nombre, objetivo, cuota mensual y fecha objetivo opcional. El progreso se calcula a partir de los aportes registrados en F-021, sin introducir un saldo bancario.
- **Criterios de aceptación:**
  - [ ] Existe una tabla de proyectos con `user_id` uuid, nombre, objetivo en céntimos como entero, cuota mensual en céntimos como entero, fecha objetivo opcional y `created_at`.
  - [ ] RLS activado con policies de selección, inserción, actualización y borrado solo para `(select auth.uid()) = user_id`.
  - [ ] La interfaz permite crear, editar y archivar proyectos con validación en español.
  - [ ] Un proyecto con objetivo o cuota mensual menor o igual que cero se rechaza.
  - [ ] Cada proyecto muestra objetivo, ahorrado y porcentaje de progreso calculado como `aportes acumulados / objetivo`, limitado al 100 %.
  - [ ] Los importes se muestran en EUR con formato español y dos decimales.
- **Dependencias:** F-013, F-014, F-021, F-022
- **Notas:** la cuota mensual es una referencia para la planificación; no se contabiliza como ahorro hasta que se registra un aporte.

#### F-021 · Aportes extra de ahorro
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** registrar aportes adicionales a un proyecto de ahorro, además de su cuota mensual, y sumarlos al progreso del proyecto y al ahorro del resumen.
- **Criterios de aceptación:**
  - [ ] Existe una tabla de aportes con `user_id` uuid, `project_id`, importe en céntimos como entero, fecha, período `YYYY-MM` y `created_at`.
  - [ ] RLS activado con policies de selección, inserción, actualización y borrado solo para `(select auth.uid()) = user_id`.
  - [ ] Un aporte solo puede asociarse a un proyecto propiedad del mismo usuario.
  - [ ] Un aporte con importe menor o igual que cero se rechaza con mensaje en español.
  - [ ] Crear, editar o borrar un aporte actualiza el progreso de F-020 y el ahorro de F-022 en la misma petición de datos.
  - [ ] El listado de aportes de un proyecto se ordena por fecha descendente y muestra importes en EUR.
- **Dependencias:** F-013, F-014, F-020, F-022
- **Notas:** supuesto provisional: «gastos extra de ahorro» significa aportes adicionales a un proyecto, no un gasto separado; pendiente de confirmación en Decisiones pendientes.

#### F-022 · Resumen
- **Estado:** propuesta
- **Usuario:** usuario autenticado
- **Descripción:** agregación derivada que muestra ingresos, gastos y ahorro del mes, el acumulado y una proyección a fin de mes. Es la fuente de las tarjetas «Resumen del mes» de F-001 y F-008.
- **Criterios de aceptación:**
  - [ ] Muestra, para el mes `YYYY-MM` seleccionado, total de ingresos, total de gastos y total de ahorro, cada uno en EUR con formato español.
  - [ ] Muestra el acumulado de esos tres conceptos hasta el mes seleccionado, calculado desde los registros.
  - [ ] La proyección a fin de mes se calcula con la regla que se acuerde en Decisiones pendientes y se etiqueta explícitamente como «proyección».
  - [ ] El ahorro del mes es la suma de aportes de F-021; no incluye cuotas mensuales de F-020 que no tengan aporte registrado.
  - [ ] Si no hay registros, cada total se muestra como `0,00 €` sin presentarlo como saldo bancario.
  - [ ] El resumen no se almacena como tabla de datos: se calcula en servidor desde las tablas de F-018, F-019 y F-021, respetando RLS por `user_id`.
  - [ ] Todas las cifras son coherentes con el listado de F-016 para el mismo mes.
- **Dependencias:** F-018, F-019, F-020, F-021
- **Notas:** la fórmula concreta de proyección y la moneda siguen siendo decisiones abiertas; no se introduce ningún concepto de saldo disponible.

## Fuera de alcance

- No es un banco: no gestionamos cuentas, tarjetas ni saldos reales.
- Importación o sincronización de movimientos bancarios o de otras entidades financieras.
- Almacenar contraseñas o tokens en el cliente.
- Panel de administración.
- Textos legales definitivos (actualmente borrador en `/legal`).

## Decisiones pendientes

- **(Provisional, aceptado por defecto)** «Gastos extra de ahorro» = aportes adicionales a un proyecto de ahorro, además de su cuota mensual (F-021). Confirmar antes de implementar la UI.
- **(Provisional, aceptado por defecto)** «Gastos mensuales» = cualquier gasto del mes, no solo los recurrentes (F-019). Confirmar antes de implementar el modelo.
- **(Provisional, aceptado por defecto)** «Resumen» = mensual + acumulado con proyección a fin de mes (F-022). Confirmar antes de implementar la agregación.
- ¿Qué categorías tendrán ingresos y gastos? Opciones: lista cerrada en código; categorías editables por usuario; ninguna categoría en el MVP.
- ¿Se admite más de una moneda? Opciones: solo EUR fijo; EUR con opción de cambiar la moneda de visualización sin conversión; multimoneda con tipo de cambio.
- ¿Cómo se define el período de imputación? Opciones: mes natural `YYYY-MM`; mes natural con día de corte configurable; período personalizado por el usuario.
- ¿Cómo se calcula la proyección a fin de mes? Opciones: lineal por días transcurridos del mes; media de los últimos tres meses; sin proyección en el MVP (solo mensual y acumulado).
- ¿Se permitirá edición del avatar mediante upload a Supabase Storage o solo por URL? (F-017)
- ¿Necesitaremos factor de segundo paso (TOTP/SMS) antes de añadir operaciones sensibles?
