"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from "react";
import type { CreateGameEngine, GameEngine, GameStats } from "@/lib/games/types";

export type GameCanvasHandle = {
  pause: () => void;
  resume: () => void;
  restart: () => void;
};

type GameCanvasProps = {
  createEngine: CreateGameEngine;
  onStats: (stats: GameStats) => void;
  onGameOver: (finalScore: number) => void;
  ref?: Ref<GameCanvasHandle>;
};

// Resolución interna fija; el CSS la escala al tamaño del CRT (ambos 4:3).
const WIDTH = 800;
const HEIGHT = 600;

export function GameCanvas({ createEngine, onStats, onGameOver, ref }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  // Siempre la última versión de los callbacks, sin recrear el motor.
  const handleStats = useEffectEvent((stats: GameStats) => onStats(stats));
  const handleGameOver = useEffectEvent((score: number) => onGameOver(score));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createEngine(canvas, {
      onStats: (stats) => handleStats(stats),
      onGameOver: (score) => handleGameOver(score),
    });
    engineRef.current = engine;
    engine.start();
    // Strict Mode monta dos veces: destroy cancela el rAF y quita los listeners.
    return () => {
      engine.destroy();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [createEngine]);

  useImperativeHandle(
    ref,
    () => ({
      pause: () => engineRef.current?.pause(),
      resume: () => engineRef.current?.resume(),
      restart: () => engineRef.current?.restart(),
    }),
    [],
  );

  return <canvas ref={canvasRef} className="game-canvas" width={WIDTH} height={HEIGHT} />;
}
