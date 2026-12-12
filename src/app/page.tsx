"use client";
import { useState } from "react";
import {
  ArrowRight,
  Link2,
  Send,
  Trophy,
  LoaderCircle,
  CheckCircle2,
} from "lucide-react";
import type { Player } from "../lib/model";
import Editor from "../components/Editor";
import { post, Share } from "../components/shared";
const steps = [
  {
    icon: Link2,
    title: "Elegí un futbolista",
    text: "Pegá el enlace de su artículo de Wikipedia.",
  },
  {
    icon: Send,
    title: "Desafiá a tus amigos",
    text: "Revisá la trayectoria y compartí el desafío.",
  },
  {
    icon: Trophy,
    title: "Que adivinen quién es",
    text: "Tienen cuatro vidas y los clubes como pistas.",
  },
];
export default function Home() {
  const [player, set] = useState<Player>(),
    [link, created] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function submit(data: Player | { url: string }) {
    wait(true);
    warn("");
    try {
      if ("url" in data) set(await post<Player>("players/extract", data));
      else created((await post<{ url: string }>("challenges", data)).url);
      window.scrollTo(0, 0);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (link)
    return (
      <main className="narrow">
        <section className="panel stack text-center">
          <CheckCircle2 className="mx-auto text-amber-300" />
          <h2>¡Desafío creado!</h2>
          <Share url={link} />
          <a className="secondary" href={link}>
            Jugar desafío
          </a>
          <button
            onClick={() => {
              created("");
              set(undefined);
            }}
          >
            Crear otro desafío
          </button>
        </section>
      </main>
    );
  if (player)
    return (
      <Editor
        player={player}
        update={set}
        save={submit}
        busy={busy}
        error={error}
        cancel={() => {
          warn("");
          set(undefined);
        }}
      />
    );
  return (
    <main>
      <section className="hero">
        <div
          className="pitch"
          role="img"
          aria-label="Pelota de fútbol en un estadio al atardecer"
        />
        <div className="intro">
          <div className="eyebrow">Trivia de fútbol</div>
          <h1>
            ¿Cuánto sabés
            <br />
            <span>de fútbol?</span>
          </h1>
          <p>
            Desafiá a tus amigos a adivinar un futbolista solo por los clubes en
            los que jugó.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit({
                url: String(new FormData(e.currentTarget).get("url")).trim(),
              });
            }}
          >
            <label htmlFor="url">Enlace de Wikipedia del futbolista</label>
            <div className="field">
              <Link2 size={21} />
              <input
                name="url"
                id="url"
                required
                placeholder="https://es.wikipedia.org/wiki/..."
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
            <button disabled={busy} className="primary">
              {busy ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Buscando trayectoria…
                </>
              ) : (
                <>
                  Generar desafío
                  <ArrowRight size={21} />
                </>
              )}
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
        </div>
      </section>
      <section className="steps">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <article key={title}>
            <div className="badge">
              <Icon size={24} />
            </div>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
            <b>0{i + 1}</b>
          </article>
        ))}
      </section>
    </main>
  );
}
