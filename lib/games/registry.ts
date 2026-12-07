import { createAsteroidsEngine } from "@/lib/games/asteroids/engine";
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
};
