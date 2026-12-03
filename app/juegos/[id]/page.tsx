import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { GAMES } from "@/lib/data";
import {
  getGameStats,
  getLeaderboard,
  type GameStats,
  type LeaderboardResult,
  type LeaderboardRow,
} from "@/lib/leaderboard";

const LEADERBOARD_LIMIT = 10;

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const game = GAMES.find((g) => g.id === id);
  if (!game) return {};
  return {
    title: `${game.title} · Arcade Vault`,
    description: game.short,
  };
}

/**
 * Convierte la lectura cacheada en `LeaderboardResult`. Si falla, espera a una
 * petición real con `connection()`: así un fallo durante el prerender de
 * `next build` no queda congelado en el HTML estático, y el estado de error solo
 * se pinta en peticiones reales (donde el siguiente intento vuelve a consultar).
 */
async function safeRead<T>(read: () => Promise<T>): Promise<LeaderboardResult<T>> {
  try {
    return { ok: true, data: await read() };
  } catch (error) {
    await connection();
    console.error(error);
    return { ok: false };
  }
}

/**
 * `params` se lee dentro de `<Suspense>`: aunque `generateStaticParams` conozca
 * los ids, el App Shell compartido por la ruta no incluye datos de la URL, y
 * leerlos fuera de un boundary bloquearía la navegación instantánea.
 */
export default function GameDetailPage({ params }: PageProps<"/juegos/[id]">) {
  return (
    <Suspense fallback={<GameDetailSkeleton />}>
      <GameDetail params={params} />
    </Suspense>
  );
}

function GameDetailSkeleton() {
  return (
    <div className="av-detail" aria-busy="true">
      <div>
        <div className="detail-cover" />
      </div>
      <aside>
        <div className="leaderboard">
          <h3>MEJORES PUNTUACIONES</h3>
          <GhostRows count={3} />
        </div>
      </aside>
    </div>
  );
}

async function GameDetail({ params }: { params: PageProps<"/juegos/[id]">["params"] }) {
  const { id } = await params;
  const game = GAMES.find((g) => g.id === id);
  if (!game) notFound();

  return (
    <div className="av-detail fade-in">
      <div>
        <div className="detail-cover">
          <div className={"cover-bg " + game.cover}></div>
        </div>
        <div style={{ marginTop: 20 }} className="detail-info">
          <div className="detail-tags">
            <span>{game.cat}</span>
            <span>1 JUGADOR</span>
            <span>TECLADO / TÁCTIL</span>
            <span>RETRO 1985</span>
          </div>
          <h2 className="neon-cyan">{game.title}</h2>
          <p>{game.long}</p>
          <div className="stat-strip">
            <Suspense fallback={<StatCells best="…" plays="…" />}>
              <GameStatCells gameId={game.id} />
            </Suspense>
            <div>
              <div className="l">Dificultad</div>
              <div
                className="v"
                style={{
                  color: "var(--yellow)",
                  textShadow: "0 0 6px rgba(245,255,0,0.5)",
                }}
              >
                ★ ★ ★ ☆ ☆
              </div>
            </div>
          </div>
          <div className="detail-actions">
            <Link href={`/juegos/${game.id}/jugar`} className="btn xl pulse">
              ▶ JUGAR AHORA
            </Link>
            <Link href="/biblioteca" className="btn ghost lg">
              VOLVER AL VAULT
            </Link>
          </div>
        </div>
      </div>

      <aside>
        <div className="leaderboard">
          <h3>MEJORES PUNTUACIONES</h3>
          <Suspense fallback={<GhostRows count={3} />}>
            <GameLeaderboard gameId={game.id} />
          </Suspense>
        </div>
      </aside>
    </div>
  );
}

async function GameStatCells({ gameId }: { gameId: string }) {
  const result = await safeRead<GameStats>(() => getGameStats(gameId));
  if (!result.ok) return <StatCells best="—" plays="—" />;

  const { best, plays } = result.data;
  return (
    <StatCells
      best={best === null ? "—" : best.toLocaleString("es-ES")}
      plays={plays.toLocaleString("es-ES")}
    />
  );
}

function StatCells({ best, plays }: { best: string; plays: string }) {
  return (
    <>
      <div>
        <div className="l">Partidas</div>
        <div className="v">{plays}</div>
      </div>
      <div>
        <div className="l">Mejor global</div>
        <div
          className="v"
          style={{
            color: "var(--magenta)",
            textShadow: "0 0 6px rgba(255,0,110,0.5)",
          }}
        >
          {best}
        </div>
      </div>
    </>
  );
}

async function GameLeaderboard({ gameId }: { gameId: string }) {
  const result = await safeRead<LeaderboardRow[]>(() => getLeaderboard(gameId, LEADERBOARD_LIMIT));

  if (!result.ok) {
    return (
      <div className="lb-state lb-state--error" role="status">
        <p className="lb-state-title">RANKING NO DISPONIBLE</p>
        <p className="lb-state-text">
          No se pudieron leer las puntuaciones. Vuelve a cargar la página en unos segundos.
        </p>
      </div>
    );
  }

  if (result.data.length === 0) {
    return (
      <>
        <GhostRows count={3} />
        <div className="lb-state lb-state--empty">
          <p className="lb-state-title">
            SÉ EL PRIMERO EN JUGAR<span className="lb-state-caret">_</span>
          </p>
          <p className="lb-state-text">Nadie ha guardado una puntuación todavía.</p>
          <Link href={`/juegos/${gameId}/jugar`} className="btn yellow">
            ▶ JUGAR
          </Link>
        </div>
      </>
    );
  }

  return result.data.map((r) => (
    <div
      key={r.name}
      className={
        "lb-row" + (r.rank === 1 ? " top1" : r.rank === 2 ? " top2" : r.rank === 3 ? " top3" : "")
      }
    >
      <div className="rk">#{String(r.rank).padStart(2, "0")}</div>
      <div className="pl">
        {r.name}
        <div
          style={{
            fontSize: 10,
            color: "var(--ink-faint)",
            letterSpacing: "0.1em",
          }}
        >
          {r.date}
        </div>
      </div>
      <div className="sc">{r.score.toLocaleString("es-ES")}</div>
    </div>
  ));
}

/** Huecos de la tabla sin dueño, como en una recreativa recién encendida. */
function GhostRows({ count }: { count: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="lb-row lb-row--ghost">
          <div className="rk">#{String(i + 1).padStart(2, "0")}</div>
          <div className="pl">---</div>
          <div className="sc">0</div>
        </div>
      ))}
    </div>
  );
}
