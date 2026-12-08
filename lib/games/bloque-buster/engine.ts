// ===== BLOQUE BUSTER — port 1:1 de references/started-games/04-arkanoid/game.js =====
// Diferencias con el original (SPEC 08): sin HUD en canvas (Score / Nivel / vidas los pinta
// la plataforma), sin overlays de PAUSA, GAME OVER ni "¡Completaste el juego!" (modal de la
// plataforma), sin teclas P / Escape, sin selector de nivel ni `click` en el canvas.
// Tope de dt de 50 ms y estado "loading" mientras carga el spritesheet.
// El módulo no toca window, document, Image ni Audio al importarse: todo ocurre en start().

import { LEVELS, type BlockColor } from "@/lib/games/bloque-buster/levels";
import {
  EXPLOSION_DURATION,
  EXPLOSION_FRAMES,
  drawFrame,
  drawSprite,
} from "@/lib/games/bloque-buster/sprites";
import type { CreateGameEngine, GameEngine, GameEngineEvents } from "@/lib/games/types";

type Ctx = CanvasRenderingContext2D;
type GameState = "loading" | "playing" | "gameover" | "win";
type Keys = { ArrowLeft: boolean; ArrowRight: boolean };

type Paddle = { x: number; y: number; w: number; h: number };
type Ball = { x: number; y: number; w: number; h: number; vx: number; vy: number };
type Block = { x: number; y: number; w: number; h: number; color: BlockColor; alive: boolean };
type Explosion = { x: number; y: number; w: number; h: number; color: BlockColor; elapsed: number };

// ── Constantes (sin cambios respecto al original) ─────────────────────────────
const W = 800;
const H = 600;
const PADDLE_SPEED = 400;
const BLOCK_COLS = 10;
// const BLOCK_ROWS = 6;
const BLOCK_W = 64;
const BLOCK_H = 24;
const BLOCKS_ORIGIN_X = (W - BLOCK_COLS * BLOCK_W) / 2; // 80
const BLOCKS_ORIGIN_Y = 80;
const BASE_BALL_VX = 200;
const BASE_BALL_VY = -300;
const PADDLE_Y = 560;
const PADDLE_W = 81;
const PADDLE_H = 14;
const BALL_W = 16;
const BALL_H = 16;
const PADDLE_BOUNCE_MARGIN = 8;
const START_LIVES = 3;
const MAX_DT = 0.05; // s


// ── Assets ────────────────────────────────────────────────────────────────────
const SPRITESHEET_URL = "/games/bloque-buster/spritesheet-breakout.png";
const BOUNCE_SOUND_URL = "/games/bloque-buster/sounds/ball-bounce.mp3";
const BREAK_SOUND_URL = "/games/bloque-buster/sounds/break-sound.mp3";

// ── Input ─────────────────────────────────────────────────────────────────────
const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (target.isContentEditable || EDITABLE_TAGS.has(target.tagName))
  );
}

function isControlKey(key: string): key is keyof Keys {
  return key === "ArrowLeft" || key === "ArrowRight";
}

// ── Colisión ──────────────────────────────────────────────────────────────────
export function collideAABB(ball: Ball, block: Block): boolean {
  return (
    ball.x < block.x + block.w &&
    ball.x + ball.w > block.x &&
    ball.y < block.y + block.h &&
    ball.y + ball.h > block.y
  );
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export const createBloqueBusterEngine: CreateGameEngine = (
  canvas: HTMLCanvasElement,
  events: GameEngineEvents,
): GameEngine => {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Bloque Buster: canvas 2D no disponible");
  const ctx: Ctx = maybeCtx;

  // ── Input ──
  let keys: Keys = { ArrowLeft: false, ArrowRight: false };

  function clearKeys() {
    keys = { ArrowLeft: false, ArrowRight: false };
  }

  // ── Assets ──
  let image: HTMLImageElement | null = null;
  let bounceSound: HTMLAudioElement | null = null;
  let breakSound: HTMLAudioElement | null = null;
  const playingSounds = new Set<HTMLAudioElement>();

  // ── Estado del juego ──
  const paddle: Paddle = { x: (W - PADDLE_W) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
  const ball: Ball = { x: 0, y: 0, w: BALL_W, h: BALL_H, vx: BASE_BALL_VX, vy: BASE_BALL_VY };
  let blocks: Block[] = [];
  let explosions: Explosion[] = [];
  let lives = START_LIVES;
  let score = 0;
  let currentLevel = 1;
  let state: GameState = "loading";

  // ── Ciclo de vida ──
  let started = false;
  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let gameOverEmitted = false;
  let lastStats: string | null = null;

  // ── Sonido ──
  // Como en el original: cada sonido es un clon del audio base. Los clones activos se
  // guardan para poder pararlos en pause / destroy. Un play() rechazado se ignora.
  function playSound(base: HTMLAudioElement | null) {
    if (!base || destroyed) return;
    const clone = base.cloneNode() as HTMLAudioElement;
    playingSounds.add(clone);
    clone.addEventListener("ended", () => playingSounds.delete(clone), { once: true });
    clone.play().catch(() => {
      playingSounds.delete(clone);
    });
  }

  function stopSounds() {
    for (const s of playingSounds) {
      s.pause();
      s.currentTime = 0;
    }
    playingSounds.clear();
  }

  // ── Inicialización (port de initPaddle / initBall / loadLevel) ──
  function initPaddle() {
    paddle.x = (W - paddle.w) / 2;
  }

  function initBall() {
    const speed = LEVELS[currentLevel - 1].speed;
    ball.x = paddle.x + (paddle.w - ball.w) / 2;
    ball.y = paddle.y - ball.h;
    ball.vx = BASE_BALL_VX * speed;
    ball.vy = BASE_BALL_VY * speed;
  }

  function loadLevel(n: number) {
    currentLevel = n;
    const level = LEVELS[n - 1];
    blocks = level.blocks.map((b) => ({
      x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
      y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
      w: BLOCK_W,
      h: BLOCK_H,
      color: b.color,
      alive: true,
    }));
    explosions = [];
    ball.x = paddle.x + (paddle.w - ball.w) / 2;
    ball.y = paddle.y - ball.h;
    ball.vx = BASE_BALL_VX * level.speed;
    ball.vy = BASE_BALL_VY * level.speed;
  }

  /** Partida nueva: nivel 1, 3 vidas, 0 puntos. Si el spritesheet aún no cargó, sigue en "loading". */
  function initGame() {
    score = 0;
    lives = START_LIVES;
    gameOverEmitted = false;
    initPaddle();
    loadLevel(1);
    state = image ? "playing" : "loading";
  }

  // ── Update ──
  function update(dt: number) {
    if (state !== "playing") return;

    // Paleta
    if (keys.ArrowLeft) paddle.x = Math.max(0, paddle.x - PADDLE_SPEED * dt);
    if (keys.ArrowRight) paddle.x = Math.min(W - paddle.w, paddle.x + PADDLE_SPEED * dt);

    // Movimiento de la pelota
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Rebotes en paredes (izquierda, derecha, arriba)
    if (ball.x <= 0) {
      ball.x = 0;
      ball.vx = Math.abs(ball.vx);
      playSound(bounceSound);
    }
    if (ball.x + ball.w >= W) {
      ball.x = W - ball.w;
      ball.vx = -Math.abs(ball.vx);
      playSound(bounceSound);
    }
    if (ball.y <= 0) {
      ball.y = 0;
      ball.vy = Math.abs(ball.vy);
      playSound(bounceSound);
    }

    // Rebote en la paleta
    if (
      ball.vy > 0 &&
      ball.x + ball.w > paddle.x &&
      ball.x < paddle.x + paddle.w &&
      ball.y + ball.h >= paddle.y &&
      ball.y + ball.h <= paddle.y + paddle.h + PADDLE_BOUNCE_MARGIN
    ) {
      ball.y = paddle.y - ball.h;
      ball.vy = -Math.abs(ball.vy);
      playSound(bounceSound);
    }

    // Colisión con bloques
    for (const block of blocks) {
      if (!block.alive) continue;
      if (collideAABB(ball, block)) {
        block.alive = false;
        explosions.push({
          x: block.x,
          y: block.y,
          w: block.w,
          h: block.h,
          color: block.color,
          elapsed: 0,
        });
        score += 10;
        ball.vy = -ball.vy;
        playSound(breakSound);
        if (blocks.every((b) => !b.alive)) {
          if (currentLevel < LEVELS.length) loadLevel(currentLevel + 1);
          else state = "win";
        }
        break; // un bloque por frame
      }
    }

    // Explosiones
    for (const exp of explosions) exp.elapsed += dt * 1000;
    explosions = explosions.filter((exp) => exp.elapsed < EXPLOSION_DURATION);

    // Pelota perdida
    if (ball.y > H) {
      lives--;
      if (lives <= 0) {
        lives = 0;
        state = "gameover";
      } else {
        initBall();
      }
    }
  }

  // ── Draw ──
  function drawLoading() {
    ctx.fillStyle = "#fff";
    ctx.font = "700 26px 'Courier New', Courier, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CARGANDO", W / 2, H / 2);
  }

  function draw() {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    if (!image) {
      drawLoading();
      return;
    }

    for (const block of blocks) {
      if (block.alive)
        drawSprite(ctx, image, `block_${block.color}`, block.x, block.y, block.w, block.h);
    }

    for (const exp of explosions) {
      const frameIndex = Math.min(Math.floor((exp.elapsed / EXPLOSION_DURATION) * 4), 3);
      drawFrame(ctx, image, EXPLOSION_FRAMES[exp.color][frameIndex], exp.x, exp.y, exp.w, exp.h);
    }

    drawSprite(ctx, image, "paddle", paddle.x, paddle.y, paddle.w, paddle.h);
    drawSprite(ctx, image, "ball", ball.x, ball.y, ball.w, ball.h);
  }

  // ── Eventos hacia React ──
  function emitStats(force = false) {
    const key = `${score}|${lives}|${currentLevel}`;
    if (!force && key === lastStats) return;
    lastStats = key;
    events.onStats({ score, lives, level: currentLevel });
  }

  function emitGameOver() {
    if ((state !== "gameover" && state !== "win") || gameOverEmitted) return;
    gameOverEmitted = true;
    events.onGameOver(score);
  }

  // ── Loop principal ──
  function loop(ts: number) {
    const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
    lastTime = ts;
    update(dt);
    // En gameover / win el canvas se queda con el último frame dibujado.
    if (state === "loading" || state === "playing") draw();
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

  // ── Carga de assets (en start) ──
  function loadAssets() {
    const img = new Image();
    img.onload = () => {
      if (destroyed) return;
      image = img;
      if (state === "loading") {
        initPaddle();
        loadLevel(1);
        state = "playing";
      }
    };
    // Si falla, el juego se queda en "loading" mostrando CARGANDO.
    img.onerror = () => {};
    img.src = SPRITESHEET_URL;

    bounceSound = new Audio(BOUNCE_SOUND_URL);
    breakSound = new Audio(BREAK_SOUND_URL);
  }

  // ── Listeners ──
  function ignoresInput(): boolean {
    return !started || paused || destroyed || state !== "playing";
  }

  function onKeyDown(e: KeyboardEvent) {
    if (ignoresInput() || isEditable(e.target)) return;
    if (!isControlKey(e.key)) return;
    e.preventDefault();
    keys[e.key] = true;
  }

  function onKeyUp(e: KeyboardEvent) {
    if (isControlKey(e.key)) keys[e.key] = false;
  }

  function onMouseMove(e: MouseEvent) {
    if (ignoresInput()) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const scaleX = canvas.width / rect.width;
    const mouseX = (e.clientX - rect.left) * scaleX;
    paddle.x = Math.max(0, Math.min(W - paddle.w, mouseX - paddle.w / 2));
  }

  return {
    start() {
      if (started || destroyed) return;
      started = true;
      loadAssets();
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      canvas.addEventListener("mousemove", onMouseMove);
      emitStats(true);
      lastTime = null;
      schedule();
    },

    pause() {
      if (!started || paused || destroyed) return;
      paused = true;
      unschedule();
      clearKeys();
      stopSounds();
    },

    resume() {
      if (!started || !paused || destroyed) return;
      paused = false;
      lastTime = null;
      schedule();
    },

    restart() {
      if (destroyed) return;
      stopSounds();
      initGame();
      clearKeys();
      emitStats(true);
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
      clearKeys();
      stopSounds();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousemove", onMouseMove);
    },
  };
};
