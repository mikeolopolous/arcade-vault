// ===== CAÍDA — port 1:1 de references/started-games/03-tetris/game.js =====
// Diferencias con el original (SPEC 07): sin panel HTML (SCORE / LEVEL los pinta la
// plataforma), sin overlay de PAUSA / GAME OVER (modal de la plataforma), sin tecla P
// ni selector de tema (solo la paleta oscura). SIGUIENTE y LÍNEAS se dibujan en el
// canvas, junto al tablero centrado en 800×600.
// El módulo no toca window ni document al importarse: todo ocurre en start().

import type { CreateGameEngine, GameEngine, GameEngineEvents } from "@/lib/games/types";

type Ctx = CanvasRenderingContext2D;
type Board = number[][]; // 0 = vacío, 1–8 = índice de color
type Shape = number[][];
type Piece = { type: number; shape: Shape; x: number; y: number };
type GameState = "playing" | "gameover";

// ── Constantes (sin cambios respecto al original) ─────────────────────────────
const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS: (string | null)[] = [
  null,
  "#4dd0e1", // I - cyan
  "#ffd54f", // O - yellow
  "#ba68c8", // T - purple
  "#81c784", // S - green
  "#e57373", // Z - red
  "#90caf9", // J - pale blue
  "#ffb74d", // L - orange
  "#9e9e9e", // N - tuerca (gris metálico)
];

const PIECES: (Shape | null)[] = [
  null,
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
  [
    [8, 8, 8],
    [8, 0, 8],
    [8, 8, 8],
  ], // N (tuerca)
];
const PIECE_TYPES = PIECES.length - 1; // 8

const LINE_SCORES = [0, 100, 300, 500, 800];
const KICKS = [0, -1, 1, -2, 2];
const INITIAL_DROP_MS = 1000;
const MIN_DROP_MS = 100;
const DROP_STEP_MS = 90;
const GHOST_ALPHA = 0.2;
const MAX_DT_MS = 50;

// ── Encaje en el canvas de 800×600 ────────────────────────────────────────────
const W = 800;
const H = 600;
const BOARD_X = 250; // tablero de 300×600 centrado
const BOARD_Y = 0;
const PANEL_X = 580; // columna SIGUIENTE / LÍNEAS
const PREVIEW_SIZE = 120; // vista previa de 4×4 bloques de 30 px
const PREVIEW_Y = 32;
const LINES_LABEL_Y = 190;
const LINES_VALUE_Y = 226;

// Paleta del tema oscuro de style.css (el original la leía con getComputedStyle).
const PAGE_BG = "#0f0f17";
const CANVAS_BG = "#1a1a25";
const BORDER = "#2a2a3a";
const GRID_LINE = "#22222e";
const LABEL = "#555570";
const VALUE = "#7aa2f7";
const HIGHLIGHT = "rgba(255,255,255,0.12)";

// ── Lógica pura ───────────────────────────────────────────────────────────────
function createBoard(): Board {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}

function randomPiece(): Piece {
  const type = Math.floor(Math.random() * PIECE_TYPES) + 1;
  const shape = (PIECES[type] as Shape).map((row) => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(board: Board, shape: Shape, ox: number, oy: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape: Shape): Shape {
  const rows = shape.length;
  const cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  return result;
}

// ── Dibujo ────────────────────────────────────────────────────────────────────
// (x, y) en celdas relativas al origen ya trasladado del contexto.
function drawBlock(ctx: Ctx, x: number, y: number, colorIndex: number, size: number, alpha = 1) {
  if (!colorIndex) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS[colorIndex] ?? "#fff";
  ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  ctx.fillStyle = HIGHLIGHT;
  ctx.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  ctx.globalAlpha = 1;
}

function drawGrid(ctx: Ctx) {
  ctx.strokeStyle = GRID_LINE;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function drawLabel(ctx: Ctx, text: string, y: number) {
  ctx.fillStyle = LABEL;
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text.split("").join(" "), PANEL_X, y); // letter-spacing del original
}

function drawPanelBox(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = CANVAS_BG;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

// ── Teclado ───────────────────────────────────────────────────────────────────
// Teclas que harían scroll o pulsarían el botón enfocado. X no lo necesita.
const CONTROL_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"]);
const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (target.isContentEditable || EDITABLE_TAGS.has(target.tagName))
  );
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export const createCaidaEngine: CreateGameEngine = (
  canvas: HTMLCanvasElement,
  events: GameEngineEvents,
): GameEngine => {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Caída: canvas 2D no disponible");
  const ctx: Ctx = maybeCtx;

  // ── Estado del juego ──
  let board: Board = createBoard();
  let current: Piece = randomPiece();
  let next: Piece = randomPiece();
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = INITIAL_DROP_MS;
  let dropAccum = 0;
  let state: GameState = "playing";

  // ── Ciclo de vida ──
  let started = false;
  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let gameOverEmitted = false;
  let lastStats: string | null = null;

  // ── Reglas (mismas funciones que el original) ──
  function tryRotate() {
    const rotated = rotateCW(current.shape);
    for (const kick of KICKS) {
      if (!collide(board, rotated, current.x + kick, current.y)) {
        current.shape = rotated;
        current.x += kick;
        return;
      }
    }
  }

  function merge() {
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        if (current.shape[r][c]) board[current.y + r][current.x + c] = current.shape[r][c];
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((v) => v !== 0)) {
        board.splice(r, 1);
        board.unshift(new Array<number>(COLS).fill(0));
        cleared++;
        r++;
      }
    }
    if (cleared) {
      lines += cleared;
      score += (LINE_SCORES[cleared] ?? 0) * level;
      level = Math.floor(lines / 10) + 1;
      dropInterval = Math.max(MIN_DROP_MS, INITIAL_DROP_MS - (level - 1) * DROP_STEP_MS);
    }
  }

  function ghostY(): number {
    let gy = current.y;
    while (!collide(board, current.shape, current.x, gy + 1)) gy++;
    return gy;
  }

  function spawn() {
    current = next;
    next = randomPiece();
    if (collide(board, current.shape, current.x, current.y)) {
      state = "gameover"; // endGame(): el modal lo abre la plataforma
    }
  }

  function lockPiece() {
    merge();
    clearLines();
    spawn();
  }

  function hardDrop() {
    const gy = ghostY();
    score += (gy - current.y) * 2;
    current.y = gy;
    lockPiece();
  }

  function softDrop() {
    if (!collide(board, current.shape, current.x, current.y + 1)) {
      current.y++;
      score += 1;
    } else {
      lockPiece();
    }
  }

  function initGame() {
    board = createBoard();
    score = 0;
    lines = 0;
    level = 1;
    state = "playing";
    gameOverEmitted = false;
    dropInterval = INITIAL_DROP_MS;
    dropAccum = 0;
    next = randomPiece();
    spawn();
  }

  // ── Update ──
  // dt en ms. La caída se acumula con dt: la pausa la congela.
  function update(dt: number) {
    if (state === "gameover") return;
    dropAccum += dt;
    if (dropAccum >= dropInterval) {
      dropAccum = 0;
      if (!collide(board, current.shape, current.x, current.y + 1)) {
        current.y++;
      } else {
        lockPiece();
      }
    }
  }

  // ── Draw ──
  function drawBoard() {
    drawPanelBox(ctx, BOARD_X - 1, BOARD_Y, COLS * BLOCK + 2, ROWS * BLOCK);
    ctx.save();
    ctx.translate(BOARD_X, BOARD_Y);
    drawGrid(ctx);

    // board
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) drawBlock(ctx, c, r, board[r][c], BLOCK);

    // ghost
    const gy = ghostY();
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        if (current.shape[r][c])
          drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, GHOST_ALPHA);

    // current piece
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
    ctx.restore();
  }

  // Columna derecha: SIGUIENTE (drawNext del original) y LÍNEAS.
  function drawPanel() {
    drawLabel(ctx, "SIGUIENTE", PREVIEW_Y - 10);
    drawPanelBox(ctx, PANEL_X, PREVIEW_Y, PREVIEW_SIZE, PREVIEW_SIZE);
    const shape = next.shape;
    const offX = Math.floor((4 - shape[0].length) / 2);
    const offY = Math.floor((4 - shape.length) / 2);
    ctx.save();
    ctx.translate(PANEL_X, PREVIEW_Y);
    for (let r = 0; r < shape.length; r++)
      for (let c = 0; c < shape[r].length; c++)
        drawBlock(ctx, offX + c, offY + r, shape[r][c], BLOCK);
    ctx.restore();

    drawLabel(ctx, "LÍNEAS", LINES_LABEL_Y);
    ctx.fillStyle = VALUE;
    ctx.font = "700 26px 'Courier New', Courier, monospace";
    ctx.textAlign = "left";
    ctx.fillText(String(lines), PANEL_X, LINES_VALUE_Y);
  }

  function draw() {
    ctx.fillStyle = PAGE_BG;
    ctx.fillRect(0, 0, W, H);
    drawBoard();
    drawPanel();
  }

  // ── Eventos hacia React ──
  function emitStats(force = false) {
    const key = `${score}|${level}`;
    if (!force && key === lastStats) return;
    lastStats = key;
    events.onStats({ score, lives: 0, level });
  }

  function emitGameOver() {
    if (state !== "gameover" || gameOverEmitted) return;
    gameOverEmitted = true;
    events.onGameOver(score);
  }

  // ── Loop principal ──
  function loop(ts: number) {
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT_MS);
    lastTime = ts;
    update(dt);
    // Como el original: al terminar no se vuelve a dibujar, queda el último tablero.
    if (state !== "gameover") draw();
    emitStats();
    emitGameOver();
    rafId = requestAnimationFrame(loop);
  }

  function schedule() {
    if (rafId === null) rafId = requestAnimationFrame(loop);
  }

  function unschedule() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  // ── Listeners ──
  function ignoresInput(e: KeyboardEvent): boolean {
    return !started || paused || destroyed || state === "gameover" || isEditable(e.target);
  }

  // Cada keydown (incluido el autorepeat del sistema) aplica su acción al momento.
  function onKeyDown(e: KeyboardEvent) {
    if (ignoresInput(e)) return;
    if (CONTROL_KEYS.has(e.code)) e.preventDefault();
    switch (e.code) {
      case "ArrowLeft":
        if (!collide(board, current.shape, current.x - 1, current.y)) current.x--;
        break;
      case "ArrowRight":
        if (!collide(board, current.shape, current.x + 1, current.y)) current.x++;
        break;
      case "ArrowDown":
        softDrop();
        break;
      case "ArrowUp":
      case "KeyX":
        tryRotate();
        break;
      case "Space":
        hardDrop();
        break;
    }
  }

  initGame();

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
