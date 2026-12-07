# SPEC 07 — CAÍDA jugable en la plataforma

> **Estado:** Implementado
> **Depende de:** SPEC 01 (`01-mvp-pantallas-visuales.md`: `GamePlayer`, HUD y modal de fin), SPEC 02 (`02-home-landing.md`: la Home muestra `GAMES.slice(0, 6)`), SPEC 05 (`05-asteroids-jugable.md`: `GameEngine`, `GAME_ENGINES`, `GameCanvas`), SPEC 06 (`06-leaderboard-supabase.md`: `public.games`, `submitScore`, Salón y ficha)
> **Fecha:** 2026-12-07
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/03-tetris/` como el juego `caida`, jugable dentro del reproductor y con sus puntuaciones en el leaderboard.

---

## Por qué existe este spec

`caida` es hoy un juego simulado: `GamePlayer` sube la puntuación con un `setInterval` y dibuja una arena decorativa. `references/started-games/03-tetris/` es un juego de bloques que caen, completo y pensado como página suelta. Tiene un `game.js` con globals, un `keydown` en `document`, un tablero `<canvas>` de 300×600, un segundo canvas para la siguiente pieza, un panel HTML (SCORE, LINES, LEVEL, NEXT), un overlay compartido de PAUSA / GAME OVER y un selector de tema claro/oscuro con `localStorage`. Este spec lo convierte en el segundo juego real del Vault sobre la entrada `caida`, cuya descripción ya coincide con el juego.

Es el primer juego sin vidas. Por eso empieza preparando la plataforma: cada juego registrado declara sus controles y si tiene vidas, y `GamePlayer` deja de tener textos fijos de Asteroids. Los próximos juegos se enchufan sin tocar el reproductor.

---

## Alcance

**Dentro:**

- Preparar la plataforma: `GameDefinition` en el registro con `controls` y `hasLives`; `GamePlayer` sin textos fijos de Asteroids.
- Port 1:1 de `game.js` a TypeScript. Incluye el tablero de 10×20 con celdas de 30 px, las 8 piezas (I, O, T, S, Z, J, L y la tuerca `N`), sus colores, la rotación horaria con wall kicks `[0, -1, 1, -2, 2]`, la pieza fantasma y la limpieza de líneas. También la puntuación `LINE_SCORES × nivel`, la bajada suave (+1 por fila) y la caída instantánea (+2 por celda), un nivel cada 10 líneas y la caída `max(100, 1000 − (nivel − 1) × 90)` ms. Se mantiene el aspecto del tema oscuro.
- Canvas interno de 800×600 escalado al 100 % de `.crt-screen`. El tablero de 300×600 va centrado y el resto es fondo. Junto al tablero se dibujan, en canvas, la siguiente pieza (SIGUIENTE) y el contador de líneas (LÍNEAS).
- Motor `createCaidaEngine` registrado en `GAME_ENGINES` con su línea de controles y `hasLives: false`.
- La entrada `caida` existente deja de ser simulada. Pasa a la segunda posición de `GAMES`, tras `asteroids`, y cambia su `long`.
- HUD de la plataforma (Puntuación y Nivel) alimentado por el motor. La stat Vidas no se muestra. Se eliminan del juego SCORE y LEVEL del panel HTML. SIGUIENTE y LÍNEAS se quedan, dibujados en el canvas.
- El overlay PAUSA / GAME OVER se sustituye por el modal "FIN DEL JUEGO", que se abre solo cuando la pieza nueva choca al aparecer.
- Botones del HUD conectados al motor: PAUSA/REANUDAR, FIN y SALIR. "JUGAR DE NUEVO" reinicia en el motor.
- Puntuaciones guardadas en Supabase con el `submitScore` existente y visibles en `/salon` y `/juegos/caida`.
- Captura de teclado limpia: flechas y Espacio no hacen scroll mientras se juega. Las teclas no se capturan al escribir en el modal.

**Fuera de alcance (para otros specs):**

- Cambios de mecánica o estética respecto al original (7 piezas, bolsa de 7, repetición propia con retardo, colores neón, velo de fin de partida).
- Teclas de pausa / reinicio del original (`P` y el botón "Reiniciar"): la pausa es del HUD.
- Selector de tema claro/oscuro del original: se usa solo la paleta oscura.
- Tope de puntuación en el motor.
- Controles táctiles o de mando.
- Ratón y sonido (el original no tiene ninguno de los dos).
- Portada nueva: se mantiene `cover-tetro`.
- Una stat "Líneas" en el HUD de la plataforma.
- Limpiar las puntuaciones que `caida` ya tenga en `public.scores`.
- Tests automatizados.

---

## Modelo de datos

### Entrada de catálogo (`lib/data.ts`, segunda posición de `GAMES`)

```ts
{
  id: "caida",
  title: "CAÍDA",
  short: "Encaja las piezas antes de que el techo te aplaste.",
  long: "Piezas geométricas descienden desde la oscuridad, incluida una tuerca hueca que no perdona. Rótalas, encájalas y limpia líneas para sobrevivir. La velocidad aumenta sin piedad cada 10 líneas.",
  cat: "PUZZLE",
  cover: "cover-tetro",
  color: "magenta",
  best: 184220,
  plays: "31.8K",
}
```

Solo cambian `long` y la posición. No hay migración: la fila `caida` ya existe en `public.games` (`20261203185831_leaderboard.sql`).

### Definición de juego (`lib/games/types.ts`, `lib/games/registry.ts`)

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
  caida: { /* ver Registro */ },
};
```

- `GamePlayer` pasa `definition.create` a `GameCanvas`. Pinta la línea de controles con un `.map` sobre `controls`: clase `arrow` para teclas de un solo carácter y `wide` para teclas con texto, como hoy.
- `GamePlayer` no pinta `.hud-stat.lives` si `hasLives` es `false`. Los juegos simulados siguen mostrando Vidas.
- `GameStats` no cambia: un juego sin vidas emite `lives: 0`.
- El comentario de `onGameOver` en `types.ts` pasa a decir "una vez por partida, al terminar".

### Motor (`lib/games/caida/engine.ts`)

- `export const createCaidaEngine: CreateGameEngine`.
- Las funciones puras viven a nivel de módulo: `createBoard`, `randomPiece`, `rotateCW`, `collide(board, shape, ox, oy)` y `drawBlock(ctx, x, y, colorIndex, size, alpha?)`. Reciben el tablero y el contexto por parámetro.
- El tipo `Piece = { type: number; shape: number[][]; x: number; y: number }` y el tablero `number[][]` (0 = vacío, 1–8 = índice de color).
- El estado vive dentro del cierre, nunca a nivel de módulo: `board`, `current`, `next`, `score`, `lines`, `level`, `dropAccum`, `dropInterval`, `state`, `lastTime`, id del rAF, `started`, `paused`, `destroyed`, `gameOverEmitted` y `lastStats`.
- El módulo no toca `window` ni `document` al importarse. No usa `getComputedStyle`: los colores del tema oscuro se copian como constantes.
- `state: "playing" | "gameover"`. En `gameover` no se actualiza nada y el canvas queda con el último tablero dibujado, sin overlay.
- Constantes copiadas sin cambios: `COLS = 10`, `ROWS = 20`, `BLOCK = 30`, `COLORS` (8 colores, índice 0 `null`), `PIECES` (8 formas, la tuerca `[[8,8,8],[8,0,8],[8,8,8]]`), `LINE_SCORES = [0, 100, 300, 500, 800]`, intervalo inicial 1000 ms, mínimo 100 ms, −90 ms por nivel, kicks `[0, -1, 1, -2, 2]` y la fantasma con `alpha 0.2`.
- Paleta del tema oscuro copiada de `style.css`: fondo `#0f0f17`, tablero `#1a1a25`, borde `#2a2a3a`, rejilla `#22222e` (0,5 px), etiquetas `#555570` y texto `#e0e0e0`.
- Encaje: el tablero se dibuja en `x = 250`, `y = 0` (300×600). La columna derecha empieza en `x = 580`. Lleva "SIGUIENTE" con la vista previa de 120×120 (bloques de 30 px, centrada como `drawNext`) y debajo "LÍNEAS" con el número.
- Tope de `dt`: 50 ms. La caída se acumula con `dt` en `dropAccum` dentro de `update` (sin `setInterval`). Al superar `dropInterval`, `dropAccum` vuelve a 0, como en el original.

### Registro

```ts
caida: {
  create: createCaidaEngine,
  controls: [
    { keys: ["←", "→"], label: "MOVER" },
    { keys: ["↑", "X"], label: "ROTAR" },
    { keys: ["↓"], label: "BAJAR" },
    { keys: ["ESPACIO"], label: "CAER" },
  ],
  hasLives: false,
},
```

### Teclado

| Tecla                      | Acción                                         | `preventDefault`                     |
| -------------------------- | ---------------------------------------------- | ------------------------------------ |
| `ArrowLeft` / `ArrowRight` | Mover una columna si no colisiona              | Sí, mientras el motor está en marcha |
| `ArrowUp` / `KeyX`         | Rotar en sentido horario con wall kicks        | Sí (`ArrowUp`); no hace falta en `X` |
| `ArrowDown`                | Bajada suave: +1 fila y +1 punto, o fija pieza | Sí, mientras el motor está en marcha |
| `Space`                    | Caída instantánea: +2 puntos por celda y fija  | Sí, mientras el motor está en marcha |

- Como en el original, cada `keydown` aplica su acción al momento, incluidas las repeticiones del sistema (`e.repeat`). No hay repetición propia en el motor.
- `KeyP` deja de pausar y no hace nada.
- Los eventos se ignoran (sin `preventDefault`) si el motor no ha arrancado, está en pausa, destruido o en `gameover`, o si `event.target` es `input`, `textarea`, `select` o `contenteditable`.

### Mapeo a `GameStats`

| Valor   | Origen en el juego              | Cuándo cambia                                                    |
| ------- | ------------------------------- | ---------------------------------------------------------------- |
| `score` | `score`                         | Al limpiar líneas, con la bajada suave y con la caída instantánea |
| `lives` | Siempre `0` (`hasLives: false`) | Nunca                                                            |
| `level` | `level = floor(lines / 10) + 1` | Al limpiar líneas                                                |

`lines` no va en `GameStats`: se dibuja en el canvas. `onGameOver(score)` se emite una vez, cuando la pieza que aparece en `spawn` ya colisiona. No hay victoria.

---

## Mapa de rutas y archivos

| Ruta                     | Archivo                          | Cambio                                                 |
| ------------------------ | -------------------------------- | ------------------------------------------------------ |
| `/juegos/caida/jugar`    | `app/juegos/[id]/jugar/page.tsx` | Sin cambios: `generateStaticParams` ya recorre `GAMES` |
| `/juegos/caida`          | `app/juegos/[id]/page.tsx`       | Sin cambios                                            |
| `/salon`                 | `app/salon/page.tsx`             | Sin cambios: la pestaña CAÍDA pasa a ser la segunda    |
| `/`                      | `app/page.tsx`                   | Sin cambios: CAÍDA pasa a ser la segunda tarjeta       |

Archivos nuevos:

- `lib/games/caida/engine.ts` — port del juego.

Archivos modificados:

- `lib/games/types.ts` — `GameControl`, `GameDefinition` y el comentario de `onGameOver`.
- `lib/games/registry.ts` — `GAME_ENGINES` con `GameDefinition`; Asteroids migrado y `caida` registrado.
- `components/game-player.tsx` — usa `definition.create`, pinta los controles desde el registro y oculta Vidas con `hasLives: false`.
- `lib/data.ts` — `caida` en la segunda posición y `long` nuevo.

Sin cambios: `components/game-canvas.tsx`, `lib/games/asteroids/engine.ts`, `app/juegos/[id]/jugar/actions.ts`, `lib/leaderboard.ts`, `lib/leaderboard-rules.ts`, `supabase/migrations/`, `app/globals.css` y `references/`.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` lo que haga falta para los archivos que se tocan y respetar los avisos de deprecación. Tomar como plantilla el bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts`.

1. **Preparar la plataforma.** Añadir `GameControl` y `GameDefinition` en `lib/games/types.ts`. Migrar Asteroids en `GAME_ENGINES`. En `GamePlayer`, pintar los controles desde el registro y ocultar Vidas con `hasLives: false`. Verificar: Asteroids se ve y se juega igual que antes, con la misma línea de controles; `/juegos/caida/jugar` sigue simulado y con Vidas; `npx tsc --noEmit` y `npm run lint` pasan.
2. **Catálogo.** Mover `caida` a la segunda posición de `GAMES` y cambiar su `long`. Verificar: la segunda tarjeta de la Home y la segunda pestaña del Salón son CAÍDA; `/juegos/caida` muestra el texto nuevo; `/juegos/caida/jugar` sigue funcionando con la simulación.
3. **Port del motor.** Crear `lib/games/caida/engine.ts` según el modelo de datos. Incluye las funciones puras tipadas, el estado en el cierre, los listeners en `start` y retirados en `destroy`, `pause`/`resume`/`restart`, `onStats` al cambiar y `onGameOver` al chocar al aparecer. Se quitan el panel HTML, el overlay, el selector de tema y la tecla P; SIGUIENTE y LÍNEAS se dibujan en el canvas. Verificar: `npx tsc --noEmit` pasa sin `any`.
4. **Registro y controles.** Registrar `caida` en `GAME_ENGINES` con sus `controls` y `hasLives: false`. Verificar: en `/juegos/caida/jugar` se juega con teclado; el canvas llena el CRT sin deformarse, con el tablero centrado y SIGUIENTE/LÍNEAS a la derecha; la línea de controles es la de CAÍDA y la stat Vidas no aparece.
5. **HUD, pausa y fin.** Comprobar que Puntuación y Nivel cambian con el juego. PAUSA congela la caída. FIN pausa y abre el modal. Llenar el tablero hasta que la pieza nueva choque abre el modal solo. "JUGAR DE NUEVO" empieza con el tablero vacío.
6. **Guardado y ranking.** Jugar y guardar con iniciales. Verificar la fila en `public.scores` con `game_id = 'caida'`, en `/salon` (pestaña CAÍDA) y en `/juegos/caida`, sin reiniciar el servidor.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] Asteroids se ve y se juega exactamente igual que antes del paso 1, con la línea "← → ROTAR · ↑ PROPULSAR · ESPACIO DISPARAR" y la stat Vidas.
- [ ] `GAMES[1].id === "caida"`: CAÍDA es la segunda tarjeta de la Home y la segunda pestaña del Salón; ASTEROIDS sigue siendo la primera.
- [ ] `/juegos/caida` muestra la ficha con portada `cover-tetro`, categoría PUZZLE, botón JUGAR magenta y el `long` nuevo.
- [ ] En `/juegos/caida/jugar` el canvas ocupa el CRT completo con proporción 4:3. El tablero de 10×20 queda centrado y se juega con ← → ↑ X ↓ y Espacio.
- [ ] Aparecen las 8 piezas del original, incluida la tuerca gris 3×3 hueca.
- [ ] Limpiar 1, 2, 3 o 4 líneas suma 100, 300, 500 u 800 × nivel. Cada fila de bajada suave suma 1 punto y cada celda de caída instantánea suma 2.
- [ ] El nivel sube cada 10 líneas. La caída tarda 1000 ms en nivel 1 y 910 ms en nivel 2, con un mínimo de 100 ms desde el nivel 11.
- [ ] Rotar junto a una pared desplaza la pieza hasta 2 columnas si hace falta. Si ningún kick vale, la rotación no ocurre.
- [ ] La pieza fantasma se dibuja con transparencia en la posición de aterrizaje.
- [ ] El canvas no dibuja SCORE, LEVEL, PAUSA, GAME OVER ni el botón de tema. Sí dibuja SIGUIENTE, con la pieza siguiente, y LÍNEAS, con el total de líneas.
- [ ] El HUD de la plataforma refleja en todo momento la puntuación y el nivel reales. La stat Vidas no aparece.
- [ ] Bajo el CRT aparece "← → MOVER · ↑ X ROTAR · ↓ BAJAR · ESPACIO CAER".
- [ ] PAUSA congela el juego y muestra "EN PAUSA". REANUDAR continúa sin que la pieza baje de golpe varias filas.
- [ ] `P` no pausa ni hace nada.
- [ ] FIN abre el modal con la puntuación actual y el juego queda detenido detrás.
- [ ] Cuando la pieza nueva choca al aparecer, se abre el modal "FIN DEL JUEGO" con la puntuación final, sin pulsar nada, y el último tablero queda visible detrás.
- [ ] "JUGAR DE NUEVO" empieza una partida nueva: tablero vacío, puntuación 0, nivel 1 y 0 líneas.
- [ ] "GUARDAR PUNTUACIÓN" inserta `{ game_id: "caida", name, score }` en `public.scores`. La puntuación aparece en `/salon` y en `/juegos/caida` en la siguiente navegación, también en `npm run start`.
- [ ] Guardar una puntuación de `caida` no invalida el ranking de otros juegos (solo `leaderboard-caida`).
- [ ] Mientras se juega, flechas y Espacio no hacen scroll de la página.
- [ ] Escribir en el campo de iniciales del modal (incluidos Espacio y X) no mueve ni rota piezas.
- [ ] Al pulsar SALIR o navegar a otra ruta no quedan listeners de teclado ni bucles de `requestAnimationFrame` activos.
- [ ] En `npm run dev` (Strict Mode, doble montaje) solo corre un bucle: la pieza no cae al doble de velocidad y una pulsación mueve una sola columna.
- [ ] `/juegos/rocas/jugar` y el resto de juegos simulados siguen sin cambios visibles, con la stat Vidas.
- [ ] `lib/games/caida/engine.ts` no accede a `window` ni `document` a nivel de módulo y no contiene `any`.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo en `app/`, `components/` ni `lib/`.

---

## Decisiones

- **Sí:** reemplazar la entrada simulada `caida`. Decisión del usuario: su texto, categoría y portada ya describen este juego. Se mantienen el `id` y la fila de `public.games`, y no hace falta migración.
- **No:** entrada nueva con migración. Habría dos juegos de bloques en el catálogo y uno sería falso.
- **Sí:** las puntuaciones que `caida` ya tenga en `public.scores` pasan a ser del juego real. Aceptado por el usuario; si hace falta, se limpian a mano fuera de este spec.
- **Sí:** `caida` en la segunda posición de `GAMES`. Los dos juegos reales quedan juntos al principio y Asteroids sigue siendo la pestaña por defecto del Salón.
- **Sí:** actualizar solo el `long` (mencionar la tuerca). El resto de la entrada ya es correcto.
- **No:** usar el nombre del juego comercial en el que se inspira la referencia. El título del Vault es CAÍDA.
- **Sí:** port 1:1 de mecánica y estética, con las 8 piezas del código. El README habla de 7, pero manda `game.js`. Los cambios van en otro spec.
- **Sí:** canvas interno de 800×600 con el tablero centrado y SIGUIENTE/LÍNEAS dibujados en el canvas. No se toca `GameCanvas` ni el CRT. La siguiente pieza es información de juego, y las líneas no tienen sitio en el HUD de la plataforma.
- **No:** cambiar la proporción del CRT para este juego. Obligaría a tocar `GameCanvas` y el CSS solo por un juego.
- **Sí:** autorepeat de `keydown` como en el original. Es fiel a la sensación de juego y no inventa tiempos de repetición. Se aparta de la guía general de `integration.md` por decisión del usuario.
- **Sí:** HUD y modal de la plataforma. Se quitan el panel HTML y el overlay. Evita información duplicada y reutiliza el guardado de SPEC 06.
- **Sí:** al terminar, `onGameOver` y el tablero congelado, sin velo ni texto en canvas.
- **Sí:** `onStats` solo cuando cambian los valores. Evita un render de React por frame.
- **Sí:** pausa solo con el botón del HUD. Se quita `P`. Se mantienen `X` y `↑` para rotar.
- **Sí:** solo el tema oscuro, con la paleta copiada como constantes. El selector de tema dependía de `document.body` y `localStorage`.
- **Sí:** sin tope de puntuación. Riesgo aceptado: superar 10.000.000 no es realista.
- **Sí:** `submitScore` y el leaderboard de SPEC 06 sin cambios.
- **Sí:** preparar la plataforma con `GameDefinition` antes del juego. Quita lo fijo de Asteroids, permite juegos sin vidas y sirve para los próximos juegos.
- **No:** ratón, sonido ni portada nueva. El original no los tiene; `cover-tetro` ya representa el juego.

---

## Riesgos

| Riesgo                                                                       | Mitigación                                                                                             |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| El paso 1 cambia cómo se ve o se juega Asteroids                              | Paso propio con verificación visual de Asteroids y criterio de aceptación específico.                    |
| Strict Mode monta el efecto dos veces y deja dos bucles o listeners           | `destroy` idempotente que cancela el rAF y quita listeners; criterio específico en `npm run dev`.       |
| Flechas y Espacio hacen scroll o pulsan el botón enfocado                     | `preventDefault` en las teclas de control mientras el motor corre.                                     |
| El autorepeat de `keydown` sigue moviendo piezas al pausar o abrir el modal   | Los `keydown` se ignoran en pausa, en `gameover` y con `target` editable; `pause` vacía el estado de teclas. |
| Caídas acumuladas al reanudar                                                 | `resume` pone `lastTime = null`; tope de `dt` de 50 ms; `dropAccum` acumulado con `dt`, sin `setInterval`. |
| Escribir iniciales en el modal mueve o rota piezas                            | Ignorar eventos con `target` editable y motor pausado o en `gameover`.                                 |
| `onStats` por frame provoca re-renders                                        | Emitir solo al cambiar `score`, `lives` o `level`.                                                     |
| Las puntuaciones simuladas de `caida` pasan al juego real                     | Aceptado por el usuario; se limpian a mano en Supabase fuera de este spec.                             |
| Una puntuación por encima de 10.000.000 no se puede guardar                   | Riesgo aceptado: `submitScore` devuelve `invalid` y el modal muestra "NO SE PUDO GUARDAR".              |
| El original lee `--grid-line` con `getComputedStyle(document.body)`           | La paleta oscura se copia como constantes del módulo; el motor no lee CSS.                             |
| La pieza fantasma de la tuerca (hueca) no se distingue en el tablero          | Se dibuja igual que en el original (solo las celdas no vacías, con `alpha 0.2`); comportamiento aceptado. |

---

## Qué **no** entra en este spec

- Cambios de mecánica o estética: 7 piezas, bolsa de 7, repetición propia, colores neón y velo de fin de partida.
- Tecla `P`, botón "Reiniciar" y selector de tema del original.
- Tope de puntuación.
- Stat "Líneas" en el HUD de la plataforma.
- Controles táctiles o de mando, ratón y sonido.
- Portada nueva.
- Limpieza de puntuaciones antiguas de `caida`.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
