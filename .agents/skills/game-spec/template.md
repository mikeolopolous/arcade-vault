# Plantilla del spec de juego

Forma que debe tener `specs/NN-<id>-jugable.md`. Sigue el formato de `specs/05-asteroids-jugable.md` y `specs/06-leaderboard-supabase.md`. Los textos entre `<…>` se sustituyen; los bloques marcados **[condicional]** se quitan si no aplican. Lo que ya viene escrito se repite en todos los juegos: mantenlo salvo que el usuario haya decidido otra cosa. Dentro de la plantilla, `\`\`\`` representa una valla de código normal (```) en el spec final; las marcas **[condicional]** no se copian.

---

```markdown
# SPEC NN — <TÍTULO> jugable en la plataforma

> **Estado:** Borrador
> **Depende de:** SPEC 05 (`05-asteroids-jugable.md`: `GameEngine`, `GAME_ENGINES`, `GameCanvas`), SPEC 06 (`06-leaderboard-supabase.md`: `public.games`, `submitScore`, Salón y ficha)
> **Fecha:** <fecha del contexto de sesión>
> **Objetivo:** <Portar a TypeScript el juego de `references/started-games/<carpeta>/` | Crear> como juego `<id>`, jugable dentro del reproductor y con sus puntuaciones en el leaderboard.

---

## Por qué existe este spec

<Qué es el juego de origen (archivos, globals, listeners, overlays), qué juego del catálogo se ve afectado y qué aporta tenerlo real. Si incluye el paso 0, explicar que deja la plataforma lista para cualquier juego (controles y vidas por juego).>

---

## Alcance

**Dentro:**

- [condicional] Preparar la plataforma: `GameDefinition` en el registro con `controls` y `hasLives`; `GamePlayer` sin textos fijos de Asteroids.
- Port 1:1 de `game.js` a TypeScript: <clases>, <constantes>, <puntuación>, <vidas/niveles>, <mecánicas clave> y el mismo aspecto.
- Canvas interno de 800×600 escalado al 100 % de `.crt-screen` <+ cómo se encaja si el original no es 4:3>.
- Motor `create<Nombre>Engine` registrado en `GAME_ENGINES` con su línea de controles.
- <Entrada nueva `<id>` en `GAMES`, en <posición> | La entrada `<id>` existente deja de ser simulada>.
- [condicional] Migración que añade `<id>` a `public.games`.
- HUD de la plataforma (Puntuación, <Vidas>, Nivel) alimentado por el motor; se elimina el HUD dibujado en canvas <lista>. <Indicadores que se quedan en canvas>.
- Los overlays <lista> del canvas se sustituyen por el modal "FIN DEL JUEGO", que se abre solo <al perder | al ganar | ambos>.
- Botones del HUD conectados al motor: PAUSA/REANUDAR, FIN y SALIR; "JUGAR DE NUEVO" reinicia en el motor.
- Puntuaciones guardadas en Supabase con el `submitScore` existente y visibles en `/salon` y `/juegos/<id>`.
- Captura de teclado limpia: <teclas> no hacen scroll mientras se juega y no se capturan al escribir en el modal.
- [condicional] Sprites y sonidos en `public/games/<id>/`.

**Fuera de alcance (para otros specs):**

- Cambios de mecánica o estética respecto al original.
- Teclas de pausa / reinicio / selección de nivel del original (la pausa es del HUD).
- Controles táctiles o de mando.
- [condicional] Ratón. / Sonido. / Portada nueva.
- [condicional] Eliminar o modificar la entrada simulada `<id-simulado>`.
- Tests automatizados.

---

## Modelo de datos

### Entrada de catálogo (`lib/data.ts`)

\`\`\`ts
{
id: "<id>",
title: "<TÍTULO>",
short: "<…>",
long: "<…>",
cat: "<CAT>",
cover: "<cover-*>",
color: "<color>",
best: <número de ejemplo>,
plays: "<ejemplo>",
}
\`\`\`

[condicional, entrada nueva] ### Migración `supabase/migrations/<timestamp>_add-<id>.sql`

\`\`\`sql
insert into public.games (id, title) values ('<id>', '<TÍTULO>');
\`\`\`

Solo datos: el esquema no cambia y `database.types.ts` tampoco.

[condicional, paso 0] ### Definición de juego (`lib/games/types.ts`, `lib/games/registry.ts`)

<Copiar de `integration.md` §6: `GameControl`, `GameDefinition`, registro con Asteroids migrado.>

### Motor (`lib/games/<id>/engine.ts`)

- `export const create<Nombre>Engine: CreateGameEngine`.
- Las clases <lista> viven a nivel de módulo y reciben el contexto: `draw(ctx: CanvasRenderingContext2D)`.
- El estado (<lista>, `keys`, `justPressed`, `lastTime`, id del rAF) vive dentro del cierre, nunca a nivel de módulo.
- El módulo no toca `window` ni `document` al importarse.
- `state: <unión de estados>`. <Qué se anima en `gameover`>.
- Constantes copiadas sin cambios: <lista con valores>.
- Tope de `dt`: 50 ms. <Temporizadores acumulados con `dt`, no `setInterval`.>
- [condicional] Archivos auxiliares portados: `lib/games/<id>/<levels>.ts`.

### Registro

\`\`\`ts
<id>: {
create: create<Nombre>Engine,
controls: [<{ keys: [...], label: "..." }>],
hasLives: <true|false>,
},
\`\`\`

### Teclado

| Tecla    | Acción   | `preventDefault`                     |
| -------- | -------- | ------------------------------------ |
| `<code>` | <acción> | Sí, mientras el motor está en marcha |

Los eventos se ignoran (sin `preventDefault`) si el motor está en pausa, destruido, en `gameover` o si `event.target` es `input`, `textarea`, `select` o `contenteditable`.

### Mapeo a `GameStats`

| Valor   | Origen en el juego   | Cuándo cambia |
| ------- | -------------------- | ------------- |
| `score` | <…>                  | <…>           |
| `lives` | <… / `0`, sin vidas> | <…>           |
| `level` | <… / siempre `1`>    | <…>           |

`onGameOver(score)` se emite una vez cuando <condición de derrota> <y cuando <condición de victoria final>>.

---

## Mapa de rutas y archivos

| Ruta                 | Archivo                          | Cambio                                                 |
| -------------------- | -------------------------------- | ------------------------------------------------------ |
| `/juegos/<id>/jugar` | `app/juegos/[id]/jugar/page.tsx` | Sin cambios: `generateStaticParams` ya recorre `GAMES` |
| `/juegos/<id>`       | `app/juegos/[id]/page.tsx`       | Sin cambios                                            |
| `/salon`             | `app/salon/page.tsx`             | Sin cambios: añade la pestaña sola                     |

Archivos nuevos:

- `lib/games/<id>/engine.ts` — port del juego.
- [condicional] `lib/games/<id>/<aux>.ts`, `public/games/<id>/…`, `supabase/migrations/<timestamp>_add-<id>.sql`.

Archivos modificados:

- `lib/data.ts` — <entrada nueva | entrada existente sin cambios de id>.
- `lib/games/registry.ts` — registro de `<id>`.
- [condicional, paso 0] `lib/games/types.ts`, `components/game-player.tsx`.

Sin cambios: `components/game-canvas.tsx`, `app/juegos/[id]/jugar/actions.ts`, `lib/leaderboard.ts`, `lib/leaderboard-rules.ts`, `references/`.

---

## Plan de implementación

Antes de empezar: leer en `node_modules/next/dist/docs/01-app/` lo que haga falta para los archivos que se tocan y respetar los avisos de deprecación. Tomar como plantilla el bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts`.

0. [condicional] **Preparar la plataforma.** `GameDefinition` en `lib/games/types.ts`; `GAME_ENGINES` con Asteroids migrado; `GamePlayer` pinta los controles desde el registro y oculta Vidas con `hasLives: false`. Verificar: Asteroids se ve y se juega igual que antes; `/juegos/rocas/jugar` sigue simulado; `npx tsc --noEmit` pasa.
1. **Catálogo.** <Añadir | ajustar> la entrada `<id>` en `GAMES`. [condicional] `npm run db:new -- add-<id>`, escribir el `insert` y `npm run db:push`. Verificar: la ficha `/juegos/<id>` se muestra con "SÉ EL PRIMERO EN JUGAR"; `select * from public.games where id = '<id>'` devuelve una fila; `/juegos/<id>/jugar` funciona con la simulación.
2. **Port del motor.** Crear `lib/games/<id>/engine.ts` según el modelo de datos: clases tipadas, estado en el cierre, listeners en `start` y retirados en `destroy`, `pause`/`resume`/`restart`, `onStats` al cambiar, `onGameOver` al terminar. Quitar el HUD y los overlays del canvas que se sustituyen. Verificar: `npx tsc --noEmit` pasa sin `any`.
3. **Registro y controles.** Registrar `<id>` en `GAME_ENGINES` con sus `controls` y `hasLives`. Verificar: en `/juegos/<id>/jugar` se juega con teclado, el canvas llena el CRT sin deformarse y la línea de controles es la del juego.
4. **HUD, pausa y fin.** Comprobar que Puntuación, <Vidas> y Nivel cambian con el juego; PAUSA congela todo; FIN pausa y abre el modal; <condición de fin> abre el modal sola; "JUGAR DE NUEVO" empieza una partida nueva.
5. **Guardado y ranking.** Jugar, guardar con iniciales y verificar la fila en `public.scores` con `game_id = '<id>'`, en `/salon` (pestaña `<TÍTULO>`) y en `/juegos/<id>` sin reiniciar el servidor.
6. [condicional] **Assets y sonido.** Copiar a `public/games/<id>/`, cargar en `start()`, liberar en `destroy`. Verificar: sin errores 404 en la consola; nada suena tras SALIR.

---

## Criterios de aceptación

- [ ] `npm run build` termina sin errores de TypeScript ni de Next.
- [ ] `npm run lint` termina sin errores.
- [ ] [condicional] Asteroids se ve y se juega exactamente igual que antes del paso 0.
- [ ] `/juegos/<id>` muestra la ficha con portada `<cover-*>`, categoría `<CAT>` y botón JUGAR `<color>`.
- [ ] En `/juegos/<id>/jugar` el canvas ocupa el CRT completo con proporción 4:3 y se juega con <teclas>.
- [ ] La mecánica coincide con el original: <criterios concretos con números de la referencia>.
- [ ] El canvas no dibuja <HUD y overlays eliminados>; sí dibuja <indicadores que se quedan>.
- [ ] El HUD de la plataforma refleja en todo momento la puntuación, <las vidas (`♥` por vida) |> y el nivel reales. [condicional] La stat Vidas no aparece.
- [ ] Bajo el CRT aparece la línea de controles de `<id>`: <texto>.
- [ ] PAUSA congela el juego y muestra "EN PAUSA"; REANUDAR continúa sin saltos <ni caídas de pieza acumuladas>.
- [ ] FIN abre el modal con la puntuación actual y el juego queda detenido detrás.
- [ ] <Condición de fin> abre el modal "FIN DEL JUEGO" con la puntuación final, sin pulsar nada.
- [ ] "JUGAR DE NUEVO" empieza una partida nueva: puntuación 0, <vidas>, nivel 1.
- [ ] [condicional] `public.games` tiene una fila `<id>` y sus `id` siguen coincidiendo uno a uno con los de `GAMES`.
- [ ] "GUARDAR PUNTUACIÓN" inserta `{ game_id: "<id>", name, score }` en `public.scores` y la puntuación aparece en `/salon` y en `/juegos/<id>` en la siguiente navegación, también en `npm run start`.
- [ ] Guardar una puntuación de `<id>` no invalida el ranking de otros juegos (solo `leaderboard-<id>`).
- [ ] Mientras se juega, <teclas> no hacen scroll de la página.
- [ ] Escribir en el campo de iniciales del modal (incluido Espacio) no mueve el juego.
- [ ] Al pulsar SALIR o navegar a otra ruta no quedan listeners de teclado ni bucles de `requestAnimationFrame` activos.
- [ ] En `npm run dev` (Strict Mode, doble montaje) solo corre un bucle: el juego no va al doble de velocidad ni una pulsación cuenta dos veces.
- [ ] El resto de juegos (motor y simulados) siguen sin cambios visibles.
- [ ] `lib/games/<id>/engine.ts` no accede a `window` ni `document` a nivel de módulo y no contiene `any`.
- [ ] No existe ningún archivo `.jsx` / `.js` nuevo en `app/`, `components/` ni `lib/`.

---

## Decisiones

- **Sí:** <entrada nueva | reemplazar `<id-simulado>`>. <Motivo; decisión del usuario.>
- **Sí:** port 1:1 de mecánica y estética. Los cambios van en otro spec.
- **Sí:** HUD y modal de la plataforma; se quitan el HUD y los overlays del canvas. Evita información duplicada y reutiliza el guardado de SPEC 06.
- **Sí:** `onStats` solo cuando cambian los valores. Evita un render de React por frame.
- **Sí:** pausa solo con el botón del HUD; se quitan las teclas de pausa del original.
- **Sí:** `submitScore` y el leaderboard de SPEC 06 sin cambios.
- [condicional] **Sí:** preparar la plataforma con `GameDefinition` antes del juego. Quita lo fijo de Asteroids y sirve para los próximos juegos.
- [condicional] **No:** ratón / sonido / portada nueva. <Motivo.>
- <Decisiones propias del juego: encaje del canvas, victoria como fin de partida, etc.>

---

## Riesgos

| Riesgo                                                                | Mitigación                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Strict Mode monta el efecto dos veces y deja dos bucles o listeners   | `destroy` idempotente que cancela el rAF y quita listeners; criterio específico en `npm run dev`. |
| Flechas y Espacio hacen scroll o pulsan el botón enfocado             | `preventDefault` en las teclas de control mientras el motor corre.                                |
| Teclas "pegadas" al pausar o abrir el modal                           | `pause` vacía `keys` y `justPressed`.                                                             |
| Salto de `dt` o caídas acumuladas al reanudar                         | `resume` pone `lastTime = null`; tope de 50 ms; temporizadores con `dt`.                          |
| Escribir iniciales en el modal mueve el juego                         | Ignorar eventos con `target` editable y motor pausado o en `gameover`.                            |
| `onStats` por frame provoca re-renders                                | Emitir solo al cambiar `score`, `lives` o `level`.                                                |
| [condicional] Falta la fila en `public.games` y el guardado falla     | Migración en el paso 1 y verificación con `select` antes de seguir.                               |
| [condicional] Puntuaciones de la entrada simulada pasan al juego real | Aceptado por el usuario / limpiar a mano en Supabase fuera de este spec.                          |
| [condicional] Assets que no cargan o sonido bloqueado por autoplay    | Carga en `start()` con estado "CARGANDO"; primer sonido tras una tecla.                           |
| <Riesgos propios de la mecánica>                                      | <…>                                                                                               |

---

## Qué **no** entra en este spec

- <Lista repetida de "Fuera de alcance".>

Cada uno de ellos, si se aborda, va en su propio spec.
```
