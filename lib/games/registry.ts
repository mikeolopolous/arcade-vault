import { createAsteroidsEngine } from "@/lib/games/asteroids/engine";
import type { CreateGameEngine } from "@/lib/games/types";

// id del juego (lib/data.ts) → motor real. Los juegos sin motor usan la simulación.
export const GAME_ENGINES: Partial<Record<string, CreateGameEngine>> = {
  asteroids: createAsteroidsEngine,
};
