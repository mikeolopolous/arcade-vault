# SPEC 06 — Leaderboard real en Supabase

> **Estado:** Implementado
> **Depende de:** SPEC 01 (`01-mvp-pantallas-visuales.md`: Salón de la Fama, ficha de detalle, modal de fin), SPEC 04 (`04-supabase-cimientos.md`: clientes, migraciones y tipos), SPEC 05 (`05-asteroids-jugable.md`: puntuaciones reales de `GamePlayer`)
> **Fecha:** 2026-12-03
> **Objetivo:** Guardar las puntuaciones en las tablas `games` y `scores` de Supabase y mostrar rankings reales en el Salón de la Fama y en la ficha de cada juego.

---

## Por qué existe este spec

Hoy la competición es de mentira: "GUARDAR PUNTUACIÓN" escribe en `localStorage` (`av_scores`), y el Salón de la Fama y la ficha de detalle muestran filas inventadas con `seededScores`. Con los cimientos de SPEC 04 y un juego real desde SPEC 05, este spec cierra el ciclo: jugar → guardar en la base de datos → aparecer en el ranking. Todavía no hay Supabase Auth, así que las puntuaciones son anónimas, con iniciales, como en un arcade clásico.

Este spec es la primera mitad de un trabajo que se dividió en dos. Las tarjetas (récord en biblioteca y Home) y las secciones de la Home (recientes y top jugadores) van en SPEC 07.

---

## Alcance

**Dentro:**

- Migración con la tabla `games` (`id`, `title`, `created_at`), sembrada con los 9 juegos actuales de `GAMES`.
- Migración con la tabla `scores` (`game_id` → `games.id`, `name`, `score`, `created_at`), con `CHECK` de validación, índice para el ranking y RLS.
- Funciones SQL `leaderboard`, `game_stats` y `player_best`.
- Tipos regenerados en `lib/supabase/database.types.ts`.
- Cliente público sin cookies (`lib/supabase/public.ts`) para lecturas cacheables.
- Lecturas en servidor con `'use cache'` + `cacheTag('leaderboard-<id>')`.
- Server Action `submitScore` que valida, inserta e invalida el tag del juego.
- Modal "FIN DEL JUEGO": guarda en Supabase, con los estados guardando, guardado y error (con reintento); botón deshabilitado si el nombre no es válido o la puntuación es 0.
- Salón de la Fama: podio y top 12 reales por juego, estado vacío y estado de error.
- Fila "TU MEJOR MARCA EN …" real, buscando por `user.name` de la sesión local.
- Ficha `/juegos/[id]`: top 10, "Mejor global" y "Partidas" reales.
- Se deja de escribir en `av_scores`; se elimina `saveScore` de `lib/session.tsx`.
- Se elimina `seededScores` y `ScoreRow` de `lib/data.ts` (deja de tener usos).

**Fuera de alcance (para otros specs):**

- Récord (`best`) de las tarjetas de biblioteca y Home → SPEC 07.
- `RECENT_SCORES` y `TOP_PLAYERS` de la Home → SPEC 07.
- Eliminar `best` y `plays` del tipo `Game` (las tarjetas los siguen usando hasta SPEC 07).
- Supabase Auth, `user_id` en `scores` y nombres únicos o reservados.
- Antitrampas (validar la partida en el servidor, firmas, límite de peticiones).
- Migrar o leer las puntuaciones que ya existan en `av_scores`.
- Cola local o reintento automático cuando Supabase falla.
- Mover textos, portadas o categorías del catálogo a la base de datos.
- Moderación de nombres o borrado de puntuaciones.
- Realtime (actualizar el ranking sin recargar).
- Tests automatizados.

---

## Modelo de datos

### Migración `supabase/migrations/<timestamp>_leaderboard.sql`

```sql
-- Catálogo mínimo: la fuente de textos y portadas sigue siendo lib/data.ts
create table public.games (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (char_length(title) between 1 and 40),
  created_at timestamptz not null default now()
);

insert into public.games (id, title) values
  ('asteroids', 'ASTEROIDS'),
  ('bloque-buster', 'BLOQUE BUSTER'),
  ('caida', 'CAÍDA'),
  ('serpentina', 'SERPENTINA'),
  ('gloton', 'GLOTÓN'),
  ('invasores', 'INVASORES'),
  ('rocas', 'ROCAS'),
  ('ranaria', 'RANARIA'),
  ('duelo-pixel', 'DUELO PIXEL');

create table public.scores (
  id bigint generated always as identity primary key,
  game_id text not null references public.games (id) on delete cascade,
  name text not null check (name ~ '^[A-Z0-9_]{1,10}$'),
  score integer not null check (score between 1 and 10000000),
  created_at timestamptz not null default now()
);

create index scores_game_score_idx
  on public.scores (game_id, score desc, created_at asc);

alter table public.games enable row level security;
alter table public.scores enable row level security;

create policy "games: lectura pública" on public.games
  for select to anon, authenticated using (true);

create policy "scores: lectura pública" on public.scores
  for select to anon, authenticated using (true);

create policy "scores: inserción anónima" on public.scores
  for insert to anon, authenticated with check (true); -- la validación la hacen los CHECK

-- Sin políticas de update ni delete: nadie puede modificar ni borrar desde la API.
```

### Funciones (misma migración)

Todas: `language sql`, `stable`, `security invoker`, `set search_path = ''`, `revoke execute … from public` y `grant execute … to anon, authenticated` (el mismo patrón que `health` en SPEC 04).

```sql
-- Mejor marca por nombre; empate → gana la más antigua.
public.leaderboard(p_game_id text, p_limit integer)
  returns table (rank bigint, name text, score integer, created_at timestamptz)

-- Récord y número de puntuaciones guardadas. Sin filas → best null, plays 0.
public.game_stats(p_game_id text)
  returns table (best integer, plays bigint)

-- Mejor marca de un nombre y su puesto en el ranking (mismo criterio que leaderboard).
-- Sin filas para ese nombre → cero filas.
public.player_best(p_game_id text, p_name text)
  returns table (rank bigint, score integer, created_at timestamptz)
```

Criterio de ranking (común a `leaderboard` y `player_best`): por cada `name` se toma la fila con mayor `score` (en caso de empate, la de menor `created_at`); después se ordena por `score desc, created_at asc` y `rank = row_number()`.

### Tipos de la app (`lib/leaderboard.ts`)

```ts
export type LeaderboardRow = {
  rank: number;
  name: string;
  score: number;
  date: string; // "dd/mm/aaaa", formateada en servidor en UTC
};

export type GameStats = {
  best: number | null; // null = nadie ha jugado
  plays: number;
};

export type LeaderboardResult<T> = { ok: true; data: T } | { ok: false };
```

Funciones de lectura (solo servidor, `import "server-only"`):

```ts
export async function getLeaderboard(gameId: string, limit: number): Promise<LeaderboardRow[]>; // 'use cache' + cacheTag(`leaderboard-${gameId}`)
export async function getGameStats(gameId: string): Promise<GameStats>; // 'use cache' + cacheTag(`leaderboard-${gameId}`)
export function leaderboardTag(gameId: string): string; // `leaderboard-${gameId}`
```

Las funciones con `'use cache'` lanzan una excepción si Supabase falla (así el error no se queda en caché). Las páginas las envuelven en `try/catch` y convierten el resultado a `LeaderboardResult`.

### Cliente público (`lib/supabase/public.ts`)

```ts
import "server-only";
export function createPublicClient(): SupabaseClient<Database>; // createClient de supabase-js, publishable key, sin cookies ni sesión
```

Hace falta porque dentro de `'use cache'` no se puede llamar a `cookies()`.

### Server Action (`app/juegos/[id]/jugar/actions.ts`)

```ts
"use server";

export type SubmitScoreResult =
  | { status: "saved" }
  | { status: "invalid" } // nombre, puntuación o juego no válidos
  | { status: "unavailable" }; // error de red o de Postgres (el detalle va a console.error)

export async function submitScore(input: {
  gameId: string;
  name: string;
  score: number;
}): Promise<SubmitScoreResult>;
```

Pasos: normalizar `name` (`trim` + mayúsculas) → validar con las mismas reglas que los `CHECK` y comprobar que `gameId` está en `GAMES` → `insert` con el cliente de servidor de SPEC 04 → invalidar `leaderboard-<gameId>` (con `updateTag` o la API que indiquen los docs de Next 16 para Server Actions) → devolver el resultado.

### Reglas de validación (compartidas en `lib/leaderboard-rules.ts`, sin `server-only`)

| Campo    | Regla                                        | Dónde se aplica                                             |
| -------- | -------------------------------------------- | ----------------------------------------------------------- |
| `name`   | `^[A-Z0-9_]{1,10}$` tras `trim` y mayúsculas | Input del modal (filtra caracteres), Server Action, `CHECK` |
| `score`  | Entero, 1 – 10.000.000                       | Botón deshabilitado con 0, Server Action, `CHECK`           |
| `gameId` | Existe en `GAMES` y en `games`               | Server Action, FK                                           |

### Estados del modal "FIN DEL JUEGO"

| Estado   | Qué se ve                                                                              |
| -------- | -------------------------------------------------------------------------------------- |
| `idle`   | Input + "GUARDAR PUNTUACIÓN" (deshabilitado si el nombre no es válido o `score === 0`) |
| `saving` | Botón deshabilitado con el texto "GUARDANDO…"; el input queda bloqueado                |
| `saved`  | "▸ PUNTUACIÓN GUARDADA_" (igual que hoy)                                               |
| `error`  | "NO SE PUDO GUARDAR" + el botón vuelve a habilitarse como "REINTENTAR"                 |

"JUGAR DE NUEVO" devuelve el estado a `idle`.

### Estados de lectura (Salón y ficha)

| Caso                 | Salón de la Fama                                                                     | Ficha `/juegos/[id]`                                                                            |
| -------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Con datos            | Podio (1–3) + tabla hasta 12 filas                                                   | Lista hasta 10 filas; "Mejor global" = `best`; "Partidas" = `plays` (`toLocaleString("es-ES")`) |
| Menos de 3 jugadores | Puestos vacíos del podio con `---`                                                   | —                                                                                               |
| Sin puntuaciones     | Podio con `---` y tabla con "SÉ EL PRIMERO EN JUGAR" + enlace a `/juegos/<id>/jugar` | Lista con "SÉ EL PRIMERO EN JUGAR"; "Mejor global" `—`; "Partidas" `0`                          |
| Error de Supabase    | "RANKING NO DISPONIBLE" en lugar del podio y la tabla                                | "RANKING NO DISPONIBLE" en la lista; "Mejor global" y "Partidas" `—`                            |

### "TU MEJOR MARCA EN …" (Salón)

- Solo con sesión local (`user` no nulo).
- `HallOfFame` (client) llama a `rpc('player_best', { p_game_id, p_name: user.name })` con el cliente de navegador de SPEC 04 al cambiar de pestaña o de usuario.
- Con una fila: muestra puesto, nombre, puntuación y fecha reales. Sin filas o con error: la fila no se muestra.

---

## Mapa de rutas y archivos

| Ruta                 | Archivo                          | Cambio                                                                                                |
| -------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `/salon`             | `app/salon/page.tsx`             | Server Component: lee `getLeaderboard(id, 12)` para cada juego de `GAMES` y se lo pasa a `HallOfFame` |
| `/juegos/[id]`       | `app/juegos/[id]/page.tsx`       | Lee `getLeaderboard(id, 10)` y `getGameStats(id)`                                                     |
| `/juegos/[id]/jugar` | `app/juegos/[id]/jugar/page.tsx` | Sin cambios                                                                                           |

Archivos nuevos:

- `supabase/migrations/<timestamp>_leaderboard.sql` — tablas, semilla, RLS y funciones.
- `lib/supabase/public.ts` — cliente sin cookies.
- `lib/leaderboard.ts` — tipos y lecturas cacheadas.
- `lib/leaderboard-rules.ts` — validación compartida entre el cliente y el servidor.
- `app/juegos/[id]/jugar/actions.ts` — `submitScore`.

Archivos modificados:

- `lib/supabase/database.types.ts` — regenerado.
- `lib/session.tsx` — se eliminan `saveScore`, `SavedScore` y `SCORES_KEY`.
- `lib/data.ts` — se eliminan `seededScores`, `PLAYERS` y `ScoreRow`.
- `components/game-player.tsx` — el modal usa `submitScore` y los estados `idle` / `saving` / `saved` / `error`.
- `components/hall-of-fame.tsx` — recibe los rankings por props; estados vacío y de error; "TU MEJOR MARCA" real.
- `app/globals.css` — estilos de los estados vacío, de error y de guardado (si hacen falta).

Sin cambios: `GAMES` (contenido), `best` y `plays` del tipo `Game`, `components/game-card.tsx`, `components/library.tsx`, `app/page.tsx`, `lib/home-data.ts`.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` las guías de `cacheComponents` / `'use cache'`, `cacheTag`, `updateTag` / `revalidateTag`, Server Actions (Server Functions) y la de seguridad de datos, respetando los avisos de deprecación. Usar `/frontend-design` para los estados vacío, de error y de guardado.

1. **Migración.** `npm run db:new -- leaderboard`, escribir el SQL del modelo de datos (tablas, semilla, índice, RLS y las tres funciones) y `npm run db:push`. Verificar: en el SQL editor, `select * from public.games` devuelve 9 filas; insertar como `anon` una fila con `name = 'abc'` o `score = 0` falla; `select * from public.leaderboard('asteroids', 12)` devuelve cero filas; los advisors de seguridad no muestran avisos nuevos.
2. **Tipos y cliente público.** `npm run db:types`; crear `lib/supabase/public.ts`. Verificar: `database.types.ts` contiene `games`, `scores`, `leaderboard`, `game_stats` y `player_best`; `npx tsc --noEmit` pasa.
3. **Lecturas cacheadas.** Crear `lib/leaderboard-rules.ts` y `lib/leaderboard.ts` (`getLeaderboard`, `getGameStats`, `leaderboardTag`, formato de fecha `dd/mm/aaaa` en UTC). Verificar: `npx tsc --noEmit` pasa.
4. **Ficha de detalle.** `app/juegos/[id]/page.tsx` usa `getLeaderboard(id, 10)` y `getGameStats(id)` con los estados de la tabla. Verificar: `/juegos/asteroids` muestra "SÉ EL PRIMERO EN JUGAR", "Mejor global" `—` y "Partidas" `0`; con una fila insertada a mano y el tag invalidado, la fila aparece.
5. **Salón de la Fama.** `app/salon/page.tsx` lee los rankings y se los pasa a `HallOfFame`; podio y tabla reales, estados vacío y de error; "TU MEJOR MARCA" con `player_best`. Verificar: las pestañas cambian sin recargar; con `NEXT_PUBLIC_SUPABASE_URL` incorrecta aparece "RANKING NO DISPONIBLE" y la página no falla.
6. **Guardado.** Crear `submitScore`; el modal de `GamePlayer` la usa con los estados `idle` / `saving` / `saved` / `error`; se eliminan `saveScore` de `lib/session.tsx` y `seededScores` / `ScoreRow` / `PLAYERS` de `lib/data.ts`. Verificar: jugar a ASTEROIDS, guardar con iniciales y ver la puntuación en `/salon` y `/juegos/asteroids` sin reiniciar el servidor; `av_scores` ya no cambia.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] Existe exactamente una migración nueva `*_leaderboard.sql` y aparece aplicada en el proyecto remoto.
- [ ] `public.games` tiene 9 filas y sus `id` coinciden uno a uno con los de `GAMES`.
- [ ] Como `anon`, `insert` en `scores` funciona con datos válidos y falla con: `name` en minúsculas, vacío o de más de 10 caracteres; `score` 0, negativo o mayor que 10.000.000; `game_id` inexistente.
- [ ] Como `anon`, `update` y `delete` en `scores` y `insert` en `games` no afectan a ninguna fila.
- [ ] `leaderboard` devuelve cada nombre una sola vez con su mejor marca; con empate de puntuación va primero la más antigua.
- [ ] `npm run db:types` regenera `lib/supabase/database.types.ts` sin diferencias respecto al versionado.
- [ ] Guardar una puntuación desde el modal la muestra en `/salon` y en `/juegos/<id>` en la siguiente navegación, también en `npm run start`.
- [ ] Las puntuaciones de otros juegos no se invalidan al guardar (solo cambia el tag del juego afectado).
- [ ] Durante el guardado el botón muestra "GUARDANDO…" y no se puede pulsar dos veces (una sola fila insertada).
- [ ] Con Supabase caído, el modal muestra "NO SE PUDO GUARDAR" y "REINTENTAR" funciona cuando vuelve la conexión.
- [ ] Con 0 puntos o sin iniciales válidas, "GUARDAR PUNTUACIÓN" está deshabilitado.
- [ ] Llamar a `submitScore` a mano con datos no válidos devuelve `{ status: "invalid" }` y no inserta nada.
- [ ] El Salón muestra podio y hasta 12 filas reales por juego; con menos de 3 jugadores, los puestos vacíos muestran `---`; sin puntuaciones, "SÉ EL PRIMERO EN JUGAR".
- [ ] La ficha muestra hasta 10 filas reales, "Mejor global" real (o `—`) y "Partidas" igual al número de puntuaciones guardadas del juego.
- [ ] Con `NEXT_PUBLIC_SUPABASE_URL` incorrecta, `/salon` y `/juegos/<id>` cargan y muestran "RANKING NO DISPONIBLE", sin pantalla de error de Next.
- [ ] Un error de lectura no se queda en caché: al restaurar la conexión, el ranking vuelve a aparecer.
- [ ] Con sesión local cuyo nombre tiene puntuación en el juego, "TU MEJOR MARCA" muestra su puesto y su marca reales; sin puntuación o sin sesión, la fila no aparece.
- [ ] `localStorage` ya no recibe escrituras en `av_scores`; `saveScore`, `seededScores` y `ScoreRow` no existen en el código.
- [ ] Las tarjetas de biblioteca y Home y las secciones de la Home siguen igual que antes (datos de ejemplo).
- [ ] Los advisors de seguridad de Supabase no reportan avisos nuevos.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo ni uso de `any` en el código añadido.

---

## Decisiones

- **Sí:** dividir en SPEC 06 (datos, guardado, Salón y ficha) y SPEC 07 (tarjetas y Home). Decisión del usuario; un solo spec tocaba base de datos, guardado y cuatro pantallas.
- **Sí:** tabla `games` mínima (`id`, `title`, `created_at`) sembrada en la migración. Da integridad referencial a `scores` sin mover el catálogo; `lib/data.ts` sigue siendo la fuente de textos y portadas.
- **No:** catálogo completo en Supabase. Cambiaría `generateStaticParams` y el caché de todas las páginas; no aporta al objetivo.
- **Sí:** puntuaciones anónimas con iniciales. No hay Auth todavía; es el modelo de un arcade clásico. Se acepta que cualquiera puede publicar puntuaciones falsas.
- **No:** esperar a Supabase Auth ni añadir `user_id` nullable. La columna se añadirá en el spec de Auth junto con su política RLS.
- **Sí:** escribir con una Server Action que valida antes de insertar. La validación vive en el servidor y en los `CHECK`; el cliente solo la refleja.
- **No:** insert directo desde el navegador ni RPC `security definer`. El primero deja la validación solo en Postgres; el segundo salta la RLS sin necesidad.
- **Sí:** ranking por mejor marca de cada nombre, con empate a favor de la más antigua. Evita que un jugador ocupe todo el top.
- **Sí:** `best` y `plays` reales en la ficha, partiendo de cero, sin datos de ejemplo. `plays` = número de puntuaciones guardadas (no se registran las partidas sin guardar).
- **No:** migración de datos de ejemplo. Mezclaría jugadores ficticios con reales en un ranking "real".
- **Sí:** dejar de usar `av_scores` sin migrar su contenido. Esos datos solo existían en cada navegador y nunca fueron públicos.
- **Sí:** error visible con reintento manual al guardar. Una cola local con reintento automático añade complejidad para un caso poco frecuente.
- **Sí:** `'use cache'` + `cacheTag` por juego, invalidado al guardar. La puntuación se ve al momento y las páginas siguen siendo rápidas.
- **Sí:** cliente público sin cookies para las lecturas cacheadas. `cookies()` no se puede usar dentro de `'use cache'` y las lecturas no dependen del usuario.
- **Sí:** validación estricta: nombre `^[A-Z0-9_]{1,10}$` y puntuación entre 1 y 10.000.000. Coincide con el input actual (mayúsculas y 10 caracteres) y descarta partidas vacías.
- **Sí:** "TU MEJOR MARCA" real, buscando por `user.name`, leída desde el cliente con `player_best`. La sesión vive en `localStorage` y el servidor no la conoce; se acepta que el nombre no es único.
- **Sí:** fechas formateadas en servidor en UTC como `dd/mm/aaaa`. Evita diferencias de hidratación y de caché por zona horaria.
- **No:** Realtime. Con la invalidación por tag basta para que una puntuación se vea en la siguiente navegación.
- **Sí:** npm run build requiere Supabase accesible. Next 16 aborta el prerender si una función 'use cache' lanza una excepción; se prefiere que el build falle a publicar rankings erróneos.

---

## Riesgos

| Riesgo                                                                     | Mitigación                                                                                                                                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Puntuaciones falsas o spam (inserción anónima)                             | `CHECK` de rango y formato; validación en la Server Action; antitrampas y Auth quedan para otros specs. Riesgo aceptado.                                       |
| `'use cache'` guarda un error o un resultado vacío por fallo de red        | Las funciones cacheadas lanzan una excepción en caso de error (no se cachea); `try/catch` en la página; criterio de aceptación específico.                     |
| Usar `cookies()` dentro de `'use cache'` rompe el build                    | Cliente público `lib/supabase/public.ts` sin cookies para todas las lecturas cacheadas.                                                                        |
| La API de invalidación (`updateTag` / `revalidateTag`) cambió en Next 16   | Leer los docs de `node_modules/next/dist/docs/` antes del paso 3; criterio de aceptación en `npm run start`.                                                   |
| Un juego nuevo en `GAMES` sin fila en `games` hace fallar la FK al guardar | La Server Action devuelve `invalid`/`unavailable` sin romper; criterio que compara `games` con `GAMES`; añadir un juego requiere migración (documentado aquí). |
| Las funciones SQL reportan avisos de seguridad                             | El mismo patrón que `health`: `security invoker`, `search_path = ''` y `execute` solo para `anon` y `authenticated`.                                           |
| Doble clic en "GUARDAR" inserta dos filas                                  | Estado `saving` que deshabilita el botón y el input.                                                                                                           |
| El Salón hace 9 consultas por render                                       | Cada una está cacheada por tag; solo se repite la del juego invalidado.                                                                                        |
| `player_best` desde el navegador expone puntuaciones                       | Solo lee datos que ya son públicos (RLS de lectura pública).                                                                                                   |

---

## Qué **no** entra en este spec

- Récord de las tarjetas y secciones de la Home (SPEC 07).
- Eliminar `best` / `plays` del tipo `Game`.
- Supabase Auth, `user_id` y nombres únicos.
- Antitrampas y límite de peticiones.
- Migrar `av_scores` y cola de reintento.
- Catálogo completo en la base de datos.
- Moderación y borrado de puntuaciones.
- Realtime.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
