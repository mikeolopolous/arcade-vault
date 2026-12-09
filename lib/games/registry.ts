import { createAsteroidsEngine } from "@/lib/games/asteroids/engine";
import { createBloqueBusterEngine } from "@/lib/games/bloque-buster/engine";
import { createCaidaEngine } from "@/lib/games/caida/engine";
import { createSerpentinaEngine } from "@/lib/games/serpentina/engine";
import type { GameDefinition } from "@/lib/games/types";

// id del juego (lib/data.ts) → motor real. Los juegos sin motor usan la simulación.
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
  "bloque-buster": {
    create: createBloqueBusterEngine,
    controls: [{ keys: ["←", "→", "RATÓN"], label: "MOVER" }],
    hasLives: true,
  },
  serpentina: {
    create: createSerpentinaEngine,
    controls: [{ keys: ["←", "↑", "↓", "→", "WASD"], label: "MOVER" }],
    hasLives: false,
  },
};
