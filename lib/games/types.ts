// ===== Interfaz común de los motores de juego reales =====

export type GameStats = {
  score: number;
  lives: number;
  level: number;
};

export type GameEngineEvents = {
  /** Solo cuando cambia algún valor, nunca por frame. */
  onStats: (stats: GameStats) => void;
  /** Una vez, al perder la última vida. */
  onGameOver: (finalScore: number) => void;
};

export type GameEngine = {
  /** Arranca el loop (requestAnimationFrame) y los listeners de teclado. */
  start: () => void;
  /** Congela update y draw; suelta todas las teclas. */
  pause: () => void;
  /** Reanuda sin salto de dt. */
  resume: () => void;
  /** Partida nueva; emite onStats con los valores iniciales. */
  restart: () => void;
  /** Cancela el rAF y quita todos los listeners. Idempotente. */
  destroy: () => void;
};

export type CreateGameEngine = (canvas: HTMLCanvasElement, events: GameEngineEvents) => GameEngine;
