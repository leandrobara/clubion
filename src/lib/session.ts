import { createHmac, randomBytes } from "node:crypto";
export function digest(input: string) {
  const secret = process.env.SESSION_SECRET;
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
