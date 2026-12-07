"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GameCanvas, type GameCanvasHandle } from "@/components/game-canvas";
import type { Game } from "@/lib/data";
import { GAME_ENGINES } from "@/lib/games/registry";
import type { GameStats } from "@/lib/games/types";
import { filterNameInput, isValidName, isValidScore, normalizeName } from "@/lib/leaderboard-rules";
import { useSession } from "@/lib/session";
import { submitScore } from "@/app/juegos/[id]/jugar/actions";

const LIVES = 3;

// Estados del guardado en el modal "FIN DEL JUEGO" (SPEC 06).
type SaveState = "idle" | "saving" | "saved" | "error";

export function GamePlayer({ game }: { game: Game }) {
  const router = useRouter();
  // Motor real si el juego está registrado; si no, simulación.
  const definition = GAME_ENGINES[game.id];
  const createEngine = definition?.create;
  // Los simulados siempre muestran Vidas; los reales según su definición.
  const showLives = definition?.hasLives ?? true;
  const canvasRef = useRef<GameCanvasHandle>(null);
  const { user } = useSession();
  const [score, setScore] = useState(0);
  // Solo con motor: vidas y nivel reales (la simulación usa LIVES y el nivel derivado)
  const [lives, setLives] = useState(LIVES);
  const [engineLevel, setEngineLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  // null = sin editar: se usa el nombre de la sesión (que se lee tras montar)
  const [editedName, setEditedName] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  // Bloqueo síncrono contra el doble clic (el estado tarda un render en llegar).
  const savingRef = useRef(false);

  const name = editedName ?? user?.name ?? "INVITADO";
  // Simulación: se deriva de la puntuación, sube un nivel cada 2.500 puntos
  const level = createEngine ? engineLevel : 1 + Math.floor(score / 2500);
  const canSave = isValidName(normalizeName(name)) && isValidScore(score);

  const save = async () => {
    if (savingRef.current || !canSave) return;
    savingRef.current = true;
    setSaveState("saving");
    let next: SaveState = "error";
    try {
      const result = await submitScore({ gameId: game.id, name, score });
      next = result.status === "saved" ? "saved" : "error";
    } catch (error) {
      // Sin conexión con el servidor: también se puede reintentar.
      console.error(error);
    }
    savingRef.current = false;
    setSaveState(next);
  };

  const handleStats = (stats: GameStats) => {
    setScore(stats.score);
    setLives(stats.lives);
    setEngineLevel(stats.level);
  };

  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    if (next) canvasRef.current?.pause();
    else canvasRef.current?.resume();
  };

  // Motor: al terminar la partida se abre el modal con la puntuación final.
  const handleGameOver = (finalScore: number) => {
    setScore(finalScore);
    setOver(true);
  };

  const endGame = () => {
    canvasRef.current?.pause();
    setOver(true);
  };

  useEffect(() => {
    if (createEngine || over || paused) return;
    const t = setInterval(() => setScore((s) => s + Math.floor(10 + Math.random() * 90)), 220);
    return () => clearInterval(t);
  }, [createEngine, over, paused]);

  const restart = () => {
    // Motor: partida nueva; emite onStats con los valores iniciales del juego.
    canvasRef.current?.restart();
    setScore(0);
    setPaused(false);
    setOver(false);
    setSaveState("idle");
  };

  return (
    <div className="av-player fade-in">
      <div className="player-hud">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div className="hud-stat">
            <div className="l">Jugador</div>
            <div className="v" style={{ color: "var(--ink)" }}>
              {name}
            </div>
          </div>
          <div className="hud-stat">
            <div className="l">Puntuación</div>
            <div className="v">{score.toLocaleString("es-ES")}</div>
          </div>
          {showLives && (
            <div className="hud-stat lives">
              <div className="l">Vidas</div>
              <div className="v">{"♥ ".repeat(lives).trim() || "—"}</div>
            </div>
          )}
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(level).padStart(2, "0")}</div>
          </div>
        </div>
        <div className="hud-actions">
          <button type="button" className="btn yellow" onClick={togglePause}>
            {paused ? "REANUDAR" : "PAUSA"}
          </button>
          <button type="button" className="btn magenta" onClick={endGame}>
            FIN
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => router.push(`/juegos/${game.id}`)}
          >
            SALIR
          </button>
        </div>
      </div>

      <div className="crt">
        <div className="crt-screen">
          {createEngine ? (
            <GameCanvas
              ref={canvasRef}
              createEngine={createEngine}
              onStats={handleStats}
              onGameOver={handleGameOver}
            />
          ) : (
            <div className="game-arena">
              <div className="grid-floor"></div>
              <div className="enemy e1"></div>
              <div className="enemy e2"></div>
              <div className="enemy e3"></div>
              <div className="player-ship"></div>
            </div>
          )}
          {paused && (
            <div className="crt-content" style={{ background: "rgba(0,0,0,0.6)", zIndex: 5 }}>
              <div>
                <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                  EN PAUSA
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 11,
                    color: "var(--ink-dim)",
                    marginTop: 10,
                    letterSpacing: "0.16em",
                  }}
                >
                  PULSA REANUDAR PARA CONTINUAR
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{game.title} · CRT-83 · 60 HZ</span>
          <span>CARGA · 1MB</span>
        </div>
      </div>

      {definition && (
        <div className="player-controls">
          <ul aria-label="Controles de teclado">
            {definition.controls.map((control) => (
              <li key={control.label}>
                {control.keys.map((key) => (
                  // Un solo carácter (flecha, letra) → tecla cuadrada; texto → tecla ancha.
                  <kbd key={key} className={key.length === 1 ? "arrow" : "wide"}>
                    {key}
                  </kbd>
                ))}
                <span>{control.label}</span>
              </li>
            ))}
          </ul>
          <p className="touch-note" role="note">
            REQUIERE TECLADO
          </p>
        </div>
      )}

      {over && (
        <div className="modal-bd">
          <div className="modal">
            <h2>FIN DEL JUEGO</h2>
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{score.toLocaleString("es-ES")}</div>
            {saveState !== "saved" ? (
              <>
                <div className="input-row">
                  <input
                    value={name}
                    onChange={(e) => setEditedName(filterNameInput(e.target.value))}
                    placeholder="TUS INICIALES"
                    aria-label="Tus iniciales (A-Z, 0-9 y _; máximo 10)"
                    disabled={saveState === "saving"}
                  />
                  <button
                    type="button"
                    className="btn yellow"
                    onClick={save}
                    disabled={!canSave || saveState === "saving"}
                    aria-busy={saveState === "saving"}
                  >
                    {saveState === "saving"
                      ? "GUARDANDO…"
                      : saveState === "error"
                        ? "REINTENTAR"
                        : "GUARDAR PUNTUACIÓN"}
                  </button>
                </div>
                {saveState === "error" && (
                  <p className="save-error" role="alert">
                    NO SE PUDO GUARDAR
                  </p>
                )}
              </>
            ) : (
              <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={restart}>
                JUGAR DE NUEVO
              </button>
              <button
                type="button"
                className="btn magenta"
                onClick={() => router.push("/biblioteca")}
              >
                VOLVER AL VAULT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
