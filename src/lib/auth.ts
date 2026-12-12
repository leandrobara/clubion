import { createClient } from "@supabase/supabase-js";
let client: ReturnType<typeof createClient> | undefined;
export function auth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return;
  return (client ??= createClient(url, key, { auth: { flowType: "pkce" } }))
    .auth;
}
export async function headers(): Promise<Record<string, string>> {
  const client = auth();
  const token =
    client && (await client.getSession()).data.session?.access_token;
  return token ? { Authorization: "Bearer " + token } : {};
}
