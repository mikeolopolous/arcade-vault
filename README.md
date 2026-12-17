## Arcade Vault

Es una plataforma para jugar online y competir por la mayor cantidad de puntos.

- **Juegos jugables:** Asteroids, Caída, Bloque Buster y Serpentina. El resto del catálogo usa una simulación.
- **Salón de la fama:** rankings reales por juego, guardados en Supabase.
- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Supabase y Resend.

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # rellena las variables
npm run dev                  # http://localhost:3000
```

Variables de entorno (ver `.env.example`):

| Variable                               | Uso                                             |
| -------------------------------------- | ----------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | URL del proyecto de Supabase. Obligatoria.      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable (`sb_publishable_…`).          |
| `SUPABASE_DB_PASSWORD`                 | Contraseña de la base de datos, para `db:push`. |
| `RESEND_API_KEY`                       | Envío del formulario de contacto.               |
| `CONTACT_TO_EMAIL`                     | Destinatario del formulario de contacto.        |
| `CONTACT_FROM_EMAIL`                   | Remitente del formulario de contacto.           |

## Comandos

```bash
npm run dev      # servidor de desarrollo (Turbopack)
npm run build    # build de producción
npm run start    # servir el build
npm run lint     # ESLint (flat config en eslint.config.mjs)
npm run format   # Prettier sobre todo el repo
npx tsc --noEmit # verificación de tipos

npm run db:new -- <nombre> # crea una migración en supabase/migrations/
npm run db:push            # aplica las migraciones al proyecto remoto
npm run db:types           # regenera lib/supabase/database.types.ts
```

No hay framework de tests configurado todavía.

## Estructura

```
app/            rutas (App Router): home, biblioteca, juegos/[id], salon, acerca, acceso
components/     componentes de interfaz, reproductor y canvas de juego
lib/data.ts     catálogo de juegos (GAMES)
lib/games/      motores de juego (uno por carpeta) y su registro
lib/supabase/   clientes de Supabase y tipos generados
supabase/       migraciones SQL
specs/          specs del proyecto (01–09)
references/     material de consulta: plantillas de diseño y juegos de origen
```

## Usa Spec Driven Design

Cada funcionalidad empieza con un spec en `specs/` y se implementa después en su propia rama:

1. `/spec <descripción>` crea `specs/NN-slug.md` en estado `Borrador`.
2. Tras revisarlo, se pasa a `Aprobado`.
3. `/spec-impl NN-slug` crea la rama `spec-NN-slug` e implementa paso a paso.
4. Al terminar, el spec pasa a `Implementado` y se abre un PR a `master`.

Para añadir un juego jugable con leaderboard: `/game-spec <carpeta de references/started-games o idea>`.

Siguiendo las buenas prácticas recomendadas aquí:
https://github.com/Klerith/fernando-skills

## Skills usadas

```bash
npx skills@latest add Klerith/fernando-skills
```

- `spec` y `spec-impl`: de `Klerith/fernando-skills` (versión fijada en `skills-lock.json`).
- `game-spec`: propia de este repo, en `.agents/skills/game-spec/`.

Las guías para Claude Code están en `CLAUDE.md`.
