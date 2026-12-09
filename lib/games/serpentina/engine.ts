import type { CreateGameEngine, GameEngine, GameEngineEvents } from "@/lib/games/types";

// ── Constantes ────────────────────────────────────────────────────────────────
const W = 800;
const H = 600;
const CELL = 25;
const COLS = 32; // 32 × 25 = 800
const ROWS = 24; // 24 × 25 = 600

const INITIAL_LENGTH = 3;
const START_HEAD = { x: 16, y: 12 };

const INITIAL_STEP_MS = 120;
const STEP_DECREMENT_MS = 2;
const MIN_STEP_MS = 60;
const POINTS_PER_FOOD = 10;
const MAX_QUEUED_TURNS = 2;

const MAX_DT_MS = 50;

// Aspecto (tokens de app/globals.css)
const BG = "#0a0a18";
const GRID = "rgba(0, 255, 136, 0.06)";
const GREEN = "#00ff88";
const HEAD = "#b8ffdc";
const MAGENTA = "#ff006e";
const TEXT = "#e8e8f0";
const GAP = 2; // separación entre celdas de la serpiente
const FONT = "700 22px 'Courier New', Courier, monospace";
const READY_TEXT = "PULSA UNA FLECHA";

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Ctx = CanvasRenderingContext2D;
type Cell = { x: number; y: number };
type Dir = "up" | "down" | "left" | "right";
type GameState = "ready" | "playing" | "gameover" | "win";

const DIR_VECTORS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

// ── Funciones puras ───────────────────────────────────────────────────────────
function isOpposite(a: Dir, b: Dir): boolean {
  const va = DIR_VECTORS[a];
  const vb = DIR_VECTORS[b];
  return va.dx === -vb.dx && va.dy === -vb.dy;
}

function initialSnake(): Cell[] {
  const snake: Cell[] = [];
  for (let i = 0; i < INITIAL_LENGTH; i++) snake.push({ x: START_HEAD.x - i, y: START_HEAD.y });
  return snake;
}

/** Celda libre al azar entre la lista de libres; `null` si el tablero está lleno. */
function randomFreeCell(snake: Cell[], cols: number, rows: number): Cell | null {
  const occupied = new Set<number>();
  for (const c of snake) occupied.add(c.y * cols + c.x);
  const free: number[] = [];
  for (let i = 0; i < cols * rows; i++) if (!occupied.has(i)) free.push(i);
  if (free.length === 0) return null;
  const idx = free[Math.floor(Math.random() * free.length)];
  return { x: idx % cols, y: Math.floor(idx / cols) };
}

// ── Dibujo ────────────────────────────────────────────────────────────────────
function drawBoard(ctx: Ctx) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) {
    ctx.moveTo(c * CELL + 0.5, 0);
    ctx.lineTo(c * CELL + 0.5, H);
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.moveTo(0, r * CELL + 0.5);
    ctx.lineTo(W, r * CELL + 0.5);
  }
  ctx.stroke();
}

function drawSnake(ctx: Ctx, snake: Cell[]) {
  ctx.save();
  ctx.shadowColor = GREEN;
  ctx.shadowBlur = 10;
  for (let i = snake.length - 1; i >= 0; i--) {
    const c = snake[i];
    ctx.fillStyle = i === 0 ? HEAD : GREEN;
    ctx.fillRect(c.x * CELL + GAP, c.y * CELL + GAP, CELL - GAP * 2, CELL - GAP * 2);
  }
  ctx.restore();
}

/** Núcleo magenta con brillo que pulsa con el tiempo `t` (ms). */
function drawFood(ctx: Ctx, food: Cell, t: number) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 180);
  const cx = food.x * CELL + CELL / 2;
  const cy = food.y * CELL + CELL / 2;
  ctx.save();
  ctx.shadowColor = MAGENTA;
  ctx.shadowBlur = 8 + pulse * 14;
  ctx.fillStyle = MAGENTA;
  ctx.beginPath();
  ctx.arc(cx, cy, CELL / 2 - 4 + pulse * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd6e8";
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawReadyText(ctx: Ctx) {
  ctx.save();
  ctx.font = FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = TEXT;
  ctx.shadowColor = GREEN;
  ctx.shadowBlur = 8;
  ctx.fillText(READY_TEXT, W / 2, H / 2 + CELL * 3);
  ctx.restore();
}

// ── Teclado ───────────────────────────────────────────────────────────────────
// Teclas que harían scroll o pulsarían el botón enfocado del HUD. WASD no lo necesita.
const CONTROL_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"]);
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
};
const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (target.isContentEditable || EDITABLE_TAGS.has(target.tagName))
  );
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export const createSerpentinaEngine: CreateGameEngine = (
  canvas: HTMLCanvasElement,
  events: GameEngineEvents,
): GameEngine => {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Serpentina: canvas 2D no disponible");
  const ctx: Ctx = maybeCtx;

  // ── Estado del juego ──
  let snake: Cell[] = initialSnake();
  let dir: Dir = "right";
  let turnQueue: Dir[] = [];
  let food: Cell | null = randomFreeCell(snake, COLS, ROWS);
  let score = 0;
  let stepMs = INITIAL_STEP_MS;
  let stepAcc = 0;
  let state: GameState = "ready";
  let clock = 0; // ms de juego, para el pulso del núcleo

  // ── Ciclo de vida ──
  let started = false;
  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let gameOverEmitted = false;
  let lastStats: string | null = null;

  function initGame() {
    snake = initialSnake();
    dir = "right";
    turnQueue = [];
    food = randomFreeCell(snake, COLS, ROWS);
    score = 0;
    stepMs = INITIAL_STEP_MS;
    stepAcc = 0;
    state = "ready";
    gameOverEmitted = false;
  }

  // ── Reglas ──
  /** Encola un giro si cabe y no es opuesto ni igual a la última dirección encolada. */
  function enqueueTurn(next: Dir): boolean {
    if (turnQueue.length >= MAX_QUEUED_TURNS) return false;
    const last = turnQueue.length > 0 ? turnQueue[turnQueue.length - 1] : dir;
    if (next === last || isOpposite(next, last)) return false;
    turnQueue.push(next);
    return true;
  }

  function step() {
    const queued = turnQueue.shift();
    if (queued) dir = queued;

    const v = DIR_VECTORS[dir];
    const head: Cell = { x: snake[0].x + v.dx, y: snake[0].y + v.dy };

    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
      state = "gameover";
      return;
    }

    const eats = food !== null && head.x === food.x && head.y === food.y;
    // Sin bocado, la última celda de la cola se mueve a la vez: no cuenta como choque.
    const body = eats ? snake : snake.slice(0, -1);
    if (body.some((c) => c.x === head.x && c.y === head.y)) {
      state = "gameover";
      return;
    }

    snake.unshift(head);
    if (eats) {
      score += POINTS_PER_FOOD;
      stepMs = Math.max(MIN_STEP_MS, stepMs - STEP_DECREMENT_MS);
      food = randomFreeCell(snake, COLS, ROWS);
      if (food === null) state = "win";
    } else {
      snake.pop();
    }
  }

  // ── Update ──
  // dt en ms. Los pasos se acumulan con dt: la pausa los congela. Como mucho un paso por frame.
  function update(dt: number) {
    if (state === "gameover" || state === "win") return;
    clock += dt;
    if (state !== "playing") return;
    stepAcc += dt;
    if (stepAcc >= stepMs) {
      stepAcc -= stepMs;
      step();
    }
  }

  // ── Draw ──
  function draw() {
    drawBoard(ctx);
    if (food) drawFood(ctx, food, clock);
    drawSnake(ctx, snake);
    if (state === "ready") drawReadyText(ctx);
  }

  // ── Eventos hacia React ──
  function emitStats(force = false) {
    const key = `${score}|0|1`;
    if (!force && key === lastStats) return;
    lastStats = key;
    events.onStats({ score, lives: 0, level: 1 });
  }

  function emitGameOver() {
    if ((state !== "gameover" && state !== "win") || gameOverEmitted) return;
    gameOverEmitted = true;
    events.onGameOver(score);
  }

  // ── Loop principal ──
  function loop(ts: number) {
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT_MS);
    lastTime = ts;
    update(dt);
    // Al terminar no se vuelve a dibujar: queda el último frame, sin velo ni texto.
    if (state !== "gameover" && state !== "win") draw();
    emitStats();
    emitGameOver();
    rafId = requestAnimationFrame(loop);
  }

  // ── Listeners ──
  function ignoresInput(e: KeyboardEvent): boolean {
    return (
      !started ||
      paused ||
      destroyed ||
      state === "gameover" ||
      state === "win" ||
      isEditable(e.target)
    );
  }

  function onKeyDown(e: KeyboardEvent) {
    if (ignoresInput(e)) return;
    if (CONTROL_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    const next = KEY_DIRS[e.code];
    if (!next) return;
    if (state === "ready") {
      // ← es opuesto a la dirección inicial y no arranca; → arranca sin encolar.
      if (isOpposite(next, dir)) return;
      if (next !== dir) enqueueTurn(next);
      state = "playing";
      stepAcc = 0;
      return;
    }
    enqueueTurn(next);
  }

  function schedule() {
    if (rafId === null) rafId = requestAnimationFrame(loop);
  }

  function unschedule() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  return {
    start() {
      if (started || destroyed) return;
      started = true;
      window.addEventListener("keydown", onKeyDown);
      emitStats(true);
      lastTime = null;
      draw();
      schedule();
    },

    pause() {
      if (!started || paused || destroyed) return;
      paused = true;
      turnQueue = [];
      unschedule();
    },

    resume() {
      if (!started || !paused || destroyed) return;
      paused = false;
      lastTime = null;
      schedule();
    },

    restart() {
      if (destroyed) return;
      initGame();
      emitStats(true);
      if (started) draw();
      if (started && paused) {
        paused = false;
        lastTime = null;
        schedule();
      }
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      unschedule();
      window.removeEventListener("keydown", onKeyDown);
    },
  };
};
