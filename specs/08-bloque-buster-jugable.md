# SPEC 08 — BLOQUE BUSTER jugable en la plataforma

> **Estado:** Aprobado
> **Depende de:** SPEC 05 (`05-asteroids-jugable.md`: `GameEngine`, `GAME_ENGINES`, `GameCanvas`), SPEC 06 (`06-leaderboard-supabase.md`: `public.games`, `submitScore`, Salón y ficha), SPEC 07 (`07-caida-jugable.md`: `GameDefinition` con `controls` y `hasLives`)
> **Fecha:** 2026-12-08
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/04-arkanoid/` como el juego `bloque-buster`, jugable dentro del reproductor y con sus puntuaciones en el leaderboard.

---

## Por qué existe este spec

`bloque-buster` es hoy un juego simulado: `GamePlayer` sube la puntuación con un `setInterval` y dibuja una arena decorativa. `references/started-games/04-arkanoid/` es un rompe-bloques completo, pensado como página suelta. Tiene un `game.js` con globals, `keydown`/`keyup` en `document`, `mousemove` y `click` en el canvas, y dos `Audio` creados al cargar el script. También tiene un `levels.js` con 5 niveles y un `assets/spritesheet.js` que carga la imagen al cargar la página. Dibuja en el canvas su propio HUD (Score, Nivel y vidas), un overlay de pausa con selector de nivel y los overlays GAME OVER y "¡Completaste el juego!".

Este spec lo convierte en el tercer juego real del Vault sobre la entrada `bloque-buster`, cuya descripción ya es la de un rompe-bloques. Es el primer juego real con sprites, sonido y ratón. La plataforma ya es genérica desde SPEC 07, así que no se tocan `GamePlayer` ni `GameCanvas`.

---

## Alcance

**Dentro:**

- Port 1:1 de `game.js`, `levels.js` y `assets/spritesheet.js` a TypeScript. Incluye la paleta de 81×14 en `y = 560` a 400 px/s y la pelota de 16×16 con velocidad base `(200, −300)`. También los bloques de 64×24 desde `y = 80`, los 5 niveles con su multiplicador de velocidad, 10 puntos por bloque, 3 vidas, la explosión de 4 frames en 150 ms y los sprites del spritesheet.
- Canvas interno de 800×600 escalado al 100 % de `.crt-screen` (el original ya es 4:3).
- Motor `createBloqueBusterEngine` registrado en `GAME_ENGINES` con su línea de controles y `hasLives: true`.
- La entrada `bloque-buster` existente deja de ser simulada. Mantiene la tercera posición de `GAMES` y cambian su `long` y su `best`.
- HUD de la plataforma (Puntuación, Vidas y Nivel) alimentado por el motor. Se elimina el HUD dibujado en canvas (Score, Nivel y las pelotitas de vidas). En el canvas no queda ningún indicador.
- Los overlays PAUSA (con su selector de nivel), GAME OVER y "¡Completaste el juego!" se sustituyen por el modal "FIN DEL JUEGO". El modal se abre solo al perder la última vida y al limpiar el nivel 5.
- Botones del HUD conectados al motor: PAUSA/REANUDAR, FIN y SALIR. "JUGAR DE NUEVO" reinicia en el motor.
- Puntuaciones guardadas en Supabase con el `submitScore` existente y visibles en `/salon` y `/juegos/bloque-buster`.
- Captura de teclado limpia: ← y → no hacen scroll mientras se juega. Las teclas no se capturan al escribir en el modal.
- Ratón: mover el cursor sobre el canvas mueve la paleta, con coordenadas escaladas.
- Spritesheet y los dos sonidos (rebote y ruptura) en `public/games/bloque-buster/`, cargados en `start()`.

**Fuera de alcance (para otros specs):**

- Cambios de mecánica o estética respecto al original (saque con tecla, ángulo según el punto de impacto en la paleta, detección del lado del choque con el bloque, power-ups).
- Teclas `P` y `Escape` del original: la pausa es del botón del HUD.
- Selector de nivel 1–5 del overlay de pausa y el `click` que lo maneja.
- Texto o velo en el canvas al terminar la partida.
- Controles táctiles o de mando.
- Control de volumen o botón de silencio.
- Portada nueva: se mantiene `cover-bricks`.
- Tests automatizados.

---

## Modelo de datos

### Entrada de catálogo (`lib/data.ts`, tercera posición de `GAMES`)

```ts
{
  id: "bloque-buster",
  title: "BLOQUE BUSTER",
  short: "Rebota la pelota y destruye muros de neón.",
  long: "Pilota una nave-paleta y rebota un núcleo de plasma para pulverizar muros de bloques cromáticos. Cinco niveles reorganizan la grilla en patrones distintos y cada uno acelera la pelota un 10 %. Tienes tres vidas para limpiarlos todos.",
  cat: "ARCADE",
  cover: "cover-bricks",
  color: "cyan",
  best: 1840,
  plays: "12.4K",
}
```

Solo cambian `long` y `best`. `best` es un dato de ejemplo de la tarjeta y baja a 1.840 porque el máximo real del juego es 2.080. No hay migración: la fila `bloque-buster` ya existe en `public.games` (`20261203185831_leaderboard.sql`) y no tiene puntuaciones en `public.scores`.

### Niveles (`lib/games/bloque-buster/levels.ts`)

- `export const LEVELS: Level[]`, con `Level = { speed: number; blocks: { col: number; row: number; color: BlockColor }[] }`.
- `BlockColor = "gray" | "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green"`.
- Se generan igual que en `levels.js`, sin cambios:

| Nivel | Patrón                 | Bloques | `speed` |
| ----- | ---------------------- | ------- | ------- |
| 1     | Parrilla completa 10×6 | 60      | 1.00    |
| 2     | Pirámide centrada      | 40      | 1.10    |
| 3     | Tablero de ajedrez     | 30      | 1.21    |
| 4     | Filas con huecos       | 39      | 1.33    |
| 5     | Marco + cruz central   | 39      | 1.46    |

Total: 208 bloques → puntuación máxima 2.080.

### Sprites (`lib/games/bloque-buster/sprites.ts`)

- Constantes copiadas sin cambios de `spritesheet.js`: `SPRITES` (`paddle` 162×14, `ball` 16×16 y los 7 bloques de 32×16), `EXPLOSION_FRAMES` (4 frames por color; `gray` usa los de `red`, como en el original) y `EXPLOSION_DURATION = 150`.
- `drawSprite(ctx, image, name, x, y, w, h)` y `drawFrame(ctx, image, frame, x, y, w, h)` reciben la imagen por parámetro. No hay estado de carga a nivel de módulo.
- No se copia la imagen a un canvas intermedio con `document.createElement`. Se dibuja directamente desde el `HTMLImageElement`.

### Motor (`lib/games/bloque-buster/engine.ts`)

- `export const createBloqueBusterEngine: CreateGameEngine`.
- Tipos a nivel de módulo: `Paddle { x, y, w, h }`, `Ball { x, y, w, h, vx, vy }`, `Block { x, y, w, h, color, alive }` y `Explosion { x, y, w, h, color, elapsed }`. La colisión AABB es una función pura `collideAABB(ball, block)`.
- El estado vive dentro del cierre, nunca a nivel de módulo: `paddle`, `ball`, `blocks`, `explosions`, `score`, `lives`, `currentLevel`, `state`, `keys`, la imagen, los audios, `lastTime`, id del rAF, `started`, `paused`, `destroyed`, `gameOverEmitted` y `lastStats`.
- El módulo no toca `window`, `document`, `Image` ni `Audio` al importarse.
- `state: "loading" | "playing" | "gameover" | "win"`. En `loading` no se actualiza nada y el canvas dibuja fondo negro con "CARGANDO". Al cargar el spritesheet pasa a `playing` con la paleta centrada y el nivel 1. En `gameover` y `win` no se actualiza nada y el canvas queda con el último frame dibujado, sin overlay.
- Constantes copiadas sin cambios: `PADDLE_SPEED = 400`, `BLOCK_COLS = 10`, `BLOCK_ROWS = 6`, `BLOCK_W = 64`, `BLOCK_H = 24`, `BLOCKS_ORIGIN_X = 80`, `BLOCKS_ORIGIN_Y = 80`, `BASE_BALL_VX = 200`, `BASE_BALL_VY = −300`, paleta `{ y: 560, w: 81, h: 14 }`, pelota `{ w: 16, h: 16 }`, margen de rebote en la paleta `+8` px y 3 vidas.
- Física copiada sin cambios: rebote en las paredes izquierda, derecha y superior; en la paleta, solo si `vy > 0`, invierte `vy` sin cambiar `vx`. Con un bloque, invierte `vy` y rompe como máximo un bloque por frame. Al limpiar un nivel se carga el siguiente con la pelota sobre la paleta (la paleta no se recoloca). Al caer la pelota (`y > 600`) se pierde una vida y la pelota vuelve sobre la paleta con la velocidad del nivel. No hay saque: la pelota sale sola.
- Tope de `dt`: 50 ms (el original no tiene). La explosión avanza con `elapsed += dt × 1000`.
- Assets, cargados en `start()`: `/games/bloque-buster/spritesheet-breakout.png`, `/games/bloque-buster/sounds/ball-bounce.mp3` y `/games/bloque-buster/sounds/break-sound.mp3`.
- Sonido: como en el original, cada rebote (pared o paleta) y cada ruptura reproduce un clon del audio (`cloneNode`). Los clones que suenan se guardan en un `Set` y salen de él al terminar. Si `play()` es rechazado (política de autoplay), se ignora sin error. `pause` y `destroy` paran y vacían todos los clones. Tras `destroy` no se crea ninguno más.

### Registro

```ts
"bloque-buster": {
  create: createBloqueBusterEngine,
  controls: [{ keys: ["←", "→", "RATÓN"], label: "MOVER" }],
  hasLives: true,
},
```

Un solo grupo, porque `GamePlayer` usa `label` como `key` de React y no puede repetirse. `RATÓN` se pinta como tecla ancha (`wide`).

### Teclado y ratón

| Entrada                    | Acción                                                       | `preventDefault`                     |
| -------------------------- | ------------------------------------------------------------ | ------------------------------------ |
| `ArrowLeft` / `ArrowRight` | Mover la paleta a 400 px/s mientras se mantiene, sin salirse | Sí, mientras el motor está en marcha |
| `mousemove` en el canvas   | Centrar la paleta en el cursor, limitada a `[0, 800 − 81]`   | No                                   |

- Las teclas se guardan en `keys` (`keydown` → `true`, `keyup` → `false`) y se leen en `update`, como en el original.
- `P` y `Escape` dejan de pausar y no hacen nada.
- El `mousemove` se escucha en el canvas (no en `document`). La X se escala con `canvas.width / rect.width` de `getBoundingClientRect()`, porque el canvas se muestra a otro tamaño que 800×600.
- Se quita el `click` del canvas (servía para el selector de nivel).
- Los eventos de teclado se ignoran (sin `preventDefault`) si el motor no ha arrancado, está en pausa, destruido, en `loading`, `gameover` o `win`, o si `event.target` es `input`, `textarea`, `select` o `contenteditable`. El `mousemove` se ignora en los mismos estados.

### Mapeo a `GameStats`

| Valor   | Origen en el juego | Cuándo cambia                          |
| ------- | ------------------ | -------------------------------------- |
| `score` | `score`            | +10 al romper cada bloque              |
| `lives` | `lives` (3 → 0)    | −1 al caer la pelota por abajo         |
| `level` | `currentLevel` 1–5 | Al limpiar todos los bloques del nivel |

`onGameOver(score)` se emite una vez cuando la pelota cae con la última vida (`gameover`) y cuando se limpia el nivel 5 (`win`). El modal es el mismo en los dos casos.

---

## Mapa de rutas y archivos

| Ruta                          | Archivo                          | Cambio                                                 |
| ----------------------------- | -------------------------------- | ------------------------------------------------------ |
| `/juegos/bloque-buster/jugar` | `app/juegos/[id]/jugar/page.tsx` | Sin cambios: `generateStaticParams` ya recorre `GAMES` |
| `/juegos/bloque-buster`       | `app/juegos/[id]/page.tsx`       | Sin cambios                                            |
| `/salon`                      | `app/salon/page.tsx`             | Sin cambios: la pestaña BLOQUE BUSTER sigue la tercera |
| `/`                           | `app/page.tsx`                   | Sin cambios: la tarjeta muestra el `best` nuevo        |

Archivos nuevos:

- `lib/games/bloque-buster/engine.ts` — port de `game.js`.
- `lib/games/bloque-buster/levels.ts` — port de `levels.js`.
- `lib/games/bloque-buster/sprites.ts` — port de `assets/spritesheet.js`.
- `public/games/bloque-buster/spritesheet-breakout.png`.
- `public/games/bloque-buster/sounds/ball-bounce.mp3`.
- `public/games/bloque-buster/sounds/break-sound.mp3`.

Archivos modificados:

- `lib/data.ts` — `long` y `best` de `bloque-buster`; mismo `id` y misma posición.
- `lib/games/registry.ts` — registro de `bloque-buster`.

Sin cambios: `lib/games/types.ts`, `components/game-player.tsx`, `components/game-canvas.tsx`, `app/globals.css`, `app/juegos/[id]/jugar/actions.ts`, `lib/leaderboard.ts`, `lib/leaderboard-rules.ts`, `supabase/migrations/` y `references/`.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` lo que haga falta para los archivos que se tocan (incluido cómo se sirve `public/`) y respetar los avisos de deprecación. Tomar como plantilla el bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts`.

1. **Catálogo.** Cambiar `long` y `best` de `bloque-buster` en `GAMES`. Verificar: la tercera tarjeta de la Home muestra 1.840; `/juegos/bloque-buster` muestra el texto nuevo; `/juegos/bloque-buster/jugar` sigue funcionando con la simulación.
2. **Assets.** Copiar el spritesheet y los dos mp3 de `references/started-games/04-arkanoid/assets/` a `public/games/bloque-buster/`. Verificar: `/games/bloque-buster/spritesheet-breakout.png`, `/games/bloque-buster/sounds/ball-bounce.mp3` y `/games/bloque-buster/sounds/break-sound.mp3` responden 200 en `npm run dev`.
3. **Niveles y sprites.** Crear `lib/games/bloque-buster/levels.ts` y `lib/games/bloque-buster/sprites.ts` según el modelo de datos. Verificar: `npx tsc --noEmit` pasa sin `any`; los 5 niveles tienen 60, 40, 30, 39 y 39 bloques.
4. **Port del motor.** Crear `lib/games/bloque-buster/engine.ts` según el modelo de datos. Incluye el estado en el cierre, la carga de assets en `start()`, los listeners en `start` y retirados en `destroy`, y `pause`/`resume`/`restart`. Emite `onStats` al cambiar y `onGameOver` en `gameover` y `win`. Se quitan el HUD del canvas, los tres overlays, `P`/`Escape` y el `click`. Verificar: `npx tsc --noEmit` pasa sin `any`.
5. **Registro y controles.** Registrar `bloque-buster` en `GAME_ENGINES` con sus `controls` y `hasLives: true`. Verificar: en `/juegos/bloque-buster/jugar` se juega con ← → y con el ratón; el canvas llena el CRT sin deformarse; la línea de controles es "← → RATÓN MOVER"; suenan el rebote y la ruptura.
6. **HUD, pausa y fin.** Comprobar que Puntuación, Vidas y Nivel cambian con el juego. PAUSA congela la pelota y corta el sonido. FIN pausa y abre el modal. Perder las 3 vidas abre el modal solo. Limpiar el nivel 5 abre el modal solo (para probarlo, cambiar `LEVELS` en local y deshacerlo después). "JUGAR DE NUEVO" empieza en el nivel 1 con 3 vidas.
7. **Guardado y ranking.** Jugar y guardar con iniciales. Verificar la fila en `public.scores` con `game_id = 'bloque-buster'`, en `/salon` (pestaña BLOQUE BUSTER) y en `/juegos/bloque-buster`, sin reiniciar el servidor.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] `GAMES[2].id === "bloque-buster"`: BLOQUE BUSTER sigue siendo la tercera tarjeta de la Home y la tercera pestaña del Salón, con `best` 1.840.
- [ ] `/juegos/bloque-buster` muestra la ficha con portada `cover-bricks`, categoría ARCADE, botón JUGAR cyan y el `long` nuevo.
- [ ] En `/juegos/bloque-buster/jugar` el canvas ocupa el CRT completo con proporción 4:3 y se juega con ← → y con el ratón.
- [ ] Mientras carga el spritesheet, el canvas muestra "CARGANDO" y la pelota no se mueve.
- [ ] Bloques, paleta, pelota y explosiones se dibujan con los sprites del spritesheet, igual que en el original.
- [ ] El nivel 1 es una parrilla de 10×6 bloques; los niveles 2–5 son la pirámide, el ajedrez, las filas con huecos y el marco con cruz, con 40, 30, 39 y 39 bloques.
- [ ] Cada bloque roto suma exactamente 10 puntos y muestra una explosión de 4 frames de unos 150 ms.
- [ ] La pelota sale en el nivel 1 a `(200, −300)` px/s y cada nivel multiplica esa velocidad por 1.10, 1.21, 1.33 y 1.46.
- [ ] La paleta se mueve a 400 px/s con las flechas y nunca sale del canvas, ni con teclado ni con ratón.
- [ ] Con el CRT a cualquier tamaño, la paleta queda centrada bajo el cursor del ratón.
- [ ] Al caer la pelota por abajo se pierde una vida y la pelota vuelve a salir sola desde la paleta.
- [ ] Al limpiar un nivel se carga el siguiente sin perder puntuación ni vidas.
- [ ] El canvas no dibuja Score, Nivel, las pelotitas de vidas, PAUSA, el selector de nivel, GAME OVER ni "¡Completaste el juego!".
- [ ] El HUD de la plataforma refleja en todo momento la puntuación, las vidas (`♥` por vida) y el nivel reales.
- [ ] Bajo el CRT aparece "← → RATÓN MOVER".
- [ ] PAUSA congela el juego, corta el sonido y muestra "EN PAUSA". Mover el ratón en pausa no mueve la paleta. REANUDAR continúa sin saltos de la pelota.
- [ ] `P` y `Escape` no pausan ni hacen nada.
- [ ] FIN abre el modal con la puntuación actual y el juego queda detenido detrás.
- [ ] Perder la tercera vida abre el modal "FIN DEL JUEGO" con la puntuación final, sin pulsar nada.
- [ ] Limpiar el nivel 5 abre el mismo modal con la puntuación final, sin pulsar nada.
- [ ] "JUGAR DE NUEVO" empieza una partida nueva: puntuación 0, 3 vidas, nivel 1 y parrilla completa.
- [ ] "GUARDAR PUNTUACIÓN" inserta `{ game_id: "bloque-buster", name, score }` en `public.scores`. La puntuación aparece en `/salon` y en `/juegos/bloque-buster` en la siguiente navegación, también en `npm run start`.
- [ ] Guardar una puntuación de `bloque-buster` no invalida el ranking de otros juegos (solo `leaderboard-bloque-buster`).
- [ ] Mientras se juega, ← y → no hacen scroll de la página.
- [ ] Escribir en el campo de iniciales del modal (incluido Espacio) no mueve la paleta.
- [ ] Al pulsar SALIR o navegar a otra ruta no quedan listeners de teclado ni de ratón ni bucles de `requestAnimationFrame` activos, y no sigue sonando nada.
- [ ] En `npm run dev` (Strict Mode, doble montaje) solo corre un bucle: la pelota no va al doble de velocidad y cada rebote suena una sola vez.
- [ ] La consola no muestra errores 404 de assets ni errores por `play()` rechazado.
- [ ] Asteroids, CAÍDA y los juegos simulados siguen sin cambios visibles.
- [ ] `lib/games/bloque-buster/*.ts` no accede a `window`, `document`, `Image` ni `Audio` a nivel de módulo y no contiene `any`.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo en `app/`, `components/` ni `lib/`.

---

## Decisiones

- **Sí:** reemplazar la entrada simulada `bloque-buster`. Decisión del usuario: su texto, categoría y portada ya describen un rompe-bloques. Se mantienen el `id` y la fila de `public.games`, y no hace falta migración.
- **No:** entrada nueva con migración. Habría dos rompe-bloques en el catálogo y uno sería falso.
- **Sí:** no se hereda ninguna puntuación. Comprobado el 2026-12-08: `public.scores` tiene 0 filas con `game_id = 'bloque-buster'`.
- **Sí:** mantener la tercera posición de `GAMES`. Los tres juegos reales quedan juntos al principio y Asteroids sigue siendo la pestaña por defecto del Salón.
- **Sí:** nuevo `long` con los 5 niveles, el +10 % de velocidad y las 3 vidas; `best` de ejemplo a 1.840. El `best` anterior (28.450) era imposible con un máximo de 2.080.
- **No:** usar el nombre del juego comercial en el que se inspira la referencia. El título del Vault es BLOQUE BUSTER.
- **Sí:** port 1:1 de mecánica y estética, incluidas sus simplificaciones (sin saque, rebote vertical en bloques, paleta sin ángulo). Los cambios van en otro spec.
- **Sí:** tope de `dt` de 50 ms, que el original no tiene. Es la regla de la plataforma y evita que la pelota atraviese bloques tras un frame largo.
- **Sí:** ratón además del teclado. Es el control principal del original y no necesita cambios en la plataforma: el listener va en el canvas, con la X escalada.
- **Sí:** un solo grupo de controles `← → RATÓN · MOVER`. `GamePlayer` usa `label` como `key` y no admite dos grupos "MOVER".
- **Sí:** sonidos de rebote y ruptura con clones como en el original. Se cargan en `start()`, se callan en pausa y se paran en `destroy`. Un `play()` rechazado por autoplay se ignora.
- **No:** control de volumen ni silencio. El original no lo tiene.
- **Sí:** HUD y modal de la plataforma. Se quitan el HUD del canvas y los tres overlays. Evita información duplicada y reutiliza el guardado de SPEC 06.
- **Sí:** victoria y derrota terminan la partida con el mismo `onGameOver`. El canvas queda con el último frame, sin velo ni texto.
- **Sí:** pausa solo con el botón del HUD. Se quitan `P`, `Escape`, el selector de nivel y el `click` del canvas.
- **Sí:** estado `loading` mientras carga el spritesheet. El original no arrancaba el bucle hasta cargarlo; aquí el bucle corre y solo dibuja "CARGANDO".
- **Sí:** `onStats` solo cuando cambian los valores. Evita un render de React por frame.
- **Sí:** sin tope de puntuación en el motor. El máximo es 2.080, muy lejos de 10.000.000.
- **Sí:** `submitScore`, el leaderboard de SPEC 06, `GamePlayer` y `GameCanvas` sin cambios.
- **No:** portada nueva. `cover-bricks` ya representa el juego.

---

## Riesgos

| Riesgo                                                                      | Mitigación                                                                                                         |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Strict Mode monta el efecto dos veces y deja dos bucles, listeners o audios | `destroy` idempotente que cancela el rAF, quita listeners y para los clones; criterio específico en `npm run dev`. |
| Flechas hacen scroll o pulsan el botón enfocado                             | `preventDefault` en ← y → mientras el motor corre.                                                                 |
| Teclas "pegadas" al pausar o abrir el modal                                 | `pause` pone `keys` a `false`.                                                                                     |
| Salto de `dt` al reanudar o tras un frame largo                             | `resume` pone `lastTime = null`; tope de 50 ms.                                                                    |
| Escribir iniciales en el modal mueve la paleta                              | Ignorar eventos con `target` editable y motor pausado, en `gameover` o en `win`.                                   |
| El ratón apunta mal porque el canvas se ve escalado                         | X escalada con `canvas.width / rect.width`; las capas del CRT tienen `pointer-events: none`.                       |
| El navegador bloquea el primer sonido por autoplay                          | El usuario llega tras pulsar JUGAR; si aun así `play()` falla, se ignora y el juego sigue sin ese sonido.          |
| Sonido que sigue tras SALIR o en pausa                                      | `Set` de clones activos que `pause` y `destroy` paran y vacían.                                                    |
| El spritesheet no carga (404 o red)                                         | El juego se queda en "CARGANDO" sin errores de dibujo; criterio de 200 en el paso 2.                               |
| La victoria es difícil de verificar a mano                                  | Probarla con `LEVELS` recortado en local y deshacer el cambio antes de cerrar el paso.                             |
| `onStats` por frame provoca re-renders                                      | Emitir solo al cambiar `score`, `lives` o `level`.                                                                 |

---

## Qué **no** entra en este spec

- Cambios de mecánica o estética: saque con tecla, ángulo de rebote en la paleta, lado del choque con el bloque y power-ups.
- Teclas `P` y `Escape`, selector de nivel y `click` del canvas del original.
- Texto o velo en el canvas al terminar.
- Controles táctiles o de mando.
- Control de volumen o silencio.
- Portada nueva.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
