"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { GAMES } from "@/lib/data";
import type { LeaderboardResult, LeaderboardRow } from "@/lib/leaderboard";
import { formatScoreDate } from "@/lib/leaderboard-rules";
import { useSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/client";

/** Ranking por id de juego. `null` = todavía cargando (fallback de Suspense). */
export type HallLeaderboards = Record<string, LeaderboardResult<LeaderboardRow[]>>;

type PlayerBest = { rank: number; score: number; date: string };

export function HallOfFame({ leaderboards }: { leaderboards: HallLeaderboards | null }) {
  const { user } = useSession();
  const [tab, setTab] = useState(GAMES[0].id);
  const game = GAMES.find((g) => g.id === tab) ?? GAMES[0];
  const result = leaderboards?.[tab] ?? null;
  const playerName = user?.name ?? null;
  const youBest = usePlayerBest(tab, playerName);

  return (
    <div className="av-hall fade-in">
      <div className="hall-head">
        <h1>SALÓN DE LA FAMA</h1>
        <p className="pixel" style={{ fontSize: 10 }}>
          LOS NOMBRES QUE NUNCA SE BORRAN DE LA PANTALLA
        </p>
      </div>

      <div className="hall-tabs">
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            className={"chip" + (tab === g.id ? " active" : "")}
            onClick={() => setTab(g.id)}
          >
            {g.title}
          </button>
        ))}
      </div>

      {result && !result.ok ? (
        <div className="lb-state lb-state--error hall-error" role="status">
          <p className="lb-state-title">RANKING NO DISPONIBLE</p>
          <p className="lb-state-text">
            No se pudieron leer las puntuaciones de {game.title}. Vuelve a cargar la página en unos
            segundos.
          </p>
        </div>
      ) : (
        <HallBoard
          key={tab}
          gameId={game.id}
          rows={result?.data ?? null}
          playerName={playerName}
          gameTitle={game.title}
          youBest={youBest}
        />
      )}

      <div style={{ textAlign: "center", marginTop: 32 }}>
        <Link href="/biblioteca" className="btn lg">
          VOLVER A LA BIBLIOTECA
        </Link>
      </div>
    </div>
  );
}

function HallBoard({
  gameId,
  rows,
  playerName,
  gameTitle,
  youBest,
}: {
  gameId: string;
  rows: LeaderboardRow[] | null; // null = cargando
  playerName: string | null;
  gameTitle: string;
  youBest: PlayerBest | null;
}) {
  const list = rows ?? [];

  return (
    <>
      <div className="podium">
        <PodiumSlot place={2} row={list[1]} />
        <PodiumSlot place={1} row={list[0]} />
        <PodiumSlot place={3} row={list[2]} />
      </div>

      <div className="hall-table">
        <div className="th">
          <div>RANGO</div>
          <div>JUGADOR</div>
          <div>PUNTUACIÓN</div>
          <div>FECHA</div>
        </div>

        {rows !== null && list.length === 0 && (
          <div className="lb-state lb-state--empty">
            <p className="lb-state-title">
              SÉ EL PRIMERO EN JUGAR<span className="lb-state-caret">_</span>
            </p>
            <p className="lb-state-text">
              Nadie ha guardado una puntuación en {gameTitle} todavía.
            </p>
            <Link href={`/juegos/${gameId}/jugar`} className="btn yellow">
              ▶ JUGAR A {gameTitle}
            </Link>
          </div>
        )}

        {list.map((r, i) => (
          <div
            key={r.name}
            className={
              "tr" + (r.rank === 1 ? " top1" : r.rank === 2 ? " top2" : r.rank === 3 ? " top3" : "")
            }
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <div className="rk">#{String(r.rank).padStart(2, "0")}</div>
            <div className="pl">{r.name}</div>
            <div className="sc">{r.score.toLocaleString("es-ES")}</div>
            <div className="dt">{r.date}</div>
          </div>
        ))}

        {playerName && youBest && (
          <>
            <div className="tr you-label">▸ TU MEJOR MARCA EN {gameTitle}</div>
            <div className="tr you" style={{ animationDelay: `${list.length * 50 + 50}ms` }}>
              <div className="rk" style={{ color: "var(--yellow)" }}>
                #{String(youBest.rank).padStart(2, "0")}
              </div>
              <div className="pl" style={{ color: "var(--yellow)" }}>
                {playerName}
              </div>
              <div
                className="sc"
                style={{
                  color: "var(--yellow)",
                  textShadow: "0 0 6px rgba(245,255,0,0.5)",
                }}
              >
                {youBest.score.toLocaleString("es-ES")}
              </div>
              <div className="dt">{youBest.date}</div>
            </div>
          </>
        )}
      </div>
    </>
  );
}

const PODIUM_CLASS = { 1: "gold", 2: "silver", 3: "bronze" } as const;

function PodiumSlot({ place, row }: { place: 1 | 2 | 3; row: LeaderboardRow | undefined }) {
  const champion = place === 1;
  return (
    <div className={`podium-slot ${PODIUM_CLASS[place]}` + (row ? "" : " empty")}>
      {champion && (
        <div
          className="pixel"
          style={{
            fontSize: 9,
            color: "var(--gold)",
            letterSpacing: "0.18em",
          }}
        >
          CAMPEÓN
        </div>
      )}
      <div className="rank-num" style={champion ? { fontSize: 36, marginTop: 4 } : undefined}>
        {String(place).padStart(2, "0")}
      </div>
      <div className="name">{row ? row.name : "---"}</div>
      <div className="score" style={champion ? { fontSize: 20 } : undefined}>
        {row ? row.score.toLocaleString("es-ES") : "---"}
      </div>
      <div className="date">{row ? row.date : "--/--/----"}</div>
    </div>
  );
}

/**
 * Mejor marca de `name` en el juego, leída desde el navegador con `player_best`
 * (la sesión vive en localStorage, el servidor no la conoce). Sin filas o con
 * error → null, y la fila "TU MEJOR MARCA" no se muestra.
 */
function usePlayerBest(gameId: string, name: string | null): PlayerBest | null {
  const [state, setState] = useState<{ key: string; best: PlayerBest | null } | null>(null);
  const key = name ? `${gameId}|${name}` : null;

  useEffect(() => {
    if (!key || !name) return;
    let cancelled = false;

    (async () => {
      let best: PlayerBest | null = null;
      try {
        const { data, error } = await createClient().rpc("player_best", {
          p_game_id: gameId,
          p_name: name,
        });
        if (error) throw error;
        const row = data[0];
        if (row) {
          best = {
            rank: Number(row.rank),
            score: row.score,
            date: formatScoreDate(row.created_at),
          };
        }
      } catch (error) {
        console.error(error);
      }
      if (!cancelled) setState({ key, best });
    })();

    return () => {
      cancelled = true;
    };
  }, [gameId, name, key]);

  // Solo vale el resultado de la pestaña y el usuario actuales.
  return key && state?.key === key ? state.best : null;
}
