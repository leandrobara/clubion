import { headers } from "../lib/auth";
import { useState } from "react";
import { Copy, Share2, MessageCircle } from "lucide-react";
export async function post<T>(path: string, data: unknown): Promise<T> {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { ...(await headers()), "Content-Type": "application/json" },
    body: JSON.stringify(data),
  }).catch(() => {
    throw Error("Revisá tu conexión y volvé a intentar.");
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Intentá de nuevo.");
  return result;
}
export function Share({ url, result }: { url: string; result?: string }) {
  const [notice, set] = useState("");
  const message =
    "¿Cuánto sabés de fútbol? Te desafío a adivinar este jugador en Clubion ⚽";
  const wa = (text: string) =>
    "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
  async function share(text: string) {
    if (!navigator.share) return window.open(wa(text), "_blank", "noopener");
    try {
      await navigator.share({ text, url });
    } catch (e) {
      if ((e as Error).name !== "AbortError") window.location.assign(wa(text));
    }
  }
  return (
    <div className="stack">
      <input
        readOnly
        aria-label="Enlace público"
        value={url}
        onClick={(e) => e.currentTarget.select()}
      />
      <button className="primary" onClick={() => share(message)}>
        <Share2 />
        Compartir desafío
      </button>
      {result && (
        <button className="secondary" onClick={() => share(result)}>
          Compartir resultado
        </button>
      )}
      <a
        className="secondary"
        href={wa(message)}
        target="_blank"
        rel="noopener"
      >
        <MessageCircle />
        Compartir por WhatsApp
      </a>
      <button
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set("¡Copiado!");
          } catch {
            set("Seleccioná y copiá el enlace de arriba.");
          }
        }}
      >
        <Copy />
        {notice || "Copiar enlace"}
      </button>
    </div>
  );
}
