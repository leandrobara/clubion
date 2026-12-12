import { appUrl } from "../../../lib/origin";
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
    if (
      !["games", "profile", "ranking", "players", "challenges"].includes(
        resource,
      )
    )
      return reply({ error: "Ruta inválida." }, 404);
    const origin = appUrl().origin;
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
        ["games", "profile", "ranking"].includes(resource) ? 80 : 12,
      ))
    )
      return reply({ error: "Demasiadas solicitudes. Esperá un minuto." }, 429);
    if (post && path.join("/") === "players/extract")
      return reply(await extract(z.string().parse(input.url)));
    const cookie = req.cookies.get("clubion")?.value;
    const { token, owner: guest } = session(cookie);
    const bearer = req.headers.get("authorization");
    const uid = bearer
      ? await db.identity(bearer.replace(/^Bearer /, ""))
      : null;
    if (bearer && !uid)
      return reply({ error: "Sesión vencida. Volvé a ingresar." }, 401);
    const owner = uid ? digest("account:" + uid) : guest;
    if (resource === "profile") {
      if (!uid) return reply({ error: "Iniciá sesión." }, 401);
      const profile = await db.profile(
        owner,
        post && input.nickname !== undefined
          ? z
              .object({
                nickname: z
                  .string()
                  .trim()
                  .regex(/^[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]{3,20}$/),
                avatar: z.enum(["⚽", "🧤", "🏆", "🔥", "🦁", "⭐"]),
              })
              .parse(input)
          : undefined,
      );
      if (post && input.claim && cookie)
        await db.claim(owner, guest, uuid.parse(input.claim));
      return reply({ ...profile, games: await db.history(owner) });
    }
    if (resource === "ranking" && !post)
      return reply(await db.ranking(uuid.parse(id), owner));
    if (resource === "challenges") {
      if (post && path.length === 1) {
        const key = await db.create(validate(input), owner);
        const r = reply({ id: key, url: origin + "/jugar/" + key }, 201);
        if (!cookie)
          r.cookies.set("clubion", token, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 31536000,
            path: "/",
          });
        return r;
      }
      if (!post && path.length === 2 && (await db.exists(uuid.parse(id))))
        return reply({ id });
    }
    if (resource === "games") {
      if (post && path.length === 1) {
        if (uid) await db.profile(owner);
        const response = reply(
          await db.start(owner, uuid.parse(input.challengeId), guest),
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
      if (!cookie && !uid) return reply({ error: "Falta la sesión." }, 401);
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
