"use client";
import { headers } from "../../../lib/auth";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { State } from "../../../lib/game";
import { post, Share } from "../../../components/shared";
const labels: Record<string, string> = {
  order: "Orden cronológico",
  years: "Años de permanencia",
  nationalities: "Nacionalidad",
  nationalTeams: "Selección nacional",
  titles: "Título",
  nicknames: "Apodo",
  facts: "Dato de color",
};
type Row = {
  nickname: string;
  avatar: string;
  place: number;
  score: number;
  seconds: number;
  mine: boolean;
  remaining_lives: number;
};
function Board({ id }: { id: string }) {
  const [rows, set] = useState<Row[]>(),
    [member, logged] = useState(false),
    [error, warn] = useState(false);
  useEffect(() => {
    async function load() {
      const h = await headers();
      logged(!!h.Authorization);
      const r = await fetch("/api/ranking/" + id, { headers: h });
      if (!r.ok) throw Error();
      set(await r.json());
    }
    load().catch(() => warn(true));
  }, [id]);
  return (
    <div className="stack">
      <h2>Ranking</h2>
      {error
        ? "Ranking no disponible."
        : !rows
          ? "Cargando…"
          : !rows.length
            ? "Todavía no hay resultados oficiales."
            : rows.map((r) => (
                <div
                  key={r.place}
                  className="entry flex flex-wrap justify-between gap-1"
                >
                  <span>
                    {r.place}º {r.avatar} {r.nickname} {r.mine && "· Vos"}
                  </span>
                  <strong>
                    {r.score} pts · {Number(r.seconds).toFixed(2)} s ·{" "}
                    {r.remaining_lives} ❤️
                  </strong>
                </div>
              ))}
      {rows &&
        (!member ? (
          <a className="secondary" href={"/perfil?claim=" + id}>
            Ingresá para guardar tu partida
          </a>
        ) : (
          <a href="/perfil">Mi historial</a>
        ))}
      <small>
        Desempata el menor tiempo. El creador juega fuera de competencia.
      </small>
    </div>
  );
}
function Timer({ game }: { game: State }) {
  const [extra, set] = useState(0);
  useEffect(() => {
    if (game.status !== "in_progress") return;
    const start = Date.now();
    const timer = setInterval(() => set(Date.now() - start), 250);
    return () => clearInterval(timer);
  }, [game]);
  return (
    <strong className="tabular-nums">
      ⏱{" "}
      {(
        (game.elapsed + (game.status === "in_progress" ? extra : 0)) /
        1000
      ).toFixed(1)}{" "}
      s
    </strong>
  );
}
export default function Game() {
  const { challengeId } = useParams<{ challengeId: string }>();
  return <Match key={challengeId} challengeId={challengeId} />;
}
function Match({ challengeId }: { challengeId: string }) {
  const [game, set] = useState<State>(),
    [message, warn] = useState(""),
    [busy, wait] = useState(false);
  const start = useCallback(async () => {
    wait(true);
    try {
      set(await post<State>("games", { challengeId }));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }, [challengeId]);
  useEffect(() => {
    if (new URLSearchParams(location.search).has("resume"))
      void Promise.resolve().then(start);
  }, [start]);
  async function play(action: string, value: string) {
    if (!game || busy) return;
    wait(true);
    warn("");
    try {
      const next = await post<State>("games/" + game.id + "/" + action, {
        value,
        version: game.version,
      });
      set(next);
      if (next.errors > game.errors) warn("No era ese. Perdiste una vida.");
      if (next.status !== "in_progress") window.scrollTo(0, 0);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (!game)
    return (
      <main className="narrow text-center">
        <section className="panel stack">
          <h2>¿Quién es el futbolista?</h2>
          <p>
            Arrancás con 4 vidas. Podés pedir hasta 3 pistas. Cada pista o error
            cuesta una vida. La última es para arriesgar. El reloj sigue aunque
            cierres la página.
          </p>
          <button className="primary" disabled={busy} onClick={start}>
            {busy ? "Preparando…" : "Empezar o continuar desafío"}
          </button>
          {message && <p role="alert">{message}</p>}
        </section>
      </main>
    );
  const done = game.status !== "in_progress",
    won = game.status === "won";
  return (
    <main className="narrow">
      <section className="panel stack text-center">
        <div>
          <div>
            <Timer key={game.version} game={game} />
          </div>
          {Array.from({ length: game.initial }, (_, i) => (
            <span
              key={i}
              className={"text-2xl " + (i >= game.lives ? "opacity-20" : "")}
            >
              ⚽
            </span>
          ))}
          <p>
            {game.lives} {game.lives === 1 ? "vida" : "vidas"}
          </p>
        </div>
        {done ? (
          <>
            <h2>{won ? "¡Felicitaciones!" : "Fin de la partida"}</h2>
            <h3>{game.name}</h3>
            <strong>
              {game.score} puntos · {game.errors} errores · {game.paid} pistas
              pagas
            </strong>
          </>
        ) : (
          <h2>¿Quién es el futbolista?</h2>
        )}
        <div className="grid grid-cols-2 gap-2">
          {game.clubs.map((c) => (
            <div key={c.id} className="entry">
              {c.name ?? <span className="opacity-60">? Club oculto</span>}
              {c.loan && " (préstamo)"}
              {c.start !== undefined && (
                <p>
                  {c.start ?? "?"} – {c.current ? "Actualidad" : (c.end ?? "?")}
                </p>
              )}
            </div>
          ))}
        </div>
        {done ? (
          <>
            <Board id={challengeId} />
            <a href={game.url} target="_blank" rel="noopener">
              Ver en Wikipedia ↗
            </a>
            <Share
              url={window.location.origin + window.location.pathname}
              result={
                "Hice " +
                game.score +
                " puntos en " +
                (game.elapsed / 1000).toFixed(1) +
                " s en Clubion ⚽ ¿Me superás?"
              }
            />
            <Link href="/">Crear un nuevo desafío</Link>
          </>
        ) : (
          <>
            {Object.entries(game.hints).map(([k, v]) =>
              k === "years" || k === "clubs" ? null : (
                <p key={k}>
                  {labels[k]} · {v}
                </p>
              ),
            )}
            {game.lives === 1 && (
              <strong>Última vida. Solo podés arriesgar una respuesta.</strong>
            )}
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                play("guess", String(new FormData(form).get("answer")));
                form.reset();
              }}
            >
              <input
                required
                name="answer"
                aria-label="Respuesta"
                placeholder="Nombre del futbolista"
                maxLength={180}
                autoComplete="off"
              />
              <button disabled={busy} className="primary">
                Arriesgar respuesta
              </button>
            </form>
            {message && <p role="alert">{message}</p>}
            {game.ordered && <p>Clubes en orden cronológico</p>}
            {game.available.length > 0 && game.lives > 1 && (
              <>
                <p>Pistas · 1 vida por pista</p>
                <div className="grid grid-cols-2 gap-2">
                  {game.available.map((k) => (
                    <button
                      key={k}
                      className="secondary"
                      disabled={busy}
                      onClick={() => play("hint", k)}
                    >
                      {k === "clubs"
                        ? game.nextClubs === 1
                          ? "Mostrar 1 club más"
                          : `Mostrar ${game.nextClubs} clubes más`
                        : labels[k]}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
