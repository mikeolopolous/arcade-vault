# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Arcade Vault: plataforma para jugar online y competir por la mayor cantidad de puntos.

Estado: specs 01–09 implementados (ver `specs/`).

- Rutas: `/` (home), `/biblioteca`, `/juegos/[id]` (ficha), `/juegos/[id]/jugar` (reproductor), `/salon` (rankings), `/acerca` (contacto), `/acceso` y `/api/health/supabase`.
- Juegos con motor real: `asteroids`, `caida`, `bloque-buster` y `serpentina`. El resto de `GAMES` (`lib/data.ts`) usa la simulación del reproductor. (ver `references/implemented-games.md`)

No hay framework de tests configurado todavía.

## Comandos

```bash
npm run dev      # servidor de desarrollo (Turbopack)
npm run build    # build de producción
npm run start    # servir el build
npm run lint     # ESLint (flat config en eslint.config.mjs)
npm run format   # Prettier sobre todo el repo
npx tsc --noEmit # verificación de tipos (no hay script)

npm run db:new -- <nombre> # crea supabase/migrations/<timestamp>_<nombre>.sql
npm run db:push            # aplica las migraciones al proyecto remoto (requiere SUPABASE_DB_PASSWORD)
npm run db:types           # regenera lib/supabase/database.types.ts
```

`lib/supabase/database.types.ts` es generado: no lo edites a mano.

## Flujo de trabajo: Spec Driven Design

1. `/spec <descripción>` crea `specs/NN-slug.md` con estado `Borrador`.
2. El usuario lo relee y lo pasa a `Aprobado`.
3. `/spec-impl NN-slug` crea la rama `spec-NN-slug` (`AutoCreateBranch: true` en `specs/.spec-config.yml`) e implementa paso a paso, con pausas para revisar los diffs.
4. Al terminar, el spec pasa a `Implementado` y se abre un PR a `master`.

Para añadir un juego jugable usa `/game-spec <carpeta de references/started-games o idea>`. Es una skill propia del repo que especializa `/spec` y genera `specs/NN-<id>-jugable.md`. Los puntos de integración de un juego están en `.agents/skills/game-spec/integration.md`: léelo antes de tocar motores, catálogo o leaderboard.

Las skills viven en `.agents/skills/`, con symlinks en `.claude/skills/`. `spec` y `spec-impl` vienen de `Klerith/fernando-skills` (`npx skills@latest add Klerith/fernando-skills`, fijadas en `skills-lock.json`); `game-spec` es local. Las tres tienen `disable-model-invocation`: solo las lanza el usuario.

## Skills

Usa siempre /frontend-design para diseñar la interfaz de usuario, incluidas las portadas `cover-*` nuevas.

## Tooling de Claude

- **Hook de formato**: `.claude/settings.json` ejecuta `.claude/hooks/format-and-lint.sh` tras cada `Write` o `Edit`. Aplica Prettier a cualquier archivo del proyecto y `eslint --fix` a los JS/TS. Si ESLint no puede corregir algo, el hook sale con código 2 y devuelve el error: arréglalo, no lo ignores. Necesita `jq`.
- **Estilo**: Prettier con `printWidth: 100`, comillas dobles, punto y coma y `trailingComma: all`. `eslint-config-prettier` va al final del flat config.
- **MCP `supabase`** (`.mcp.json`): ligado al proyecto remoto. Úsalo para inspeccionar tablas, logs y advisors. Los cambios de esquema o de datos del catálogo van siempre por una migración en `supabase/migrations/`, no con SQL directo por MCP.

## Next.js: versión con cambios incompatibles

Next 16.4.6 + React 19.3. Según `AGENTS.md`, las APIs y convenciones difieren de lo conocido: **lee la guía relevante en `node_modules/next/dist/docs/`** (`01-app`, `02-pages`, `03-architecture`, `04-community`) antes de escribir código de Next. Hace caso a los avisos de deprecación. `AGENTS.md` lo regenera `next dev`; no lo borres.

`experimental.agentFeedback` está activo: `AGENTS.md` pide una pasada de feedback de Next.js antes de la respuesta final de cada petición.

## Arquitectura

### Renderizado y caché

`next.config.ts` activa `cacheComponents: true` y `partialPrefetching: true`. `cacheComponents` cambia el modelo de caché y renderizado (Partial Prerendering): consulta los docs antes de usar fetching de datos o APIs dinámicas. Patrones ya usados, que hay que repetir:

- `params` y los datos dinámicos se leen dentro de `<Suspense>` (`app/juegos/[id]/page.tsx`, `app/juegos/[id]/jugar/page.tsx`, `app/salon/page.tsx`).
- Las lecturas se cachean con `"use cache"` + `cacheTag` (`lib/leaderboard.ts`, tag `leaderboard-<id>`). Las mutaciones invalidan con `updateTag` (`submitScore` en `app/juegos/[id]/jugar/actions.ts`).
- `connection()` fuerza la ejecución en cada petición (`app/api/health/supabase/route.ts`).

El layout raíz usa el tipo global `LayoutProps<"/">` (generado por Next, sin import).

### Catálogo

`GAMES` en `lib/data.ts` es la fuente de textos, portadas y rutas: de ahí salen `generateStaticParams`, las pestañas del Salón e `isKnownGameId`. El orden importa: el primer juego es la primera tarjeta de la Home y la pestaña por defecto del Salón.

`public.games` en Supabase solo guarda `id` y `title`, para la FK de `public.scores`. Un `id` nuevo sin fila en `public.games` hace fallar el guardado de puntuaciones: necesita una migración.

### Motores de juego

- Contrato en `lib/games/types.ts`: `GameEngine` (`start`, `pause`, `resume`, `restart`, `destroy`), `GameEngineEvents` (`onStats`, `onGameOver`) y `GameDefinition` (`create`, `controls`, `hasLives`).
- Registro en `lib/games/registry.ts` (`GAME_ENGINES`: id del catálogo → `GameDefinition`). Un juego sin entrada usa la simulación.
- Un motor por carpeta: `lib/games/<id>/engine.ts`. La plantilla es el bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts`.
- `components/game-canvas.tsx` (canvas de 800×600, 4:3) y `components/game-player.tsx` (HUD, pausa, modal de guardado) son genéricos: un juego nuevo no los toca.
- El módulo de un motor no toca `window` ni `document` al importarse. Los assets van en `public/games/<id>/` y se cargan dentro de `start()`.
- `destroy` es idempotente: Strict Mode monta dos veces.

### Supabase y leaderboard

- Tres clientes en `lib/supabase/`: `client.ts` (navegador), `server.ts` (con cookies, uno nuevo por petición) y `public.ts` (sin sesión, para lecturas dentro de `"use cache"`, donde no se puede llamar a `cookies()`). Solo se usa la publishable key.
- Tablas `games` y `scores` con RLS: lectura pública, inserción anónima, sin update ni delete. Funciones RPC: `leaderboard`, `game_stats`, `player_best` y `health`.
- `lib/leaderboard-rules.ts` comparte la validación entre el modal (cliente) y `submitScore` (servidor). Debe coincidir con los CHECK de `public.scores`: nombre `^[A-Z0-9_]{1,10}$` y puntuación entera entre 1 y 10.000.000.
- El ranking muestra la mejor marca por nombre; en caso de empate gana la más antigua.

### Sesión y contacto

- `lib/session.tsx` es una sesión local (`localStorage`, clave `av_user`). Todavía no hay Supabase Auth: `/acceso` solo fija el nombre de jugador.
- El formulario de `/acerca` usa la Server Action `sendContact` (`app/acerca/actions.ts`) con Resend. La validación está en `lib/contact.ts`.

### Variables de entorno

Listadas en `.env.example`: `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `SUPABASE_DB_PASSWORD`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Las `NEXT_PUBLIC_*` se incrustan en el bundle del navegador.

### Estilos

- Tailwind CSS v4 se procesa vía Turbopack con la regla `@tailwindcss/turbopack` para `*.css` (en `next.config.ts`), no con PostCSS.
- Los tokens están en `app/globals.css`: variables en `:root`, expuestas a Tailwind con `@theme inline`. El tema es oscuro y fijo; no hay modo claro.
- Las fuentes se cargan con `next/font` en `app/layout.tsx` (`--font-pixel-src`, `--font-mono-src`, `--font-courier-src`).
- Las portadas de los juegos son clases `cover-*` del mismo CSS.

### Otros

- `references/` es material de consulta (plantillas de diseño, juegos de origen en JS, assets). No se importa desde `app/`, `components/` ni `lib/`; los juegos se portan a TypeScript.
- Alias de imports: `@/*` → raíz del repo.
- TypeScript en modo `strict`.
