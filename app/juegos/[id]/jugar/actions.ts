"use server";

import { updateTag } from "next/cache";

import { leaderboardTag } from "@/lib/leaderboard";
import { isKnownGameId, isValidName, isValidScore, normalizeName } from "@/lib/leaderboard-rules";
import { createClient } from "@/lib/supabase/server";

export type SubmitScoreResult =
  | { status: "saved" }
  | { status: "invalid" } // nombre, puntuación o juego no válidos
  | { status: "unavailable" }; // error de red o de Postgres (el detalle va a console.error)

/**
 * Guarda una puntuación anónima. Es un endpoint público: valida todo lo que
 * recibe (mismas reglas que los CHECK de public.scores) antes de insertar.
 */
export async function submitScore(input: {
  gameId: string;
  name: string;
  score: number;
}): Promise<SubmitScoreResult> {
  // La entrada viene del cliente: no confiar en los tipos de TypeScript.
  const gameId: unknown = input?.gameId;
  const rawName: unknown = input?.name;
  const score: unknown = input?.score;
  if (typeof gameId !== "string" || typeof rawName !== "string" || typeof score !== "number") {
    return { status: "invalid" };
  }

  const name = normalizeName(rawName);
  if (!isValidName(name) || !isValidScore(score) || !isKnownGameId(gameId)) {
    return { status: "invalid" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("scores").insert({ game_id: gameId, name, score });
    if (error) {
      console.error(`submitScore(${gameId}) falló:`, error);
      return { status: "unavailable" };
    }
  } catch (error) {
    console.error(`submitScore(${gameId}) falló:`, error);
    return { status: "unavailable" };
  }

  // Solo el ranking de este juego: el resto de juegos conserva su caché.
  updateTag(leaderboardTag(gameId));
  return { status: "saved" };
}
