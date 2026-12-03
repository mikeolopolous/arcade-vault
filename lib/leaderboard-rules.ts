import { GAMES } from "@/lib/data";

// Reglas de validación de puntuaciones, compartidas entre el cliente (modal) y el
// servidor (Server Action). Deben coincidir con los CHECK de public.scores.

export const NAME_MAX_LENGTH = 10;
export const SCORE_MIN = 1;
export const SCORE_MAX = 10_000_000;

const NAME_PATTERN = /^[A-Z0-9_]{1,10}$/;

/** `trim` + mayúsculas, como se guarda el nombre en la base de datos. */
export function normalizeName(name: string): string {
  return name.trim().toUpperCase();
}

/** Para el input del modal: pasa a mayúsculas, quita lo no permitido y recorta. */
export function filterNameInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "")
    .slice(0, NAME_MAX_LENGTH);
}

/** `name` ya normalizado cumple `^[A-Z0-9_]{1,10}$`. */
export function isValidName(name: string): boolean {
  return NAME_PATTERN.test(name);
}

/** Entero entre 1 y 10.000.000. */
export function isValidScore(score: number): boolean {
  return Number.isInteger(score) && score >= SCORE_MIN && score <= SCORE_MAX;
}

/** El juego existe en el catálogo `GAMES` (y, por la migración, en `public.games`). */
export function isKnownGameId(gameId: string): boolean {
  return GAMES.some((g) => g.id === gameId);
}

/**
 * `timestamptz` → "dd/mm/aaaa" en UTC. Determinista (no depende de la zona horaria
 * del proceso ni del navegador), así no hay diferencias de hidratación ni de caché.
 */
export function formatScoreDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}
