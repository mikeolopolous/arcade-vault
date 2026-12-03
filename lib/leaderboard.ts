import "server-only";

import { cacheTag } from "next/cache";

import { formatScoreDate } from "@/lib/leaderboard-rules";
import { createPublicClient } from "@/lib/supabase/public";

export type LeaderboardRow = {
  rank: number;
  name: string;
  score: number;
  date: string; // "dd/mm/aaaa", formateada en servidor en UTC
};

export type GameStats = {
  best: number | null; // null = nadie ha jugado
  plays: number;
};

export type LeaderboardResult<T> = { ok: true; data: T } | { ok: false };

/** Tag de caché de las lecturas de un juego; `submitScore` lo invalida al guardar. */
export function leaderboardTag(gameId: string): string {
  return `leaderboard-${gameId}`;
}

/**
 * Ranking de un juego: mejor marca por nombre (empate → la más antigua).
 * Lanza una excepción si Supabase falla, para que el error no se guarde en caché.
 */
export async function getLeaderboard(gameId: string, limit: number): Promise<LeaderboardRow[]> {
  "use cache";
  cacheTag(leaderboardTag(gameId));

  const { data, error } = await createPublicClient().rpc("leaderboard", {
    p_game_id: gameId,
    p_limit: limit,
  });
  if (error) {
    throw new Error(`leaderboard(${gameId}) falló: ${error.message}`);
  }

  return data.map((row) => ({
    rank: Number(row.rank),
    name: row.name,
    score: row.score,
    date: formatScoreDate(row.created_at),
  }));
}

/**
 * Récord y número de puntuaciones guardadas de un juego.
 * Lanza una excepción si Supabase falla, para que el error no se guarde en caché.
 */
export async function getGameStats(gameId: string): Promise<GameStats> {
  "use cache";
  cacheTag(leaderboardTag(gameId));

  const { data, error } = await createPublicClient().rpc("game_stats", {
    p_game_id: gameId,
  });
  if (error) {
    throw new Error(`game_stats(${gameId}) falló: ${error.message}`);
  }

  // Agregado sin GROUP BY: siempre devuelve una fila. Los tipos generados dicen
  // `number`, pero `best` es null cuando no hay puntuaciones.
  const row = data[0] as { best: number | null; plays: number } | undefined;
  return {
    best: row?.best ?? null,
    plays: Number(row?.plays ?? 0),
  };
}
