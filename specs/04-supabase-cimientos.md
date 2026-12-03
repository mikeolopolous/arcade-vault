# SPEC 04 — Cimientos de Supabase

> **Estado:** Implementado
> **Depende de:** Ninguna (no modifica pantallas ni comportamiento de SPEC 01–03)
> **Fecha:** 2026-12-02
> **Objetivo:** Conectar la app Next.js al proyecto de Supabase con clientes tipados, migraciones versionadas con la CLI y un healthcheck que lo demuestre.

---

## Por qué existe este spec

Las siguientes funcionalidades (cuentas reales, puntuaciones persistentes, Salón de la Fama real) necesitan base de datos. Antes de tocar la UI hace falta la infraestructura: dependencias, clientes de servidor y navegador, flujo de migraciones en el repo y tipos generados. Este spec la deja lista y verificable sin cambiar nada visible para el usuario.

---

## Alcance

**Dentro:**

- Dependencias `@supabase/supabase-js` y `@supabase/ssr`; `supabase` (CLI) como devDependency.
- `supabase init` y `supabase link` al proyecto `qkymtsjzsldlolysapqz`; carpeta `supabase/` versionada.
- Primera migración: función `public.health()` que devuelve `'ok'`.
- Tipos generados en `lib/supabase/database.types.ts`.
- Cliente de servidor (`lib/supabase/server.ts`, con `cookies()`) y cliente de navegador (`lib/supabase/client.ts`), ambos tipados con `Database`.
- Route Handler `GET /api/health/supabase` que llama a `rpc('health')`.
- Scripts npm para la CLI.
- Variables de entorno documentadas en `.env.example`.

**Fuera de alcance (para otros specs):**

- Supabase Auth y sustitución de la sesión falsa de `lib/session.tsx` (incluye `/acceso`).
- `proxy.ts` de refresco de sesión (va con el spec de Auth).
- Tablas de perfiles o puntuaciones, y migrar `saveScore` / `av_scores`.
- Datos reales en el Salón de la Fama o en la Home.
- Clave secreta / service role y cualquier operación administrativa.
- Stack local con Docker (`supabase start`).
- Edge Functions, Storage, Realtime.
- Tests automatizados.

---

## Modelo de datos

Migración `supabase/migrations/<timestamp>_health.sql` (nombre generado por `supabase migration new health`):

```sql
create or replace function public.health()
returns text
language sql
stable
security invoker
set search_path = ''
as $$ select 'ok'::text $$;

revoke execute on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
```

Tipos: `lib/supabase/database.types.ts`, generado, nunca editado a mano. Exporta `Database`.

Clientes:

```ts
// lib/supabase/server.ts  (solo servidor: import "server-only")
export async function createClient(): Promise<SupabaseClient<Database>>; // createServerClient + await cookies()

// lib/supabase/client.ts  ("use client" no requerido; se importa desde client components)
export function createClient(): SupabaseClient<Database>; // createBrowserClient
```

En `server.ts`, `setAll` envuelve `cookieStore.set` en `try/catch` (llamado desde Server Components no puede escribir cookies; el refresco lo hará el proxy del spec de Auth).

Variables de entorno (`.env.example` y `.env.local`):

| Variable | Pública | Obligatoria | Uso |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Sí | URL del proyecto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí | Sí | Clave `sb_publishable_…` |
| `SUPABASE_DB_PASSWORD` | No | Solo CLI | `supabase link` / `db push` (ya existe) |

Respuesta del healthcheck:

| Caso | Estado HTTP | Cuerpo |
| --- | --- | --- |
| `rpc('health')` devuelve `'ok'` | 200 | `{ "ok": true }` |
| Faltan variables, error de red o de Postgres | 503 | `{ "ok": false }` (el detalle va a `console.error`) |

Siempre con `Cache-Control: no-store`.

Scripts npm:

| Script | Comando |
| --- | --- |
| `db:new` | `supabase migration new` |
| `db:push` | `supabase db push --remote` |
| `db:types` | `supabase gen types typescript --remote --linked --schema public > lib/supabase/database.types.ts` |

---

## Mapa de rutas y archivos

| Ruta | Archivo | Tipo |
| --- | --- | --- |
| `/api/health/supabase` | `app/api/health/supabase/route.ts` (nuevo) | Route Handler `GET`, dinámico |

Archivos nuevos:

- `supabase/config.jsonc` — generado por `supabase init`.
- `supabase/migrations/<timestamp>_health.sql` — función `health`.
- `lib/supabase/server.ts`, `lib/supabase/client.ts` — clientes.
- `lib/supabase/database.types.ts` — tipos generados.
- `app/api/health/supabase/route.ts` — healthcheck.

Archivos modificados:

- `package.json` / `package-lock.json` — dependencias y scripts `db:*`.
- `.env.example` — dos variables nuevas con comentario.
- `.gitignore` — entradas de `supabase/.temp` y `supabase/.branches` si `supabase init` no las añade.

Sin cambios: `lib/session.tsx`, componentes y páginas existentes.

---

## Plan de implementación

Antes de empezar: leer `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`, `01-app/02-guides/environment-variables.md`, `data-security.md` y la referencia de `cookies()` y `connection()`, respetando los avisos de deprecación y el impacto de `cacheComponents` en Route Handlers. Consultar la documentación actual de `@supabase/ssr` para Next.js (firma `getAll`/`setAll`).

1. **Dependencias y entorno.** `npm install @supabase/supabase-js @supabase/ssr` y `npm install -D supabase`. Añadir las dos variables a `.env.example` y valores reales a `.env.local` (URL y publishable key del proyecto). Verificar: `npm run build` pasa sin cambios visibles.
2. **CLI.** `npx supabase init` y `npx supabase link --project-ref qkymtsjzsldlolysapqz` (usa `SUPABASE_DB_PASSWORD`). Añadir los scripts `db:*`. Revisar `.gitignore`. Verificar: `git status` muestra `supabase/config.jsonc` y no `supabase/.temp`.
3. **Migración `health`.** `npm run db:new -- health`, escribir el SQL del modelo de datos, `npm run db:push`. Verificar: `select public.health();` en el SQL editor devuelve `ok`; `list_migrations` muestra una migración; los advisors de seguridad no reportan la función.
4. **Tipos.** `npm run db:types`. Verificar: `lib/supabase/database.types.ts` contiene `health` en `Functions` y `npx tsc --noEmit` pasa.
5. **Clientes.** Crear `lib/supabase/server.ts` (con `import "server-only"`) y `lib/supabase/client.ts`, ambos tipados con `Database` y leyendo las variables `NEXT_PUBLIC_*`. Verificar: `npx tsc --noEmit` pasa.
6. **Healthcheck.** Crear `app/api/health/supabase/route.ts`: `GET` usa el cliente de servidor, llama a `rpc('health')` y responde según la tabla, con `no-store`. Asegurar que se ejecuta en cada petición (no prerenderizado en build). Verificar: `curl -i localhost:3000/api/health/supabase` → 200 `{"ok":true}`.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] `package.json` incluye `@supabase/supabase-js` y `@supabase/ssr` en `dependencies`, `supabase` en `devDependencies` y los scripts `db:new`, `db:push` y `db:types`.
- [ ] `supabase/config.jsonc` y exactamente una migración `*_health.sql` están versionados.
- [ ] En el proyecto remoto, `select public.health();` devuelve `ok` y la migración aparece aplicada.
- [ ] `npm run db:types` regenera `lib/supabase/database.types.ts` sin diferencias respecto al versionado.
- [ ] Con `.env.local` válido, `GET /api/health/supabase` responde 200 con `{"ok":true}` y `Cache-Control: no-store`.
- [ ] Con `NEXT_PUBLIC_SUPABASE_URL` vacía o incorrecta, responde 503 con `{"ok":false}` y el servidor registra el motivo en consola.
- [ ] El healthcheck refleja el estado actual en cada petición en `npm run start` (no queda congelado del build).
- [ ] Importar `lib/supabase/server.ts` desde un client component falla en build (`server-only`).
- [ ] `.env.example` documenta `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; `.env.local` no está versionado.
- [ ] `SUPABASE_DB_PASSWORD` no aparece en `.next/static` (`grep`).
- [ ] Las pantallas `/`, `/biblioteca`, `/salon`, `/acceso` y `/acerca` funcionan igual que antes, con la sesión de `localStorage`.
- [ ] Los advisors de seguridad de Supabase no reportan avisos nuevos.
- [ ] No existe ningún archivo `.jsx` nuevo ni uso de `any` en el código añadido.

---

## Decisiones

- **Sí:** spec solo de cimientos. Mantiene el objetivo en una frase; Auth y puntuaciones son dominios con decisiones propias.
- **No:** migrar Auth o puntuaciones aquí. Tocaría sesión, `/acceso`, juegos y Salón a la vez.
- **Sí:** Supabase CLI como devDependency con migraciones en `supabase/migrations`. Esquema reproducible, revisable en PR y con versión de CLI fijada.
- **No:** aplicar migraciones solo con el MCP remoto. El SQL no quedaría en el repo.
- **No:** stack local con Docker. Requisito extra sin necesidad actual.
- **Sí:** `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Esquema de claves actual de Supabase.
- **No:** anon key legacy ni secret key. La primera está en retirada; la segunda no tiene uso todavía.
- **Sí:** healthcheck con RPC `public.health()`. Prueba conexión real a Postgres y valida el flujo migración → push → tipos.
- **No:** tabla `ping` ni health de Auth. La tabla deja basura en el esquema; Auth no prueba Postgres.
- **Sí:** función `security invoker` con `search_path = ''` y `execute` solo para `anon` y `authenticated`. Cumple los advisors de Supabase.
- **Sí:** respuesta del healthcheck sin detalle de errores (`{ ok }`). No filtra información interna; el detalle va a logs.
- **No:** `proxy.ts` de refresco de sesión. Sin Auth no hay sesión que refrescar; va con el spec de Auth.
- **Sí:** `lib/session.tsx` y `saveScore` intactos. Este spec no cambia comportamiento visible.
- **Sí:** variables en `.env.example` (el archivo versionado), no en `.env.example`.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| `cacheComponents` prerenderiza el Route Handler en build y congela la respuesta | Leer `route.md` antes del paso 6; usar `cookies()`/`connection()` para forzar render dinámico; criterio de aceptación con `npm run start`. |
| La API de `@supabase/ssr` (cookies `getAll`/`setAll`) cambia entre versiones | Consultar la documentación actual antes del paso 5. |
| `supabase link`/`db push` falla por contraseña o red | `SUPABASE_DB_PASSWORD` documentada en `.env.example`; la CLI la pide de forma interactiva si falta. |
| Se versionan archivos temporales de la CLI | Revisar `.gitignore` en el paso 2. |
| Los tipos generados quedan desfasados del esquema | Script `db:types` y criterio de aceptación que compara la regeneración. |
| La función `health` expone algo sensible | Solo devuelve `'ok'`, sin acceso a tablas, `security invoker` y `search_path` vacío. |

---

## Qué **no** entra en este spec

- Supabase Auth y `proxy.ts`.
- Tablas de perfiles y puntuaciones.
- Datos reales en Salón de la Fama o Home.
- Service role / secret key.
- Stack local con Docker.
- Edge Functions, Storage, Realtime.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
