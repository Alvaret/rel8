---
name: Patrones de Rel8
description: Convenciones de arquitectura, código, UI, seguridad y verificación que deben seguirse al implementar nuevas features en Rel8.
---

# Patrones de Rel8

## Regla 0

Antes de programar:

1. Carga el skill `bases-proyecto` para conocer el estado actual.
2. Lee `specs.md` y trabaja solo sobre las features `F-###` definidas ahí.
3. Si la feature no existe en `specs.md`, pide al agente `Speculador` que la añada antes de implementar.

## Arquitectura

- El alias `@` apunta a `src`. Importa como `@/lib/...`, `@/components/...`, `@/layouts/...`.
- Todo dato sensible se obtiene en el servidor mediante `Astro.locals.supabase`.
- `getSupabaseBrowserClient()` solo para realtime o mutaciones puntuales; nunca para decidir autorización.
- La autorización se resuelve en `src/middleware.ts` con `supabase.auth.getClaims()`.
- En `setAll(cookiesToSet, headers)` se deben propagar las cabeceras de caché que devuelve Supabase.
- Las redirecciones a rutas privadas incluyen `next` y siempre pasan por `safeNextPath(value)`.
- Nueva ruta privada: bajo `/app` + comprobación defensiva de `Astro.locals.claims` en el frontmatter.
- Nueva ruta de auth: `/api/auth/...` para iniciar flujos, `/auth/...` para callbacks; ambos con `redirectTo` absoluto calculado desde `context.url.origin`.

## Astro Actions

- Definir en `src/actions/index.ts` con `defineAction({ accept: 'form', input, handler })`.
- Usar `z` de `astro/zod`. Para email con normalización: `z.preprocess(trim+lowercase, z.email(...))`.
- Errores de negocio con `ActionError`: `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `TOO_MANY_REQUESTS`, `BAD_REQUEST`, `INTERNAL_SERVER_ERROR`.
- Mensajes en español, accionables y sin exponer detalles internos.
- En flujos de recuperación/reset, no revelar si un email existe: devolver siempre el mismo resultado.
- El handler devuelve datos serializables (`redirectTo`, `requiresConfirmation`, `email`, `ok`).

## Componentes

- Primitivos en `src/components/ui/`; componentes de dominio en `src/components/`.
- Todo componente declara `interface Props` y acepta `class?: string` cuando tenga sentido.
- Usar `class:list` para combinar classes condicionales.
- Reutilizar antes de crear: `Button`, `Input`, `FormMessage`, `Icon`, `Logo`, `Avatar`, `BottomNav`, `GoogleButton`.
- `Button`: si recibe `href` renderiza `<a>`; si no, `<button>` con `type`. `full` por defecto.
- `GoogleButton`: propagar siempre `next` para no perder el destino tras OAuth.
- `FormMessage`: mostrar errores con `readableError()` y estados de submit con `setSubmitting()`.

## Estilos

- Tailwind 4 con tokens de `src/styles/global.css` (`bg`, `surface`, `line`, `muted`, `accent`, etc.). No inventar hex sueltos salvo gradientes deliberados.
- Mobile first: contenedor `mx-auto w-full max-w-[440px]`, padding con `px-safe`, `pt-safe`, `pb-safe`.
- Safe area: conservar `viewport-fit=cover` y las utilities `calc(env(safe-area-inset-*, 0px) + margen)`. No volver a `max()`.
- Scrollbar oculto globalmente: no reintroducir `overflow` innecesario ni barras visibles.
- Animación `animate-rise` para entradas; respetar `prefers-reduced-motion`.
- Superficies redondeadas (`rounded-2xl` / `rounded-3xl`), bordes `ring-line`, tipografía Inter Variable local.
- Fuente local en `public/fonts/`; no reañadir `@fontsource-variable/inter`.

## Datos y Supabase

- Toda tabla nueva: migración en `supabase/migrations/`, `enable row level security` y policies con `(select auth.uid())`.
- Usar `maybeSingle()` para filas opcionales; si no hay fila, la UI cae a `AuthClaims`.
- Tipar filas en `src/lib/supabase/types.ts`.
- Nunca consultar Supabase desde el navegador para datos privados.
- Nunca escribir `service_role` en código ni en variables `PUBLIC_*`.

## Patrones de dominio financiero

Rel8 no es un banco. Es un centro de finanzas personales: ingresos, gastos mensuales, proyectos de ahorro, aportes extra de ahorro y resumen.

- **Importes**: guardar siempre como enteros en céntimos (`amount_cents`, `target_cents`), nunca `float` ni `double`.
- **Moneda**: columna `currency char(3)` con valor por defecto `EUR`. Formatear en servidor con `Intl.NumberFormat('es-ES', { style: 'currency', currency })`. No mezclar monedas sin conversión explícita.
- **Periodos**: usar `period text` con formato `YYYY-MM` e índice compuesto `(user_id, period)`. El “mes” es la unidad base de gastos e ingresos.
- **Categorías**: catálogo validado con Zod (enum o tabla de catálogo), nunca texto libre sin validar.
- **Ahorro**: `saved_cents` y el progreso de un proyecto se **derivan** de sus aportes; no se almacenan como fuente de verdad. Diferenciar aporte `monthly` de aporte `extra` con `is_extra boolean` o `type` enum.
- **Resumen**: agregaciones con `sum()` y `coalesce(..., 0)` en servidor; redondear solo al formatear. El resumen es un cálculo, no un saldo guardado.
- **RLS**: toda tabla financiera lleva `user_id uuid references auth.users(id)` y policies con `(select auth.uid()) = user_id`.
- **Vocabulario**: hablar de “ahorro acumulado”, “gastos del mes” o “ingresos del mes”; evitar “saldo disponible”, “cuenta bancaria” o “tarjeta” fuera del placeholder visual.

## Seguridad

- Middleware aplica `Cache-Control: private, no-store` a todas las respuestas.
- Endpoints que mutan sesión comprueban `Origin` contra `context.url.origin`.
- `safeNextPath()` bloquea `//`, `/\` y rutas externas.
- No guardar tokens en `localStorage`.
- No mostrar stack traces ni mensajes crudos de Supabase al usuario.

## Verificación obligatoria

Antes de dar por terminada cualquier feature:

```bash
pnpm check
pnpm build
```

Si hay error de tipos o build, corregirlo antes de reportar. Si la feature toca rutas, comprobar con `curl` o navegador: públicas 200, `/app` sin sesión 302 a `/login?next=...`.

## Git y flujo de trabajo

- Usar `pnpm`, nunca `npm`.
- `.env` está en `.gitignore`; no escuchar, imprimir ni commitear credenciales.
- Commits atómicos en inglés imperativo (ej.: `Hide scrollbar and fix PWA safe area on iOS`).
- Hacer `push` solo cuando el usuario lo pida explícitamente.

## Anti-patrones

- `getSession()` para proteger rutas.
- `createClient` suelto en una página SSR para datos privados.
- `localStorage` para la sesión.
- Tablas sin RLS.
- Mensajes de error en inglés o crudos de Supabase.
- Hardcodear URLs de Supabase o dominios de Vercel fuera de `.env`.
- Añadir dependencias con `npm`.
- Usar `float` para importes o guardar totales calculados como fuente de verdad.
- Llamar “saldo” a un importe que en realidad es ahorro acumulado o resumen del mes.
- Sobrescribir `specs.md` sin conservar los IDs `F-###` existentes.
