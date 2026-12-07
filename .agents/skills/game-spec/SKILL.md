---
name: game-spec
description: Diseña el spec para añadir un juego jugable al Arcade Vault (motor TypeScript dentro del reproductor + leaderboard en Supabase), partiendo de un juego de references/started-games/ o de una idea nueva. Úsala antes de portar o crear un juego; solo genera el spec, la implementación va con /spec-impl.
disable-model-invocation: true
argument-hint: "<carpeta de references/started-games o idea del juego>"
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion, Bash(ls:*), Bash(cat:*), Bash(date:*), Bash(wc:*), Bash(grep:*)
---

# /game-spec — Spec para añadir un juego jugable con leaderboard

## Contexto de sesión

Fecha de hoy (úsala en la cabecera del spec, nunca la inventes):
!`date +%F`

Specs existentes:
!`ls specs/ 2>/dev/null || echo "No existe specs/"`

Juegos de referencia disponibles:
!`ls references/started-games/ 2>/dev/null || echo "No hay references/started-games/"`

Motores registrados (`lib/games/registry.ts`):
!`grep -nE '^\s+[a-z0-9-"]+:\s' lib/games/registry.ts 2>/dev/null || echo "No existe lib/games/registry.ts"`

Ids del catálogo (`lib/data.ts`):
!`grep -nE '^\s+id: "' lib/data.ts 2>/dev/null || echo "No existe lib/data.ts"`

Skill `/spec` de referencia:
!`ls .agents/skills/spec/ 2>/dev/null || echo "No existe .agents/skills/spec/"`

Migraciones:
!`ls supabase/migrations/ 2>/dev/null || echo "No hay migraciones"`

---

Esta skill produce **un solo archivo**: `specs/NN-<id>-jugable.md`. Describe cómo convertir un juego en un juego real del Vault, con su motor en el reproductor, el HUD y el modal de la plataforma y sus puntuaciones en Supabase. Es el mismo recorrido que hicieron SPEC 05 (Asteroids jugable) y SPEC 06 (leaderboard), aplicado a un juego nuevo. **No escribas código.**

Archivos de apoyo en el directorio de esta skill:

- `template.md`: estructura del spec de juego, ya prellenada con lo que se repite en todos.
- `integration.md`: todos los puntos de integración de la plataforma, el contrato del motor y el paso 0 "Preparar la plataforma".

Referencia obligatoria fuera de este directorio: la skill `/spec` (`.agents/skills/spec/SKILL.md` y `.agents/skills/spec/template.md`). Define el método spec-driven del repo: cómo preguntar, cuándo dejar de preguntar, cómo escribir cada sección, cómo numerar y guardar el archivo y qué reglas no se rompen. `/game-spec` es una especialización de `/spec` para juegos: todo lo que esta skill no concreta se hace como dice `/spec`, y si hay conflicto manda lo específico de esta skill (nombre del archivo, plantilla de juego y puntos de integración).

Responde siempre en el idioma del prompt inicial. Los specs del repo están en español: el spec generado también.

## Fase 1 — Contexto

Lee, en este orden:

1. `CLAUDE.md`.
2. **La skill `/spec`**: `.agents/skills/spec/SKILL.md` completo y `.agents/skills/spec/template.md`. Léelas enteras antes de seguir; son las reglas generales de cualquier spec del repo (fases, preguntas, redacción de secciones, criterios verificables, decisiones, guardado y `specs/.spec-config.yml`). Si no existen, avisa al usuario y sigue solo con esta skill.
3. `specs/05-asteroids-jugable.md` y `specs/06-leaderboard-supabase.md`. Son el modelo canónico de un spec de juego: copia su vocabulario, sus títulos de sección y su forma de escribir criterios y riesgos.
4. `integration.md` y `template.md` de esta skill.
5. `lib/games/types.ts`, `lib/games/registry.ts`, `components/game-player.tsx` y `components/game-canvas.tsx`.
6. El bloque `// ── Motor ──` de `lib/games/asteroids/engine.ts` (ciclo de vida, teclado y eventos). Es la plantilla del motor.
7. La migración más reciente de `supabase/migrations/` que contenga `insert into public.games`.

Si `$ARGUMENTS` está vacío, pregunta: "¿Qué juego quieres añadir? Indica una carpeta de `references/started-games/` o describe la idea en una frase."

## Fase 2 — Origen del juego

**Con referencia** (`$ARGUMENTS` es o nombra una carpeta de `references/started-games/`):

Lee `README.md`, `CLAUDE.md`, sus `specs/` si existen, `game.js` completo y los archivos auxiliares (`levels.js`, `style.css`, `index.html`, `assets/`). Construye un inventario y muéstralo al usuario en una tabla corta antes de preguntar:

- Tamaño del canvas y proporción (¿es 4:3?).
- Clases, constantes y estados (`playing`, `paused`, `gameover`, victoria…).
- Teclas y ratón, incluidas las de pausa, reinicio o selección de nivel.
- HUD dibujado en canvas (puntuación, vidas, nivel, otros indicadores).
- Overlays (pausa, game over, victoria, menús).
- Puntuación: cómo se suma y si puede superar 10.000.000 (límite de `scores`).
- Vidas y niveles: si existen y cómo cambian.
- Condiciones de fin: derrota y victoria final.
- Assets: sprites, sonidos y fuentes; cómo se cargan.
- Globals y listeners en `window` / `document`, y todo lo que se ejecute al cargar el script.

**Sin referencia:** diseña con el usuario un juego **original**. El género y las mecánicas son libres. No copies el nombre, los personajes, el arte, la música ni los niveles de un juego comercial concreto. Pide la mecánica central en una frase; si no cabe, propone recortar.

## Fase 3 — Detección de la plataforma

Comprueba con Grep si la plataforma sigue teniendo cosas fijas de Asteroids:

| Comprobación              | Pendiente si…                                                                  |
| ------------------------- | ------------------------------------------------------------------------------ |
| Controles escritos a mano | `components/game-player.tsx` contiene `ROTAR` o `PROPULSAR`                    |
| Registro sin metadatos    | `lib/games/registry.ts` no define `GameDefinition` (solo guarda la función)    |
| HUD de vidas fijo         | `components/game-player.tsx` no tiene `hasLives` y siempre pinta la stat Vidas |

Si alguna está pendiente, el spec generado **empieza con el paso 0 "Preparar la plataforma"**, copiado de `integration.md` y adaptado a lo que falte. Si ya está hecho, no lo añadas y usa la forma `GameDefinition` en el registro.

Si el juego necesita algo que la plataforma no ofrece y no está en el paso 0 (por ejemplo ratón, un HUD con otra estadística o un canvas que no es 4:3), díselo al usuario y decidid juntos si entra como un paso más del spec o va a otro spec.

## Fase 4 — Preguntas

Haz las preguntas en bloques de 3 a 5 con `AskUserQuestion`, con 2–4 opciones concretas, tu recomendación primero y marcada. No preguntes lo que ya responde la referencia o el código. Cubre:

**Catálogo**

- Si hay en `GAMES` una entrada **simulada** parecida (sin motor en el registro; p. ej. un juego de bloques que caen ↔ `caida`, un rompe-bloques ↔ `bloque-buster`, asteroides ↔ `rocas`), pregunta **siempre**:
  - _Entrada nueva:_ `id` nuevo, conviven las dos y hace falta una migración que inserte la fila en `public.games`.
  - _Reemplazar la simulada:_ se mantiene el `id` y la fila de `public.games` (sin migración); las puntuaciones que ya tenga ese `id` pasan a ser del juego real. Avisa de esto último.
- `id` (`^[a-z0-9-]{1,40}$`), `title` (≤ 40 caracteres), `short`, `long`, `cat` (`ARCADE` | `PUZZLE` | `SHOOTER` | `VERSUS`), `color` (`cyan` | `magenta` | `yellow` | `green`), portada (`cover-*` existente en `app/globals.css`, o una nueva diseñada con `/frontend-design`) y posición en `GAMES` (la primera aparece primero en la Home y es la pestaña por defecto del Salón).
- Propón tú los textos `short` y `long` en el tono de las entradas existentes; el usuario los acepta o los cambia.

**Fidelidad y canvas**

- Port 1:1 o con cambios. Recomienda 1:1: los cambios de mecánica o estética van a otro spec.
- Qué HUD y overlays del canvas se eliminan (los que duplican el HUD y el modal de la plataforma) y qué indicadores propios del juego se quedan (como el `3x` de Asteroids, o la pieza siguiente en uno de bloques).
- Si el canvas no es 800×600 / 4:3: cómo encaja en `.crt-screen` (canvas interno de 800×600 con el tablero centrado y el resto de fondo, o cambiar la proporción del CRT solo para ese juego). Recomienda la primera.

**Estadísticas y fin de partida**

- Mapeo a `GameStats`: qué es `score`, `lives` (o "sin vidas" → `hasLives: false`) y `level` (o "sin niveles" → siempre `1`).
- Cuándo se emite `onGameOver`: al perder la última vida, al llenarse el tablero, **y también en la victoria final** si el juego la tiene. El modal de la plataforma es el mismo en los dos casos.

**Teclado y entrada**

- Teclas de control y cuáles llevan `preventDefault` (siempre flechas y Espacio).
- Las teclas de pausa, reinicio o selección de nivel del original se quitan: la pausa es del botón del HUD y el reinicio de "JUGAR DE NUEVO". Confírmalo.
- Ratón: dentro o fuera de alcance. Si entra, los listeners van sobre el canvas y con coordenadas escaladas (el canvas se muestra a otro tamaño que su resolución interna).

**Assets y sonido** (solo si la referencia los tiene)

- Sprites y sonidos se copian a `public/games/<id>/` y se cargan en `start()`, nunca al importar el módulo.
- Sonido: incluido o fuera de alcance. Si entra: respeta la política de autoplay (el primer sonido tras una tecla), silencio en pausa y nada sonando tras `destroy`.

Para de preguntar cuando puedas responder sin suponer nada:

1. ¿Qué archivos aparecen o cambian?
2. ¿Cuál es el primer paso ejecutable y cuál el último?
3. ¿Cómo se verifica que el juego está integrado (jugable, HUD, modal, guardado y ranking)?

Si alguna pregunta abre otro frente (multijugador, controles táctiles, sonido nuevo, editor de niveles), propón dejarla en "Fuera de alcance".

## Fase 5 — Redacción y guardado

Antes de escribir el archivo, repasa las fases 3 y 4 de `.agents/skills/spec/SKILL.md` y las reglas globales de `.agents/skills/spec/template.md` y aplícalas a este spec: objetivo en una sola frase, alcance con "Dentro" y "Fuera" explícitos, pasos que dejan el sistema funcional, criterios booleanos y verificables, decisiones con su motivo, sin TODOs y sin código largo.

1. Rellena `template.md` de esta skill con las respuestas. Si tienes todo, escribe el spec completo de una vez. Ve sección por sección solo si falta información, con el mismo modo de confirmación que describe `/spec`.
2. Número: el más alto de `specs/` + 1, con dos dígitos. Nombre: `specs/NN-<id>-jugable.md`. Si el archivo ya existe, pregunta.
3. Cabecera: `**Estado:** Borrador`, la fecha del contexto de sesión y `**Depende de:**` con SPEC 05 y SPEC 06 (y SPEC 01 y 02 si se toca la Home o el modal). Comprueba que cada spec citado existe.
4. Plan de implementación: los pasos de `template.md` en ese orden. Quita los que no apliquen (paso 0 si la plataforma ya es genérica, migración si es un reemplazo, assets si no hay) y renumera.
5. Criterios de aceptación: todos los comunes de `template.md` más los propios de la mecánica, con números concretos sacados de la referencia (puntos por acción, velocidades, número de niveles…).
6. Si no existe `specs/.spec-config.yml`, créalo con el contenido por defecto que indica la fase 4 de `.agents/skills/spec/SKILL.md`. Si existe, no lo toques.
7. Confirma al usuario:
   - Ruta del spec creado.
   - Si incluye el paso 0 y si incluye migración.
   - Recordatorio: está en `Borrador`; pásalo a `Aprobado` tras releerlo.
   - Siguiente paso: `/spec-impl NN-<id>-jugable`.
   - **Para aquí.** No propongas implementarlo.

## Reglas

- Las "Hard rules" de `.agents/skills/spec/SKILL.md` también se aplican aquí.
- **No escribas código** ni toques archivos fuera de `specs/`.
- **No inventes mecánicas** que la referencia no tiene. Si el usuario quiere añadirlas, van a "Decisiones" de forma explícita o a otro spec.
- **No supongas decisiones**: catálogo (nuevo o reemplazo), fidelidad y fin de partida siempre se preguntan.
- **Un juego por spec.** Si piden dos, propone dos specs.
- Todo lo que salga en la conversación y no entre va a "Fuera de alcance" y a "Qué **no** entra en este spec".
- Los nombres son reales: `lib/games/<id>/engine.ts`, `create<Nombre>Engine`, `supabase/migrations/<timestamp>_add-<id>.sql`.
