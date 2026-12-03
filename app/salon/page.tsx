import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { HallOfFame, type HallLeaderboards } from "@/components/hall-of-fame";
import { GAMES } from "@/lib/data";
import { getLeaderboard } from "@/lib/leaderboard";

const HALL_LIMIT = 12;

export const metadata: Metadata = {
  title: "Salón de la Fama · Arcade Vault",
  description: "Los mejores jugadores y puntuaciones de cada juego de Arcade Vault.",
};

export default function HallOfFamePage() {
  return (
    // El fallback solo se ve si alguna lectura falló en el prerender y la sección
    // pasó a renderizarse por petición (ver `HallOfFameData`).
    <Suspense fallback={<HallOfFame leaderboards={null} />}>
      <HallOfFameData />
    </Suspense>
  );
}

async function HallOfFameData() {
  const entries = await Promise.all(
    GAMES.map(async (g) => {
      try {
        return [g.id, { ok: true, data: await getLeaderboard(g.id, HALL_LIMIT) }] as const;
      } catch (error) {
        console.error(error);
        return [g.id, { ok: false }] as const;
      }
    }),
  );

  // Si alguna lectura falló, espera a una petición real: así un fallo durante el
  // prerender de `next build` no queda congelado en el HTML estático.
  if (entries.some(([, result]) => !result.ok)) {
    await connection();
  }

  const leaderboards: HallLeaderboards = Object.fromEntries(entries);
  return <HallOfFame leaderboards={leaderboards} />;
}
