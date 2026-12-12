import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Invalid, validate } from "../../../lib/model";
import { extract } from "../../../lib/wikipedia";
import { database } from "../../../lib/store";
import { digest, session } from "../../../lib/session";
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
async function body(req: NextRequest) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body
  )
    throw new Invalid("Se requiere JSON.");
  const reader = req.body.getReader(),
    chunks: Buffer[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((length += value.length) > 64000)
      throw new Invalid("Solicitud demasiado grande.");
    chunks.push(Buffer.from(value));
  }
  try {
    return z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(Buffer.concat(chunks).toString()));
  } catch {
    throw new Invalid("Datos inválidos.");
  }
}
const uuid = z.string().uuid();
async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await params;
    const [resource, id, action] = path,
      post = req.method === "POST";
    if (!["games", "players", "challenges"].includes(resource))
      return reply({ error: "Ruta inválida." }, 404);
    const origin = new URL(process.env.APP_URL || "http://localhost:3000")
      .origin;
    if (
      post &&
      req.headers.has("origin") &&
      req.headers.get("origin") !== origin
    )
      return reply({ error: "Origen inválido." }, 403);
    const input = post ? await body(req) : {};
    const db = database();
    const ip =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-real-ip") ||
      "local";
    if (
      !(await db.limit(
        digest(ip + ":" + resource),
        resource === "games" ? 80 : 12,
      ))
    )
      return reply({ error: "Demasiadas solicitudes. Esperá un minuto." }, 429);
    if (post && path.join("/") === "players/extract")
      return reply(await extract(z.string().parse(input.url)));
    if (resource === "challenges") {
      if (post && path.length === 1) {
        const key = await db.create(validate(input));
        return reply({ id: key, url: origin + "/jugar/" + key }, 201);
      }
      if (!post && path.length === 2 && (await db.exists(uuid.parse(id))))
        return reply({ id });
    }
    if (resource === "games") {
      const cookie = req.cookies.get("clubion")?.value;
      const { token, owner } = session(cookie);
      if (post && path.length === 1) {
        const response = reply(
          await db.start(owner, uuid.parse(input.challengeId)),
        );
        response.cookies.set("clubion", token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 31536000,
        });
        return response;
      }
      if (!cookie) return reply({ error: "Falta la sesión." }, 401);
      if (!post && path.length === 2)
        return reply(await db.play(owner, uuid.parse(id)));
      if (post && path.length === 3 && ["hint", "guess"].includes(action))
        return reply(
          await db.play(
            owner,
            uuid.parse(id),
            action,
            z.string().max(180).parse(input.value),
            z.number().int().nonnegative().parse(input.version),
          ),
        );
    }
    return reply({ error: "No encontramos el recurso." }, 404);
  } catch (e) {
    if (e instanceof Invalid) return reply({ error: e.message }, 400);
    if (e instanceof z.ZodError)
      return reply({ error: "Revisá los datos o el enlace." }, 400);
    return reply(
      {
        error: "No pudimos completar la operación. Intentá de nuevo más tarde.",
      },
      503,
    );
  }
}
export { handle as GET, handle as POST };
