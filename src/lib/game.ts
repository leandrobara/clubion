import { createHash, randomInt } from "node:crypto";
import { Invalid, normalize, type Player } from "./model";
export type Game = {
  created_at?: string;
  initial_lives?: number;
  id: string;
  version: number;
  remaining_lives: number;
  shuffled_club_ids: string[];
  chronological_order_revealed: boolean;
  revealed_hints: Record<string, string>;
  wrong_attempts: number;
  paid_hints_count: number;
  score: number | null;
  status: "in_progress" | "won" | "lost";
  finished_at: string | null;
};
export function shuffle(p: Player) {
  const ids = p.clubs.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}
function options(p: Player): Record<string, string[]> {
  return {
    order: ["Orden cronológico"],
    years: p.clubs.some((c) => c.startYear || c.endYear || c.isCurrent)
      ? ["Años de permanencia"]
      : [],
    nationalities: p.nationalities,
    nationalTeams: p.nationalTeams,
    titles: p.titles,
    nicknames: p.nicknames,
    facts: p.facts,
  };
}
function clubProgress(g: Game) {
  const total = g.shuffled_club_ids.length;
  const batch = Math.ceil(total / (total <= 4 ? 2 : 3));
  const visible = Math.min(
    total,
    batch * (1 + Number(g.revealed_hints.clubs ?? 0)),
  );
  return { visible, next: Math.min(batch, total - visible) };
}

// Independent from display order, stable across reloads and chronological sorting.
function visibleIds(g: Game) {
  const ranked = g.shuffled_club_ids
    .map((id) => ({
      id,
      rank: createHash("sha256")
        .update(g.id + ":" + id)
        .digest("hex"),
    }))
    .sort((a, b) => a.rank.localeCompare(b.rank));
  return new Set(ranked.slice(0, clubProgress(g).visible).map((c) => c.id));
}
function available(g: Game, p: Player) {
  if (g.status !== "in_progress" || g.remaining_lives <= 1) return [];
  const keys = Object.entries(options(p))
    .filter(
      ([key, values]) =>
        values.length &&
        (key === "order"
          ? !g.chronological_order_revealed
          : !Object.hasOwn(g.revealed_hints, key)),
    )
    .map(([key]) => key);
  if (clubProgress(g).next) keys.unshift("clubs");
  return keys;
}
export function move(input: Game, p: Player, action: string, value: string) {
  const g = structuredClone(input);
  if (g.status !== "in_progress") throw new Invalid("La partida terminó.");
  if (action === "hint") {
    if (!available(g, p).includes(value))
      throw new Invalid("Pista no disponible.");
    if (value === "order") g.chronological_order_revealed = true;
    else if (value === "clubs")
      g.revealed_hints.clubs = String(Number(g.revealed_hints.clubs ?? 0) + 1);
    else {
      const values = options(p)[value];
      g.revealed_hints[value] = ["nationalities", "nationalTeams"].includes(
        value,
      )
        ? values.join(", ")
        : values[randomInt(values.length)];
    }
    g.paid_hints_count++;
    g.remaining_lives--;
  } else if (action === "guess") {
    const key = normalize(value);
    if (!key) throw new Invalid("Escribí una respuesta.");
    if (
      [p.name, p.fullName || "", ...p.aliases].some((a) => normalize(a) === key)
    ) {
      g.status = "won";
      g.score =
        100 -
        10 * g.paid_hints_count -
        15 * g.wrong_attempts +
        (g.paid_hints_count ? 0 : 25);
    } else {
      g.wrong_attempts++;
      if (--g.remaining_lives === 0) {
        g.status = "lost";
        g.score = 0;
      }
    }
  } else throw new Invalid("Acción inválida.");
  if (g.status !== "in_progress") g.finished_at = new Date().toISOString();
  g.version++;
  return g;
}
export function view(g: Game, p: Player) {
  const done = g.status !== "in_progress";
  const {
    id,
    version,
    status,
    remaining_lives: lives,
    wrong_attempts: errors,
    paid_hints_count: paid,
    score,
    revealed_hints: hints,
    chronological_order_revealed: ordered,
  } = g;
  const visible = visibleIds(g);
  const clubs = (
    done || ordered
      ? p.clubs
      : g.shuffled_club_ids.map((key) => p.clubs.find((c) => c.id === key)!)
  ).map((c) => ({
    id: c.id,
    name: done || visible.has(c.id) ? c.name : null,
    ...(done || hints.years
      ? { start: c.startYear, end: c.endYear, current: c.isCurrent }
      : {}),
    ...(done ? { loan: c.isLoan } : {}),
  }));
  return {
    id,
    version,
    status,
    lives,
    errors,
    paid,
    score,
    hints,
    ordered,
    clubs,
    initial: g.initial_lives ?? 4,
    elapsed: Math.max(
      0,
      (g.finished_at ? Date.parse(g.finished_at) : Date.now()) -
        (g.created_at ? Date.parse(g.created_at) : Date.now()),
    ),
    nextClubs: done ? 0 : clubProgress(g).next,
    available: available(g, p),
    ...(done ? { name: p.name, url: p.wikipediaUrl } : {}),
  };
}
export type State = ReturnType<typeof view>;
