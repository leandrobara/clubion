import { createHmac, randomBytes } from "node:crypto";
export function digest(input: string) {
  let secret = process.env.SESSION_SECRET;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret && process.env.VERCEL_ENV === "production" && key && key.length >= 32) {
    secret = createHmac("sha256", key).update("clubion/session/v1").digest("hex");
  }
  if (!secret || secret.length < 32) throw Error("SESSION_SECRET");
  return createHmac("sha256", secret).update(input).digest("hex");
}
export function session(cookie?: string) {
  const token =
    cookie && /^[a-f0-9]{64}$/.test(cookie)
      ? cookie
      : randomBytes(32).toString("hex");
  return { token, owner: digest("session:" + token) };
}
