# SPEC 09 — SERPENTINA jugable en la plataforma

> **Estado:** Implementado
> **Depende de:** SPEC 05 (`05-asteroids-jugable.md`: `GameEngine`, `GAME_ENGINES`, `GameCanvas`), SPEC 06 (`06-leaderboard-supabase.md`: `public.games`, `submitScore`, Salón y ficha), SPEC 07 (`07-caida-jugable.md`: `GameDefinition` con `controls` y `hasLives`)
> **Fecha:** 2026-12-09
> **Objetivo:** Crear en TypeScript un juego de serpiente original como el juego `serpentina`, jugable dentro del reproductor y con sus puntuaciones en el leaderboard.

---

## Por qué existe este spec

`serpentina` es hoy un juego simulado: `GamePlayer` sube la puntuación con un `setInterval` y dibuja una arena decorativa. Su ficha ya describe una serpiente de luz que busca núcleos magenta y acelera con cada bocado.

`references/snake-assets/` solo contiene `fruits.png` y `sprites.js`, sin código de juego. Según `sprites.js`, la imagen es un rip del arte de un juego comercial, así que no se usa. La mecánica no se porta de ninguna referencia: se define en este spec con números concretos. El aspecto es el neón del Vault, dibujado con primitivas de canvas.

Es el cuarto juego real y el primero creado desde cero. La plataforma ya es genérica desde SPEC 07, así que no se tocan `GamePlayer` ni `GameCanvas`.

---

## Alcance

**Dentro:**

- Motor `createSerpentinaEngine` en TypeScript con un tablero de 32×24 celdas de 25 px, que ocupa exactamente el canvas de 800×600.
- Serpiente inicial de 3 celdas en el centro, mirando a la derecha, quieta hasta la primera tecla de dirección.
- Movimiento por pasos acumulados con `dt`: el paso empieza en 120 ms y baja 2 ms con cada bocado, hasta un mínimo de 60 ms.
- Un núcleo de comida cada vez, en una celda libre al azar. Cada bocado suma 10 puntos y alarga la serpiente 1 celda.
- Muerte al chocar con el borde del tablero o con el propio cuerpo.
- Victoria cuando la serpiente llena el tablero (768 celdas).
- Flechas y WASD con una cola de hasta 2 giros pendientes.
- Canvas interno de 800×600 escalado al 100 % de `.crt-screen` (4:3).
- Registro en `GAME_ENGINES` con su línea de controles y `hasLives: false`.
- La entrada `serpentina` existente deja de ser simulada: mantiene el `id`, la cuarta posición, `short`, `long`, la portada y el color. Solo cambia `best`.
- HUD de la plataforma (Puntuación y Nivel; sin Vidas) alimentado por el motor. En el canvas solo se dibuja el aviso "PULSA UNA FLECHA" antes del primer movimiento.
- El modal "FIN DEL JUEGO" se abre solo al morir y al llenar el tablero.
- Botones del HUD conectados al motor: PAUSA/REANUDAR, FIN y SALIR; "JUGAR DE NUEVO" reinicia en el motor.
- Puntuaciones guardadas en Supabase con el `submitScore` existente y visibles en `/salon` y `/juegos/serpentina`.
- Captura de teclado limpia: flechas y Espacio no hacen scroll mientras se juega y no se capturan al escribir en el modal.

**Fuera de alcance (para otros specs):**

- `references/snake-assets/` (`fruits.png` y `sprites.js`): no se copian a `public/` ni se portan.
- Sprites de frutas o cualquier asset gráfico. Si algún día hay sprites propios o con licencia libre, irán en otro spec.
- Sonido.
- Niveles, obstáculos, paredes que se atraviesan (wrap), varios tipos de comida o power-ups.
- Teclas de pausa o reinicio propias del juego (la pausa es del HUD).
- Ratón, controles táctiles o de mando.
- Portada nueva: se mantiene `cover-snake`.
- Tests automatizados.

---

## Modelo de datos

### Entrada de catálogo (`lib/data.ts`, cuarta posición de `GAMES`)

```ts
{
  id: "serpentina",
  title: "SERPENTINA",
  short: "Crece sin morder tu propia cola.",
  long: "Una serpiente de luz recorre la grilla buscando núcleos magenta. Cada bocado la alarga y la hace más veloz. Un movimiento en falso y se devora a sí misma.",
  cat: "ARCADE",
  cover: "cover-snake",
  color: "green",
  best: 1240,
  plays: "9.1K",
}
```

Solo cambia `best`. Es un dato de ejemplo de la tarjeta y baja de 7.820 a 1.240, porque el máximo real del juego es 7.650 (765 bocados × 10). No hay migración: la fila `serpentina` ya existe en `public.games` (`20261203185831_leaderboard.sql`) y no tiene puntuaciones en `public.scores`.

### Motor (`lib/games/serpentina/engine.ts`)

- `export const createSerpentinaEngine: CreateGameEngine`.
- Tipos a nivel de módulo: `Cell = { x: number; y: number }` (coordenadas de rejilla), `Dir = "up" | "down" | "left" | "right"` y una tabla `DIR_VECTORS` de `Dir` → `{ dx, dy }`.
- Funciones puras a nivel de módulo: `isOpposite(a, b)`, `randomFreeCell(snake, cols, rows)` y las de dibujo `drawBoard(ctx)`, `drawSnake(ctx, snake)` y `drawFood(ctx, food, t)`, que reciben el contexto.
- El estado vive en el cierre, nunca a nivel de módulo: `snake` (array de `Cell`; el índice 0 es la cabeza), `dir`, `turnQueue`, `food`, `score`, `stepMs`, `stepAcc`, `state`, `lastTime`, id del rAF, `started`, `paused`, `destroyed`, `gameOverEmitted` y `lastStats`.
- El módulo no toca `window` ni `document` al importarse.
- `state: "ready" | "playing" | "gameover" | "win"`.
  - `ready`: la serpiente está quieta y el canvas dibuja el tablero, la serpiente, el núcleo y el texto "PULSA UNA FLECHA" centrado.
  - `playing`: avanza un paso cada vez que `stepAcc ≥ stepMs`.
  - `gameover` y `win`: no se actualiza nada. El canvas queda con el último frame, sin velo ni texto.
- Constantes:
  - `CELL = 25`, `COLS = 32` y `ROWS = 24`.
  - `INITIAL_LENGTH = 3`. La cabeza empieza en `(16, 12)` y el cuerpo en `(15, 12)` y `(14, 12)`, con `dir = "right"`.
  - `INITIAL_STEP_MS = 120`, `STEP_DECREMENT_MS = 2` y `MIN_STEP_MS = 60`.
  - `POINTS_PER_FOOD = 10` y `MAX_QUEUED_TURNS = 2`.
- Paso de la serpiente:
  1. Si hay un giro en `turnQueue`, se saca y pasa a ser `dir`.
  2. Se calcula la nueva cabeza.
  3. Si la nueva cabeza sale de `[0, 31] × [0, 23]`, el estado pasa a `gameover`.
  4. Si la nueva cabeza choca con el cuerpo, también pasa a `gameover`. La última celda de la cola no cuenta cuando ese paso no come, porque se mueve a la vez.
  5. Si la nueva cabeza cae sobre `food`, la cola no se recorta, `score += 10` y `stepMs = max(60, stepMs − 2)`. Después se coloca un núcleo nuevo con `randomFreeCell` o, si no queda celda libre, el estado pasa a `win`.
  6. Si no come, la cola se recorta.
- Acumulador: `stepAcc += dt` dentro de `update`, nunca con `setInterval`, para que la pausa lo congele. Como mucho se da un paso por frame, y si `stepAcc` supera `stepMs` se resta `stepMs`.
- Tope de `dt`: 50 ms.
- Aspecto:
  - Fondo `#0a0a18` y rejilla tenue de 1 px.
  - Serpiente en `--green` (`#00ff88`) con `shadowBlur`, la cabeza más brillante y celdas con 2 px de separación.
  - Núcleo en `--magenta` con brillo que pulsa con el tiempo.
  - Texto "PULSA UNA FLECHA" en la fuente monoespaciada del Vault.
- `restart`: serpiente inicial, `score = 0`, `stepMs = 120`, cola vacía, núcleo nuevo y `state = "ready"`. Emite `onStats`; si estaba en pausa, reanuda.

### Registro

```ts
serpentina: {
  create: createSerpentinaEngine,
  controls: [{ keys: ["←", "↑", "↓", "→", "WASD"], label: "MOVER" }],
  hasLives: false,
},
```

Un solo grupo, porque `GamePlayer` usa `label` como `key` de React. `WASD` se pinta como tecla ancha (`wide`).

### Teclado

| Tecla                               | Acción                         | `preventDefault`                     |
| ----------------------------------- | ------------------------------ | ------------------------------------ |
| `ArrowUp` / `KeyW`                  | Encolar giro hacia arriba      | Flecha: sí, mientras el motor corre  |
| `ArrowDown` / `KeyS`                | Encolar giro hacia abajo       | Flecha: sí, mientras el motor corre  |
| `ArrowLeft` / `KeyA`                | Encolar giro a la izquierda    | Flecha: sí, mientras el motor corre  |
| `ArrowRight` / `KeyD`               | Encolar giro a la derecha      | Flecha: sí, mientras el motor corre  |
| `Space`                             | Nada (evita pulsar el botón enfocado del HUD) | Sí, mientras el motor corre |

- Un giro se encola en `keydown` solo si la cola tiene menos de 2 elementos. Además, no puede ser opuesto ni igual a la última dirección encolada (o a `dir` si la cola está vacía).
- La autorrepetición de `keydown` (`e.repeat`) se ignora.
- En `ready`, el primer giro válido pasa a `playing`. "Izquierda" no es válido porque es opuesto a la dirección inicial, así que no arranca la partida.
- Los eventos se ignoran (sin `preventDefault`) si el motor no ha arrancado, está en pausa, destruido, en `gameover` o `win`, o si `event.target` es `input`, `textarea`, `select` o `contenteditable`.
- `pause` vacía `turnQueue`.

### Mapeo a `GameStats`

| Valor   | Origen en el juego | Cuándo cambia                       |
| ------- | ------------------ | ----------------------------------- |
| `score` | `score`            | +10 en cada bocado                  |
| `lives` | siempre `0`        | Nunca (`hasLives: false`)           |
| `level` | siempre `1`        | Nunca                               |

`onGameOver(score)` se emite una vez cuando la serpiente choca con el borde o consigo misma (`gameover`) y cuando llena el tablero (`win`). El modal es el mismo en los dos casos.

---

## Mapa de rutas y archivos

| Ruta                       | Archivo                          | Cambio                                                 |
| -------------------------- | -------------------------------- | ------------------------------------------------------ |
| `/juegos/serpentina/jugar` | `app/juegos/[id]/jugar/page.tsx` | Sin cambios: `generateStaticParams` ya recorre `GAMES` |
| `/juegos/serpentina`       | `app/juegos/[id]/page.tsx`       | Sin cambios                                            |
| `/salon`                   | `app/salon/page.tsx`             | Sin cambios: la pestaña SERPENTINA sigue la cuarta     |
| `/`                        | `app/page.tsx`                   | Sin cambios: la tarjeta muestra el `best` nuevo        |

Archivos nuevos:

- `lib/games/serpentina/engine.ts` — motor del juego.

Archivos modificados:

- `lib/data.ts` — `best` de `serpentina`; mismo `id` y misma posición.
- `lib/games/registry.ts` — registro de `serpentina`.

Sin cambios: `lib/games/types.ts`, `components/game-player.tsx`, `components/game-canvas.tsx`, `app/globals.css`, `app/juegos/[id]/jugar/actions.ts`, `lib/leaderboard.ts`, `lib/leaderboard-rules.ts`, `supabase/migrations/`, `public/` y `references/`.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` lo que haga falta para los archivos que se tocan y respetar los avisos de deprecación. Tomar como plantilla el bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts` y el acumulador por `dt` de `lib/games/caida/engine.ts`.

1. **Catálogo.** Cambiar `best` de `serpentina` a 1.240 en `GAMES`. Verificar: la cuarta tarjeta de la Home muestra 1.240 y `/juegos/serpentina/jugar` sigue funcionando con la simulación.
2. **Motor: tablero y dibujo.** Crear `lib/games/serpentina/engine.ts` con las constantes, los tipos, las funciones de dibujo y el ciclo de vida (`start`, `pause`, `resume`, `restart`, `destroy`). En este paso el estado `ready` dibuja el tablero, la serpiente inicial, el núcleo y "PULSA UNA FLECHA". Verificar: `npx tsc --noEmit` pasa sin `any`.
3. **Motor: movimiento y reglas.** Añadir el teclado con la cola de giros, el acumulador de pasos, el bocado con aceleración, las colisiones, `gameover`, `win`, `onStats` y `onGameOver`. Verificar: `npx tsc --noEmit` pasa sin `any`.
4. **Registro y controles.** Registrar `serpentina` en `GAME_ENGINES` con sus `controls` y `hasLives: false`. Verificar: en `/juegos/serpentina/jugar` se juega con flechas y WASD, el canvas llena el CRT sin deformarse y bajo el CRT aparece "← ↑ ↓ → WASD MOVER".
5. **HUD, pausa y fin.** Comprobar estos puntos:
   - Puntuación sube 10 por bocado, Nivel se queda en 1 y Vidas no aparece.
   - PAUSA congela todo; REANUDAR no da pasos acumulados.
   - FIN pausa y abre el modal.
   - Chocar con una pared y con el cuerpo abre el modal solo.
   - Llenar el tablero abre el modal solo. Para probarlo, reducir `COLS`/`ROWS` en local y deshacerlo después.
   - "JUGAR DE NUEVO" vuelve a `ready` con 3 celdas y 0 puntos.
6. **Guardado y ranking.** Jugar y guardar con iniciales. Verificar la fila en `public.scores` con `game_id = 'serpentina'`, que aparece en `/salon` (pestaña SERPENTINA) y en `/juegos/serpentina`, sin reiniciar el servidor.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] `GAMES[3].id === "serpentina"`: SERPENTINA sigue siendo la cuarta tarjeta de la Home y la cuarta pestaña del Salón, con `best` 1.240.
- [ ] `/juegos/serpentina` muestra la ficha con portada `cover-snake`, categoría ARCADE y botón JUGAR green.
- [ ] En `/juegos/serpentina/jugar` el canvas ocupa el CRT completo con proporción 4:3 y se juega con flechas y con WASD.
- [ ] El tablero tiene 32×24 celdas de 25 px y la serpiente empieza con 3 celdas en el centro, mirando a la derecha.
- [ ] Antes de la primera tecla la serpiente no se mueve y el canvas muestra "PULSA UNA FLECHA"; el texto desaparece al empezar a moverse.
- [ ] Pulsar ← (o A) como primera tecla no arranca la partida.
- [ ] Al empezar, la serpiente avanza una celda cada 120 ms. Tras 30 bocados avanza cada 60 ms y no acelera más.
- [ ] Cada bocado suma exactamente 10 puntos y alarga la serpiente 1 celda.
- [ ] El núcleo nunca aparece sobre la serpiente.
- [ ] Chocar con cualquiera de los cuatro bordes termina la partida.
- [ ] Chocar con el propio cuerpo termina la partida; moverse hacia la celda que la cola deja libre en ese paso no la termina.
- [ ] Un giro de 180° (p. ej. ← mientras va a la derecha) se ignora.
- [ ] Dos giros pulsados dentro del mismo paso (p. ej. ↑ y luego ← yendo a la derecha) se aplican en los dos pasos siguientes.
- [ ] El canvas no dibuja puntuación, nivel, PAUSA, GAME OVER ni ningún texto aparte de "PULSA UNA FLECHA".
- [ ] El HUD de la plataforma refleja en todo momento la puntuación real; Nivel muestra 1 y la stat Vidas no aparece.
- [ ] Bajo el CRT aparece "← ↑ ↓ → WASD MOVER".
- [ ] PAUSA congela el juego y muestra "EN PAUSA". REANUDAR continúa sin pasos acumulados y sin aplicar giros pulsados durante la pausa.
- [ ] FIN abre el modal con la puntuación actual y el juego queda detenido detrás.
- [ ] Chocar abre el modal "FIN DEL JUEGO" con la puntuación final, sin pulsar nada.
- [ ] Llenar el tablero abre el mismo modal con la puntuación final, sin pulsar nada.
- [ ] "JUGAR DE NUEVO" empieza una partida nueva: puntuación 0, nivel 1, serpiente de 3 celdas quieta en el centro y paso de 120 ms.
- [ ] "GUARDAR PUNTUACIÓN" inserta `{ game_id: "serpentina", name, score }` en `public.scores`. La puntuación aparece en `/salon` y en `/juegos/serpentina` en la siguiente navegación, también en `npm run start`.
- [ ] Guardar una puntuación de `serpentina` no invalida el ranking de otros juegos (solo `leaderboard-serpentina`).
- [ ] Mientras se juega, las flechas y Espacio no hacen scroll de la página ni pulsan el botón enfocado del HUD.
- [ ] Escribir en el campo de iniciales del modal (incluidos W, A, S, D y Espacio) no mueve la serpiente.
- [ ] Al pulsar SALIR o navegar a otra ruta no quedan listeners de teclado ni bucles de `requestAnimationFrame` activos.
- [ ] En `npm run dev` (Strict Mode, doble montaje) solo corre un bucle: la serpiente no va al doble de velocidad y una pulsación no encola dos giros.
- [ ] Asteroids, CAÍDA, BLOQUE BUSTER y los juegos simulados siguen sin cambios visibles.
- [ ] `lib/games/serpentina/engine.ts` no accede a `window` ni `document` a nivel de módulo y no contiene `any`.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo en `app/`, `components/` ni `lib/`, ni ningún archivo nuevo en `public/`.

---

## Decisiones

- **Sí:** reemplazar la entrada simulada `serpentina`. Decisión del usuario: su texto, categoría y portada ya describen este juego. Se mantienen el `id` y la fila de `public.games`, y no hace falta migración.
- **No:** entrada nueva con migración. Habría dos juegos de serpiente en el catálogo y uno sería falso.
- **Sí:** no se hereda ninguna puntuación. Comprobado el 2026-12-09: `public.scores` tiene 0 filas con `game_id = 'serpentina'`.
- **Sí:** mantener `short`, `long`, `cover-snake`, el color green y la cuarta posición. Los textos ya describen la mecánica elegida (núcleos magenta y más velocidad en cada bocado).
- **Sí:** `best` de ejemplo a 1.240. El anterior (7.820) era imposible con un máximo de 7.650.
- **No:** usar `references/snake-assets/`. Según `sprites.js`, `fruits.png` es un rip del arte de un juego comercial. Además, el atlas es un global en `window` con etiquetas que no coinciden con la imagen.
- **Sí:** núcleos y serpiente dibujados con primitivas de canvas en el estilo neón del Vault. Decisión del usuario; no requiere assets ni estado de carga.
- **Sí:** juego original creado desde cero, sin port. Toda la mecánica está fijada en este spec con números concretos; los cambios posteriores van en otro spec.
- **Sí:** chocar con el borde mata. Decisión del usuario.
- **No:** paredes que se atraviesan (wrap).
- **Sí:** 10 puntos fijos por bocado y −2 ms de paso por bocado, de 120 ms a un mínimo de 60 ms. Decisión del usuario.
- **No:** niveles cada N bocados. El nivel del HUD queda siempre en 1.
- **Sí:** tablero de 32×24 celdas de 25 px. Llena el canvas de 800×600 sin márgenes y respeta el 4:3 del CRT.
- **Sí:** flechas + WASD con una cola de 2 giros. Decisión del usuario: no se pierden giros rápidos y se evita el giro de 180° encadenado en un mismo paso.
- **Sí:** la partida espera la primera tecla, con el aviso "PULSA UNA FLECHA". Decisión del usuario: la partida no empieza mientras el jugador aún no mira el CRT.
- **Sí:** sin vidas (`hasLives: false`, `lives: 0`). Un choque termina la partida, como en el género.
- **Sí:** llenar el tablero es la victoria y emite el mismo `onGameOver`. El canvas queda con el último frame, sin velo ni texto.
- **Sí:** un paso como máximo por frame y tope de `dt` de 50 ms. Con un paso mínimo de 60 ms nunca hace falta más de uno, y la serpiente no salta celdas tras un frame largo.
- **Sí:** `preventDefault` también en Espacio, aunque no tiene acción. Evita que active el botón enfocado del HUD (PAUSA) mientras se juega.
- **No:** sonido. No hay assets de sonido; si llega, va en otro spec.
- **Sí:** HUD y modal de la plataforma. Evita información duplicada y reutiliza el guardado de SPEC 06.
- **Sí:** pausa solo con el botón del HUD.
- **Sí:** `onStats` solo cuando cambian los valores. Evita un render de React por frame.
- **Sí:** sin tope de puntuación en el motor. El máximo es 7.650, muy lejos de 10.000.000.
- **Sí:** `submitScore`, el leaderboard de SPEC 06, `GamePlayer` y `GameCanvas` sin cambios.
- **No:** portada nueva. `cover-snake` ya representa el juego.

---

## Riesgos

| Riesgo                                                              | Mitigación                                                                                          |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Strict Mode monta el efecto dos veces y deja dos bucles o listeners | `destroy` idempotente que cancela el rAF y quita listeners; criterio específico en `npm run dev`.   |
| Flechas y Espacio hacen scroll o pulsan el botón enfocado           | `preventDefault` en flechas y Espacio mientras el motor corre.                                      |
| Giros pulsados en pausa o en el modal se aplican al reanudar        | `pause` vacía `turnQueue`; los eventos se ignoran en pausa.                                         |
| Pasos acumulados al reanudar o tras un frame largo                  | `resume` pone `lastTime = null`; tope de 50 ms; un paso como máximo por frame.                      |
| Escribir iniciales (W, A, S, D, Espacio) mueve la serpiente         | Ignorar eventos con `target` editable y motor pausado, en `gameover` o en `win`.                    |
| Giro de 180° encadenado (↑ ← muy rápido) hace que se muerda         | La cola valida cada giro contra la última dirección encolada, no contra `dir`.                      |
| Muerte injusta al perseguir la propia cola                          | La última celda de la cola no cuenta como colisión en un paso sin bocado.                           |
| `randomFreeCell` lento con la serpiente casi llena                  | Elegir al azar entre la lista de celdas libres (768 como máximo), no reintentar al azar.            |
| La victoria es difícil de verificar a mano                          | Probarla con un tablero reducido en local y deshacer el cambio antes de cerrar el paso.             |
| `onStats` por frame provoca re-renders                              | Emitir solo al cambiar `score`, `lives` o `level`.                                                  |

---

## Qué **no** entra en este spec

- Usar `references/snake-assets/` (`fruits.png`, `sprites.js`) o cualquier sprite de frutas.
- Sonido.
- Niveles, obstáculos, wrap, varios tipos de comida o power-ups.
- Teclas de pausa o reinicio propias del juego.
- Ratón, controles táctiles o de mando.
- Portada nueva.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
