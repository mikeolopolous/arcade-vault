# SPEC 05 — Asteroids jugable en la plataforma

> **Estado:** Implementado
> **Depende de:** SPEC 01 (`01-mvp-pantallas-visuales.md`: `GamePlayer`, HUD, modal de fin y `saveScore`), SPEC 02 (`02-home-landing.md`: la Home muestra `GAMES.slice(0, 6)`)
> **Fecha:** 2026-12-02
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/02-asteroids/` como nuevo juego `asteroids`, jugable de verdad dentro del reproductor de la plataforma.

---

## Por qué existe este spec

Hasta ahora todos los juegos del Vault son simulados: `GamePlayer` sube la puntuación con un `setInterval` y dibuja una arena decorativa. `references/started-games/02-asteroids/` es un juego completo en canvas (un solo `game.js` con globals y listeners en `window`), pensado para abrirse como página suelta. Este spec lo convierte en el primer juego real: un motor TypeScript que se monta y desmonta limpiamente en React, conectado al HUD y al modal de fin que ya existen. También deja el mecanismo (registro de motores por id) para que tetris y arkanoid se enchufen después sin tocar el reproductor.

---

## Alcance

**Dentro:**

- Port 1:1 de `game.js` a TypeScript: mismas clases (`Bullet`, `Asteroid`, `PowerUp`, `Ship`, `Particle`), mismas constantes, físicas, puntos (20 / 50 / 100), 3 vidas, invencibilidad al reaparecer, niveles (`3 + nivel` asteroides), power-up de triple disparo (15 % de probabilidad, garantizado a los 5 derribos, uno por nivel) y el mismo aspecto blanco sobre negro.
- Canvas interno de 800×600 escalado al 100 % de `.crt-screen` (ambos 4:3).
- Interfaz común de motor (`GameEngine`) y registro `id → motor` en `lib/games/registry.ts`.
- Nueva entrada `asteroids` en `GAMES`, en **primera posición**.
- `GamePlayer` usa el motor si el juego está registrado y la simulación actual si no.
- HUD de la plataforma (Puntuación, Vidas, Nivel) alimentado por el motor; se elimina el HUD dibujado en canvas (`SCORE`, `NIVEL`, iconos de vidas). El indicador `3x  N.Ns` del power-up sigue dibujándose en el canvas.
- El overlay `GAME OVER` del canvas se sustituye por el modal "FIN DEL JUEGO" de la plataforma, que se abre solo al perder la última vida.
- Botones del HUD conectados al motor: PAUSA/REANUDAR congela y reanuda el juego; FIN pausa el motor y abre el modal con la puntuación actual; SALIR desmonta el motor.
- "JUGAR DE NUEVO" del modal reinicia la partida en el motor (sustituye a "Espacio para reiniciar").
- Guardado de puntuación con el `saveScore` existente (`localStorage`, clave `av_scores`), sin cambios.
- Línea de controles bajo el CRT para juegos con motor, más aviso "REQUIERE TECLADO" visible solo en dispositivos táctiles.
- Captura de teclado limpia: las flechas y Espacio no hacen scroll mientras se juega, y no se capturan al escribir en el modal.

**Fuera de alcance (para otros specs):**

- Eliminar, renombrar o modificar la entrada `rocas` (sigue simulada).
- Portar tetris (`03-tetris`) o arkanoid (`04-arkanoid`).
- Cambios de mecánica o estética: colores neón, OVNIs, sonido, nuevos power-ups.
- Controles táctiles o de mando.
- Pausa por teclado (P / Escape) o automática al ocultar la pestaña.
- Guardar puntuaciones en Supabase, Salón de la Fama real o "Mejor global" real (`best` y `plays` siguen siendo datos de ejemplo).
- Ajustar las etiquetas fijas de la ficha de detalle (`TECLADO / TÁCTIL`, `RETRO 1985`).
- Portada CSS nueva: se reutiliza `cover-rocas`.
- Tests automatizados.

---

## Modelo de datos

### Entrada de catálogo (`lib/data.ts`, primera posición de `GAMES`)

```ts
{
  id: "asteroids",
  title: "ASTEROIDS",
  short: "Parte asteroides en gravedad cero y sobrevive.",
  long: "Pilota una nave vectorial en un campo de asteroides donde el espacio no tiene bordes. Cada roca grande se parte en medianas y cada mediana en pequeñas. Tienes tres vidas, y algunos restos sueltan un núcleo 3x de triple disparo.",
  cat: "SHOOTER",
  cover: "cover-rocas",
  color: "yellow",
  best: 32150,
  plays: "2.1K",
}
```

El tipo `Game` no cambia.

### Interfaz de motor (`lib/games/types.ts`)

```ts
export type GameStats = {
  score: number;
  lives: number;
  level: number;
};

export type GameEngineEvents = {
  onStats: (stats: GameStats) => void; // solo cuando cambia algún valor, nunca por frame
  onGameOver: (finalScore: number) => void; // una vez, al perder la última vida
};

export type GameEngine = {
  start: () => void; // arranca el loop (requestAnimationFrame) y los listeners de teclado
  pause: () => void; // congela update y draw; suelta todas las teclas
  resume: () => void; // reanuda sin salto de dt
  restart: () => void; // equivale a initGame(); emite onStats con los valores iniciales
  destroy: () => void; // cancela el rAF y quita todos los listeners; idempotente
};

export type CreateGameEngine = (canvas: HTMLCanvasElement, events: GameEngineEvents) => GameEngine;
```

### Registro (`lib/games/registry.ts`)

```ts
export const GAME_ENGINES: Partial<Record<string, CreateGameEngine>> = {
  asteroids: createAsteroidsEngine,
};
```

### Motor de Asteroids (`lib/games/asteroids/engine.ts`)

- `export const createAsteroidsEngine: CreateGameEngine`.
- Las clases viven a nivel de módulo y reciben el contexto: `draw(ctx: CanvasRenderingContext2D)`. `Ship.update(dt, keys)` recibe el estado de teclas en lugar de leer un global.
- El estado (`ship`, `bullets`, `asteroids`, `particles`, `powerUps`, `score`, `lives`, `level`, `state`, `deadTimer`, `powerUpSpawned`, `killsSinceSpawn`, `keys`, `justPressed`, `lastTime`, id del rAF) vive dentro del cierre de `createAsteroidsEngine`, nunca a nivel de módulo.
- El módulo no toca `window` ni `document` al importarse.
- `state: "playing" | "dead" | "gameover"` igual que el original. En `gameover` se siguen animando las partículas, no se dibuja overlay y Espacio no reinicia.
- Constantes copiadas sin cambios: `W = 800`, `H = 600`, `RADII`, `SPEEDS`, `POINTS`, `POWERUP_*`, `TRIPLE_SPREAD`, `ROT`, `THRUST`, `DRAG`, cooldown 0,2 s, `SAFE_DIST = 130`, factor de colisión `0.82`, tope de `dt` 50 ms.

### Teclado

| Tecla                      | Acción    | `preventDefault`                     |
| -------------------------- | --------- | ------------------------------------ |
| `ArrowLeft` / `ArrowRight` | Rotar     | Sí, mientras el motor está en marcha |
| `ArrowUp`                  | Propulsar | Sí, mientras el motor está en marcha |
| `Space`                    | Disparar  | Sí, mientras el motor está en marcha |

Los eventos se ignoran (sin `preventDefault`) si el motor está en pausa, destruido o si `event.target` es `input`, `textarea`, `select` o `contenteditable`.

### Estado en `GamePlayer`

| Valor   | Con motor                          | Sin motor (simulado)      |
| ------- | ---------------------------------- | ------------------------- |
| `score` | `onStats`                          | `setInterval` actual      |
| `lives` | `onStats` (`♥` × vidas, `—` con 0) | Constante `3`             |
| `level` | `onStats`                          | `1 + floor(score / 2500)` |
| `over`  | `onGameOver` o botón FIN           | Botón FIN                 |

---

## Mapa de rutas y archivos

| Ruta                      | Archivo                          | Cambio                                                 |
| ------------------------- | -------------------------------- | ------------------------------------------------------ |
| `/juegos/asteroids/jugar` | `app/juegos/[id]/jugar/page.tsx` | Sin cambios: `generateStaticParams` ya recorre `GAMES` |
| `/juegos/asteroids`       | `app/juegos/[id]/page.tsx`       | Sin cambios                                            |

Archivos nuevos:

- `lib/games/types.ts` — `GameStats`, `GameEngineEvents`, `GameEngine`, `CreateGameEngine`.
- `lib/games/asteroids/engine.ts` — port del juego.
- `lib/games/registry.ts` — `GAME_ENGINES`.
- `components/game-canvas.tsx` (client) — `<canvas width={800} height={600}>`; crea el motor en un efecto, lo arranca y lo destruye en la limpieza; expone `pause`, `resume` y `restart` al padre (ref o props `paused` / `restartKey`).

Archivos modificados:

- `lib/data.ts` — entrada `asteroids` al inicio de `GAMES`.
- `components/game-player.tsx` — elige motor o simulación; estado `lives` y `level`; conecta PAUSA, FIN, JUGAR DE NUEVO; línea de controles.
- `app/globals.css` — `canvas` al 100 % dentro de `.crt-screen`; estilos de la línea de controles y del aviso táctil (`@media (hover: none) and (pointer: coarse)`).

Sin cambios: `lib/session.tsx`, `references/`, el resto de páginas y componentes.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` la guía de Server y Client Components y respetar los avisos de deprecación. Usar `/frontend-design` para la línea de controles y el aviso táctil.

1. **Catálogo.** Añadir `asteroids` al inicio de `GAMES` con los datos del modelo. Verificar: la biblioteca, la Home (primera tarjeta), `/juegos/asteroids` y la pestaña por defecto del Salón muestran ASTEROIDS; `/juegos/asteroids/jugar` funciona con la simulación actual.
2. **Tipos y registro.** Crear `lib/games/types.ts` y `lib/games/registry.ts` (con el mapa vacío de momento). Verificar: `npx tsc --noEmit` pasa.
3. **Port del motor.** Crear `lib/games/asteroids/engine.ts` portando `game.js` según el modelo de datos: clases tipadas, estado en el cierre, listeners de teclado en `start` y retirados en `destroy`, `pause`/`resume`/`restart`, `onStats` al cambiar `score`/`lives`/`level`, `onGameOver` al llegar a `gameover`. Quitar `drawHUD` salvo el indicador `3x` y quitar `drawOverlay`. Registrarlo en `GAME_ENGINES`. Verificar: `npx tsc --noEmit` pasa sin `any`.
4. **Canvas en el reproductor.** Crear `components/game-canvas.tsx` y montarlo en `GamePlayer` en lugar de `.game-arena` cuando `GAME_ENGINES[game.id]` existe; el `setInterval` de la simulación solo corre si no hay motor. Añadir el CSS del canvas. Verificar: en `/juegos/asteroids/jugar` se juega con teclado, el canvas llena el CRT sin deformarse y `/juegos/rocas/jugar` sigue simulado.
5. **HUD y controles del HUD.** Conectar `onStats` a Puntuación, Vidas y Nivel; PAUSA/REANUDAR a `pause`/`resume` (mantener el overlay "EN PAUSA" actual); FIN a `pause` + modal. Verificar: los valores del HUD cambian al destruir asteroides, morir y pasar de nivel; en pausa nada se mueve.
6. **Fin de partida.** `onGameOver` abre el modal con la puntuación final; "JUGAR DE NUEVO" llama a `restart` y limpia `saved`; "GUARDAR PUNTUACIÓN" usa `saveScore` con `game: "asteroids"`. Verificar: perder las 3 vidas abre el modal; escribir iniciales con espacios no dispara ni hace scroll; la puntuación aparece en `av_scores`.
7. **Controles y aviso táctil.** Línea bajo el CRT "← → ROTAR · ↑ PROPULSAR · ESPACIO DISPARAR" solo para juegos con motor, y "REQUIERE TECLADO" solo en puntero táctil. Verificar: visible en escritorio; el aviso aparece al emular un móvil en DevTools.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] `ASTEROIDS` es el primer elemento de `GAMES`: primera tarjeta de la Home y de la biblioteca, y pestaña por defecto del Salón de la Fama.
- [ ] `/juegos/asteroids` muestra la ficha con portada `cover-rocas`, categoría SHOOTER y botón JUGAR amarillo.
- [ ] En `/juegos/asteroids/jugar` el canvas ocupa el CRT completo con proporción 4:3 y se juega con ← → ↑ y Espacio.
- [ ] La mecánica coincide con el original: asteroides grandes → 2 medianos → 2 pequeños; 20 / 50 / 100 puntos; 4 asteroides en nivel 1 y `3 + nivel` en los siguientes; parpadeo e invencibilidad al reaparecer; power-up `3x` con triple disparo durante 5 s.
- [ ] El canvas no dibuja `SCORE`, `NIVEL`, iconos de vidas ni `GAME OVER`; sí dibuja el contador `3x` mientras dura el power-up.
- [ ] El HUD de la plataforma refleja en todo momento la puntuación, las vidas (`♥` por vida) y el nivel reales.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos de posición.
- [ ] FIN abre el modal con la puntuación actual y el juego queda detenido detrás.
- [ ] Perder la última vida abre el modal "FIN DEL JUEGO" con la puntuación final, sin pulsar nada.
- [ ] "JUGAR DE NUEVO" empieza una partida nueva: puntuación 0, 3 vidas, nivel 1.
- [ ] "GUARDAR PUNTUACIÓN" añade `{ game: "asteroids", score, name }` a `av_scores` en `localStorage`.
- [ ] Mientras se juega, flechas y Espacio no hacen scroll de la página.
- [ ] Escribir en el campo de iniciales del modal (incluido Espacio) no dispara ni mueve la nave.
- [ ] Al pulsar SALIR o navegar a otra ruta no quedan listeners de teclado ni bucles de `requestAnimationFrame` activos (comprobable: en `/biblioteca` pulsar Espacio hace scroll normal y el Performance de DevTools no muestra frames del juego).
- [ ] En `npm run dev` (Strict Mode, doble montaje) solo corre un bucle: la nave no va al doble de velocidad ni dispara dos balas por pulsación.
- [ ] Bajo el CRT aparece la línea de controles solo en juegos con motor; "REQUIERE TECLADO" solo aparece en dispositivos táctiles.
- [ ] `/juegos/rocas/jugar` y el resto de juegos siguen con la simulación actual sin cambios visibles.
- [ ] `lib/games/asteroids/engine.ts` no accede a `window` ni `document` a nivel de módulo y no contiene `any`.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo en `app/`, `components/` ni `lib/`.

---

## Decisiones

- **Sí:** nueva entrada `asteroids` en primera posición. Es el único juego real; destacarlo en Home y Salón.
- **No:** reutilizar o eliminar `rocas`. Decisión del usuario: ROCAS sigue simulado y convive con ASTEROIDS.
- **Sí:** reutilizar la portada `cover-rocas`. Ya representa asteroides; una portada nueva no aporta al objetivo.
- **Sí:** port a TypeScript con interfaz `GameEngine`. Tipado estricto, ciclo de vida controlado por React y reutilizable para próximos juegos.
- **No:** `iframe` con archivos en `public/`. Comunicación por `postMessage`, JS sin tipos y fuera del sistema de estilos.
- **No:** copiar `game.js` dentro de un `useEffect`. Globals y listeners imposibles de limpiar de forma fiable con Strict Mode.
- **Sí:** registro `GAME_ENGINES` por id en lugar de un campo en `Game`. `lib/data.ts` sigue siendo solo datos y se puede importar desde servidor sin arrastrar código de canvas.
- **Sí:** port 1:1 de mecánica y estética (blanco sobre negro). Decisión del usuario; los colores neón quedan fuera.
- **Sí:** HUD y modal de la plataforma; se quitan el HUD y el overlay del canvas. Evita información duplicada y reutiliza el flujo de guardado existente. El contador `3x` se queda en canvas porque el HUD no tiene sitio para él.
- **Sí:** `onStats` solo cuando cambian los valores. Evita un render de React por frame.
- **Sí:** pausa solo con el botón del HUD. Decisión del usuario; sin teclas P/Escape ni pausa al ocultar la pestaña (el tope de `dt` de 50 ms ya evita saltos).
- **Sí:** `saveScore` en `localStorage` sin cambios. Supabase y Salón real van en otro spec.
- **Sí:** aviso "REQUIERE TECLADO" en táctil. Controles táctiles ampliarían el alcance.
- **No:** cambiar las etiquetas fijas de la ficha de detalle. Afectan a todos los juegos; fuera de este objetivo.

---

## Riesgos

| Riesgo                                                              | Mitigación                                                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Strict Mode monta el efecto dos veces y deja dos bucles o listeners | `destroy` idempotente que cancela el rAF y quita listeners; criterio de aceptación específico en `npm run dev`.                |
| Flechas y Espacio hacen scroll o activan botones enfocados          | `preventDefault` en esas teclas mientras el motor corre, para que Espacio no vuelva a pulsar el botón PAUSA/REANUDAR enfocado. |
| Teclas "pegadas" al pausar o abrir el modal                         | `pause` vacía `keys` y `justPressed`.                                                                                          |
| Salto de `dt` al reanudar tras una pausa larga                      | `resume` pone `lastTime = null`; además el tope de 50 ms del original.                                                         |
| Escribir iniciales en el modal mueve la nave                        | Ignorar eventos con `target` editable y motor pausado o en `gameover`.                                                         |
| `onStats` por frame provoca re-renders y caída de FPS               | Emitir solo al cambiar `score`, `lives` o `level`.                                                                             |
| El canvas se deforma o se ve borroso dentro del CRT                 | Resolución interna fija 800×600 y CSS `width: 100%; height: 100%` dentro de un contenedor 4:3.                                 |
| Las pseudo-capas `::before` / `::after` del CRT tapan el canvas     | Son decorativas; verificar en el paso 4 que el canvas queda debajo y sigue visible.                                            |
| Importar el motor desde un Server Component rompe el build          | Solo se importa desde `game-canvas.tsx` / `game-player.tsx` (client); el módulo no toca `window` al cargarse.                  |

---

## Qué **no** entra en este spec

- Cambios sobre `rocas`.
- Tetris y arkanoid.
- Estética neón, sonido, OVNIs u otras mejoras de juego.
- Controles táctiles o de mando.
- Pausa por teclado o automática.
- Puntuaciones en Supabase y Salón de la Fama real.
- Etiquetas de la ficha de detalle y portada nueva.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propio spec.
