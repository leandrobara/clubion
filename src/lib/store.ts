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
    async identity(token: string) {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user || data.user.is_anonymous) return null;
      return data.user.id;
    },
    async profile(
      owner_hash: string,
      changes?: { nickname: string; avatar: string },
    ) {
      const { error } = await db.from("profiles").upsert(
        {
          owner_hash,
          ...(changes ?? { nickname: "Crack_" + owner_hash.slice(0, 10) }),
        },
        { ignoreDuplicates: !changes },
      );
      if (error?.code === "23505")
        throw new Invalid("Ese apodo ya está en uso.");
      if (error) throw error;
      return (
        await db
          .from("profiles")
          .select("nickname,avatar")
          .eq("owner_hash", owner_hash)
          .single()
          .throwOnError()
      ).data;
    },
    async claim(owner_hash: string, guest: string, challenge_id: string) {
      const { error } = await db
        .from("games")
        .update({ owner_hash })
        .match({ challenge_id, owner_hash: guest });
      if (error && error.code !== "23505") throw error;
    },
    async history(owner: string) {
      const games = [];
      for (let start = 0; ; start += 500) {
        const { data } = await db
          .from("games")
          .select(
            "challenge_id,created_at,finished_at,status,score,challenges(player_data->>name)",
          )
          .eq("owner_hash", owner)
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, start + 499)
          .throwOnError();
        games.push(
          ...data.map((g) => ({
            id: g.challenge_id,
            name: g.finished_at
              ? (g.challenges as unknown as { name: string }).name
              : "En juego",
            date: g.finished_at ?? g.created_at,
            status: g.status,
            score: g.score,
            seconds: g.finished_at
              ? Math.max(
                  0,
                  (Date.parse(g.finished_at) - Date.parse(g.created_at)) / 1000,
                )
              : null,
          })),
        );
        if (data.length < 500) return games;
      }
    },
    async ranking(challenge_id: string, owner: string) {
      const fields =
        "nickname,avatar,score,seconds,place,remaining_lives,owner_hash";
      const query = () =>
        db.from("standings").select(fields).eq("challenge_id", challenge_id);
      const { data } = await query().order("place").limit(10).throwOnError();
      if (data.length === 10 && !data.some((r) => r.owner_hash === owner)) {
        const mine = await query()
          .eq("owner_hash", owner)
          .maybeSingle()
          .throwOnError();
        if (mine.data) data.push(mine.data);
      }
      return data.map(({ owner_hash, ...r }) => ({
        ...r,
        mine: owner_hash === owner,
      }));
    },
    async create(p: Player, creator_hash: string) {
      return (
        await db
          .from("challenges")
          .insert({
            creator_hash,
            wikipedia_url: p.wikipediaUrl,
            player_data: p,
          })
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
    async start(owner_hash: string, challenge_id: string, guest: string) {
      const { data: c } = await db
        .from("challenges")
        .select("creator_hash")
        .eq("id", challenge_id)
        .maybeSingle()
        .throwOnError();
      const eligible =
        !!c && c.creator_hash !== guest && c.creator_hash !== owner_hash;
      const p = await player(challenge_id);
      const { error } = await db
        .from("games")
        .insert({
          eligible,
          challenge_id,
          owner_hash,
          shuffled_club_ids: shuffle(p),
        });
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
