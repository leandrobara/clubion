import { createClient } from "@supabase/supabase-js";
import { Invalid, type Player } from "./model";
import { move, shuffle, view, type Game } from "./game";
export function database() {
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  async function player(id: string): Promise<Player> {
    const { data } = await db
      .from("challenges")
      .select("player_data")
      .eq("id", id)
      .maybeSingle()
      .throwOnError();
    if (!data) throw new Invalid("No encontramos ese desafío.");
    return data.player_data;
  }
  async function owned(
    owner: string,
    id: string,
  ): Promise<Game & { challenge_id: string }> {
    const { data } = await db
      .from("games")
      .select("*")
      .eq("owner_hash", owner)
      .eq("id", id)
      .maybeSingle()
      .throwOnError();
    if (!data)
      throw new Invalid("Partida no disponible. Volvé a abrir el enlace.");
    return data;
  }
  return {
    async limit(key_hash: string, ceiling_hits: number) {
      return (
        await db.rpc("consume", { key_hash, ceiling_hits }).throwOnError()
      ).data;
    },
    async create(p: Player) {
      return (
        await db
          .from("challenges")
          .insert({ wikipedia_url: p.wikipediaUrl, player_data: p })
          .select("id")
          .single()
          .throwOnError()
      ).data.id;
    },
    async exists(id: string) {
      return (
        await db
          .from("challenges")
          .select("id")
          .eq("id", id)
          .maybeSingle()
          .throwOnError()
      ).data;
    },
    async start(owner_hash: string, challenge_id: string) {
      const p = await player(challenge_id);
      const { error } = await db
        .from("games")
        .insert({ challenge_id, owner_hash, shuffled_club_ids: shuffle(p) });
      if (error && error.code !== "23505") throw error;
      const { data } = await db
        .from("games")
        .select("*")
        .match({ challenge_id, owner_hash })
        .single()
        .throwOnError();
      return view(data, p);
    },
    async play(
      owner: string,
      id: string,
      action?: string,
      value = "",
      version?: number,
    ) {
      const game = await owned(owner, id);
      const p = await player(game.challenge_id);
      if (!action || game.version !== version) return view(game, p);
      // Compare-and-swap: only one request can consume this version.
      const next = move(game, p, action, value);
      const {
        version: v,
        status,
        score,
        remaining_lives,
        wrong_attempts,
        paid_hints_count,
        revealed_hints,
        chronological_order_revealed,
        finished_at,
      } = next;
      const { data } = await db
        .from("games")
        .update({
          version: v,
          status,
          score,
          remaining_lives,
          wrong_attempts,
          paid_hints_count,
          revealed_hints,
          chronological_order_revealed,
          finished_at,
          updated_at: new Date().toISOString(),
        })
        .match({ id, owner_hash: owner, version })
        .select("id")
        .maybeSingle()
        .throwOnError();
      return view(data ? next : await owned(owner, id), p);
    },
  };
}
