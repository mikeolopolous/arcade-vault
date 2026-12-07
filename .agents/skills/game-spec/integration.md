# Puntos de integración de un juego en el Vault

Referencia para `/game-spec`. Describe qué hay que tocar para que un juego sea jugable de verdad y compita en el leaderboard. Las rutas son reales; compruébalas con Grep antes de citarlas en el spec, por si han cambiado.

---

## 1. Catálogo — `lib/data.ts`

- El juego es una entrada de `GAMES` (tipo `Game`: `id`, `title`, `short`, `long`, `cat`, `cover`, `color`, `best`, `plays`).
- `best` y `plays` son datos de ejemplo de las tarjetas; la ficha y el Salón usan los reales de Supabase (SPEC 06).
- Todo lo demás se adapta solo a la entrada:
  - `generateStaticParams` de `app/juegos/[id]/page.tsx` y `app/juegos/[id]/jugar/page.tsx`.
  - Las pestañas de `/salon` (recorre `GAMES`).
  - `isKnownGameId` de `lib/leaderboard-rules.ts` (la usa `submitScore`).
- La posición importa: el primero de `GAMES` es la primera tarjeta de la Home (`GAMES.slice(0, 6)`) y la pestaña por defecto del Salón.

## 2. Supabase — `public.games`

- `public.scores.game_id` es FK a `public.games.id`. **Un `id` nuevo sin fila en `public.games` hace fallar el guardado** (`submitScore` devuelve `unavailable`).
- Entrada nueva → migración nueva, solo datos:

  ```bash
  npm run db:new -- add-<id>
  # supabase/migrations/<timestamp>_add-<id>.sql
  #   insert into public.games (id, title) values ('<id>', '<TITLE>');
  npm run db:push
  ```

- No cambia el esquema, así que `npm run db:types` no produce diferencias. Inclúyelo como verificación, no como paso.
- Reemplazo de una entrada simulada → sin migración. Las filas de `scores` con ese `id` siguen ahí.
- Nada más del leaderboard cambia: `submitScore` (`app/juegos/[id]/jugar/actions.ts`), `getLeaderboard`/`getGameStats` (`lib/leaderboard.ts`, `cacheTag("leaderboard-<id>")`), `player_best` y el modal de guardado ya son genéricos.

## 3. Contrato del motor — `lib/games/types.ts`

```ts
type GameStats = { score: number; lives: number; level: number };
type GameEngineEvents = {
  onStats: (stats: GameStats) => void; // solo cuando cambia algún valor, nunca por frame
  onGameOver: (finalScore: number) => void; // una vez por partida
};
type GameEngine = { start; pause; resume; restart; destroy };
type CreateGameEngine = (canvas: HTMLCanvasElement, events: GameEngineEvents) => GameEngine;
```

Garantías que el spec debe exigir al motor:

| Método    | Garantía                                                                                     |
| --------- | -------------------------------------------------------------------------------------------- |
| `start`   | Añade los listeners y arranca el rAF; emite `onStats` inicial. Solo la primera vez.          |
| `pause`   | Cancela el rAF y vacía `keys` / `justPressed`. No pasa nada si ya está en pausa.             |
| `resume`  | `lastTime = null` para que no haya salto de `dt`; vuelve a programar el rAF.                 |
| `restart` | Equivale al `initGame()` del original; emite `onStats` inicial; si estaba en pausa, reanuda. |
| `destroy` | Cancela el rAF y quita todos los listeners. Idempotente (Strict Mode monta dos veces).       |

## 4. Plantilla del motor — `lib/games/asteroids/engine.ts`

El bloque `// ── Motor ──` es la plantilla que se copia:

- El módulo no toca `window` ni `document` al importarse. Las clases viven a nivel de módulo y reciben `ctx` en `draw(ctx)` y las teclas por parámetro.
- El estado del juego y el de ciclo de vida (`started`, `paused`, `destroyed`, `rafId`, `lastTime`, `gameOverEmitted`, `lastStats`) viven en el cierre de `create<Nombre>Engine`.
- `loop(ts)`: `dt` con tope de 50 ms → `update(dt)` → `draw()` → `emitStats()` → `emitGameOver()` → siguiente rAF.
- `emitStats` compara una clave `score|lives|level` y solo emite si cambia.
- Teclado: `CONTROL_KEYS` con `preventDefault`; `ignoresInput(e)` descarta el evento si el motor no ha arrancado, está en pausa, destruido o en `gameover`, o si `e.target` es editable (`isEditable`: `input`, `textarea`, `select`, `contenteditable`).
- Juegos de rejilla con caída por temporizador (tipo bloques): el temporizador se acumula con `dt` dentro de `update`, nunca con `setInterval`, para que la pausa lo congele.
- Repetición de tecla (mover pieza manteniendo pulsado): se hace dentro del motor con `dt`, no confiando en el autorepeat de `keydown`.
- Victoria final: es otro estado que también emite `onGameOver(score)`.

## 5. Reproductor — `components/game-canvas.tsx` y `components/game-player.tsx`

- `GameCanvas` crea el motor en un efecto con `createEngine`, llama a `start`, lo destruye en la limpieza y expone `pause` / `resume` / `restart` por `ref`. Canvas de 800×600 escalado con CSS al 100 % de `.crt-screen` (4:3). No se toca.
- `GamePlayer` elige motor (`GAME_ENGINES[game.id]`) o simulación; conecta `onStats` al HUD, PAUSA/REANUDAR a `pause`/`resume`, FIN a `pause` + modal, `onGameOver` al modal y "JUGAR DE NUEVO" a `restart`.
- Si la plataforma ya es genérica (paso 0 hecho), un juego nuevo **no toca** ninguno de los dos archivos.

## 6. Paso 0 — Preparar la plataforma (solo si sigue pendiente)

Hoy hay cosas fijas de Asteroids en `components/game-player.tsx`: la línea de controles (`← → ROTAR · ↑ PROPULSAR · ESPACIO DISPARAR`) y la stat Vidas siempre visible. El registro solo guarda la función del motor.

Cambio que debe describir el spec:

```ts
// lib/games/types.ts
export type GameControl = { keys: string[]; label: string }; // keys: texto de cada <kbd>, p. ej. ["←", "→"]
export type GameDefinition = {
  create: CreateGameEngine;
  controls: GameControl[]; // línea bajo el CRT
  hasLives: boolean; // false → el HUD oculta la stat Vidas
};

// lib/games/registry.ts
export const GAME_ENGINES: Partial<Record<string, GameDefinition>> = {
  asteroids: {
    create: createAsteroidsEngine,
    controls: [
      { keys: ["←", "→"], label: "ROTAR" },
      { keys: ["↑"], label: "PROPULSAR" },
      { keys: ["ESPACIO"], label: "DISPARAR" },
    ],
    hasLives: true,
  },
};
```

- `GamePlayer` usa `definition.create` para `GameCanvas`, pinta la línea de controles con un `.map` sobre `controls` (clase `arrow` para una sola flecha y `wide` para teclas con texto, como hoy) y no pinta `.hud-stat.lives` si `hasLives` es `false`.
- `GameStats` no cambia: un juego sin vidas emite `lives: 0` y el HUD no lo muestra.
- Verificación: `/juegos/asteroids/jugar` se ve y se juega exactamente igual que antes; `/juegos/rocas/jugar` sigue simulado; `npx tsc --noEmit` y `npm run lint` pasan.
- Va en un paso propio, antes del motor nuevo, para que el sistema quede funcional tras cada paso.

## 7. Assets y sonido

- Se copian de `references/started-games/<carpeta>/assets/` a `public/games/<id>/` (se sirven en `/games/<id>/…`).
- Se cargan dentro de `start()` (`new Image()`, `new Audio()` o `fetch`), nunca al importar el módulo. Hasta que carguen, el motor dibuja un fondo o un "CARGANDO" en el canvas.
- `destroy` para y suelta los audios.
- Los `.js` auxiliares (`levels.js`, `spritesheet.js`) se portan a `.ts` dentro de `lib/games/<id>/`. No se crean `.js` nuevos en `app/`, `components/` ni `lib/`.

## 8. Portada

- Clases `cover-*` en `app/globals.css` (`cover-bricks`, `cover-tetro`, `cover-snake`, `cover-glot`, `cover-invaders`, `cover-rocas`, `cover-rana`, `cover-duelo`). Lo normal es reutilizar una.
- Una portada nueva es un paso propio y se diseña con `/frontend-design`.
