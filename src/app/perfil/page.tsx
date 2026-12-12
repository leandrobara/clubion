"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { auth } from "../../lib/auth";
import { post } from "../../components/shared";
import type { database } from "../../lib/store";
type Profile = {
  nickname: string;
  avatar: string;
  games: Awaited<ReturnType<ReturnType<typeof database>["history"]>>;
};
export default function ProfilePage() {
  const [profile, set] = useState<Profile>(),
    [notice, say] = useState(""),
    [ready, show] = useState(false),
    [claim, target] = useState(""),
    [sending, send] = useState(false),
    [sent, delivered] = useState(false);
  useEffect(() => {
    const client = auth();
    const url = new URL(location.href);
    const id =
      url.searchParams.get("claim") || localStorage.getItem("claim") || "";
    const challenge = /^[a-f0-9-]{36}$/.test(id) ? id : "";
    async function load() {
      target(challenge);
      if (!client) throw Error("Cuentas temporalmente fuera de servicio.");
      const { data } = await client.getSession();
      if (data.session) {
        const result = await post<Profile>("profile", { claim: challenge });
        set(result);
        localStorage.removeItem("claim");
        history.replaceState(null, "", "/perfil");
        if (challenge)
          say(
            "Partida vinculada. Si ya jugaste, se conserva tu primer intento.",
          );
      } else {
        if (url.searchParams.has("code") || location.hash.includes("error"))
          say(
            "El enlace venció o se abrió en otro navegador. Pedí uno nuevo desde acá.",
          );
      }
    }
    load()
      .catch((e) => say(e.message))
      .finally(() => show(true));
  }, []);
  async function login(email: string) {
    const client = auth();
    if (!client || sending) return;
    send(true);
    say("");
    try {
      localStorage.setItem("claim", claim);
      const { error } = await client.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: location.origin + "/perfil",
          shouldCreateUser: true,
        },
      });
      if (error) {
        say(
          error.status === 429
            ? "Demasiados intentos. Esperá unos minutos antes de pedir otro enlace."
            : "No pudimos enviar el enlace. Revisá tu correo o seguí jugando como invitado.",
        );
        return;
      }
      delivered(true);
    } catch {
      say("Revisá tu conexión y volvé a intentar.");
    } finally {
      send(false);
    }
  }
  const played = profile?.games.filter((g) => g.status !== "in_progress") ?? [];
  const wins = played.filter((g) => g.status === "won");
  return (
    <main className="narrow">
      <section className="panel stack text-center">
        <h2>
          {profile ? profile.avatar + " " + profile.nickname : "Mi perfil"}
        </h2>
        {notice && <p role="status">{notice}</p>}
        {!ready ? (
          <p>Cargando…</p>
        ) : profile ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Jugadas", played.length],
                ["Aciertos", wins.length],
                [
                  "Efectividad",
                  played.length
                    ? Math.round((wins.length / played.length) * 100) + "%"
                    : "—",
                ],
                ["Puntos", played.reduce((n, g) => n + g.score, 0)],
                [
                  "Tiempo por acierto",
                  wins.length
                    ? Math.round(
                        wins.reduce((n, g) => n + (g.seconds ?? 0), 0) /
                          wins.length,
                      ) + " s"
                    : "—",
                ],
                [
                  "Sin pistas ni errores",
                  wins.filter((g) => g.score === 125).length,
                ],
              ].map(([k, v]) => (
                <div className="entry" key={k}>
                  <strong className="block text-xl">{v}</strong>
                  {k}
                </div>
              ))}
            </div>
            <details>
              <summary className="cursor-pointer">
                Editar perfil público
              </summary>
              <form
                className="stack mt-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    set(
                      await post<Profile>(
                        "profile",
                        Object.fromEntries(new FormData(e.currentTarget)),
                      ),
                    );
                    say("Perfil guardado.");
                  } catch (err) {
                    say((err as Error).message);
                  }
                }}
              >
                <input
                  name="nickname"
                  aria-label="Apodo"
                  defaultValue={profile.nickname}
                  required
                  minLength={3}
                  maxLength={20}
                />
                <small>De 3 a 20 letras, números o guiones bajos.</small>
                <select
                  name="avatar"
                  aria-label="Avatar"
                  className="entry"
                  defaultValue={profile.avatar}
                >
                  {["⚽", "🧤", "🏆", "🔥", "🦁", "⭐"].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
                <button className="primary">Guardar cambios</button>
              </form>
            </details>
            <h2>Historial</h2>
            {!profile.games.length && <p>Todavía no jugaste ningún desafío.</p>}
            {profile.games.map((g) => (
              <a
                className="entry text-left"
                key={g.id}
                href={"/jugar/" + g.id + "?resume=1"}
              >
                {g.name} · {new Date(g.date).toLocaleDateString("es-AR")}
                <div className="text-white">
                  {g.seconds === null
                    ? "Continuar →"
                    : (g.status === "won" ? "Acertaste" : "Perdiste") +
                      " · " +
                      g.score +
                      " pts · " +
                      g.seconds.toFixed(1) +
                      " s"}
                </div>
              </a>
            ))}
            <button
              onClick={async () => {
                const result = await auth()?.signOut({ scope: "local" });
                if (result?.error) say("No se pudo cerrar la sesión.");
                else location.reload();
              }}
            >
              Cerrar sesión
            </button>
          </>
        ) : (
          <>
            <p>
              {claim
                ? "Guardá esta partida y entrá al ranking."
                : "Guardá tu historial y competí con tus amigos."}{" "}
              Solo se publican tu apodo, avatar y resultado.
            </p>
            {sent ? (
              <div className="entry stack">
                <strong>Revisá tu correo</strong>
                <p>
                  Abrí el enlace en este mismo navegador para ingresar. Si no
                  aparece, revisá la carpeta de spam.
                </p>
                <button className="secondary" onClick={() => delivered(false)}>
                  Cambiar correo o pedir otro enlace
                </button>
              </div>
            ) : (
              <>
                <p>
                  Te mandamos un enlace para entrar sin contraseña. La primera
                  vez, al abrirlo activás tu cuenta.
                </p>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    login(String(new FormData(e.currentTarget).get("email")));
                  }}
                >
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="Tu correo"
                    aria-label="Tu correo"
                  />
                  <button className="primary" disabled={sending}>
                    {sending ? "Enviando…" : "Recibir enlace de acceso"}
                  </button>
                </form>
              </>
            )}
          </>
        )}
        {claim && (
          <a href={"/jugar/" + claim + "?resume=1"}>Volver al desafío</a>
        )}
        <Link href="/">Crear desafío</Link>
      </section>
    </main>
  );
}
