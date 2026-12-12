import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extract, parseCareer } from "../src/lib/wikipedia";
import { article, validate } from "../src/lib/model";
import { move, shuffle, view, type Game } from "../src/lib/game";
const fixture = (s: string) => readFileSync("tests/" + s, "utf8");
const url = "https://es.wikipedia.org/wiki/Juan_Rom%C3%A1n_Riquelme";
const p = validate({
  ...parseCareer(fixture("es.html"), url),
  titles: ["Copa", "Liga"],
  aliases: ["Román"],
});
const g: Game = {
  id: crypto.randomUUID(),
  version: 0,
  status: "in_progress",
  wrong_attempts: 0,
  paid_hints_count: 0,
  remaining_lives: 3,
  score: null,
  finished_at: null,
  chronological_order_revealed: false,
  shuffled_club_ids: shuffle(p),
  revealed_hints: {},
};
const hint = (game: Game, k: string) => move(game, p, "hint", k);
const guess = (game: Game, v: string) => move(game, p, "guess", v);
test("etapas, cesión y deduplicación", () => {
  assert.deepEqual(
    p.clubs.map((c) => c.name),
    ["Boca Juniors", "Barcelona", "Villarreal", "Boca Juniors"],
  );
  assert.ok(p.clubs[2].isLoan);
});
test("vigente, selección mayor y etapas excluidas", () => {
  const a = parseCareer(
    fixture("en.html"),
    "https://en.wikipedia.org/wiki/Test",
  );
  assert.equal(a.clubs.length, 1);
  assert.equal(a.clubs[0].endYear, null);
  assert.ok(a.clubs[0].isCurrent);
  assert.deepEqual(a.nationalTeams, ["Brazil"]);
});
test("rechaza artículos incompletos y enlaces externos", () => {
  assert.throws(() => parseCareer("<p>Fútbol</p>", url));
  for (const s of [
    "https://es.wikipedia.org.evil/wiki/Test",
    "http://localhost",
    "https://en.wikipedia.org/wiki/%2f%2fevil",
    url + "/%",
  ])
    assert.throws(() => article(s));
  assert.throws(() => validate({ ...p, facts: ["Es Juan Román Riquelme"] }));
});
test("consulta ambas fuentes y maneja fallos", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (uri: string) =>
      new Response(fixture(uri.includes("wikidata") ? "data.json" : "es.html")),
  );
  assert.deepEqual((await extract(url)).aliases, ["Román"]);
  mock.mock.mockImplementation(async () => new Response("", { status: 503 }));
  await assert.rejects(extract(url), /Wikipedia/);
});
test("estado inicial seguro y estable", () => {
  const state = view(g, p);
  assert.deepEqual(
    state.clubs.map((c) => c.id),
    g.shuffled_club_ids,
  );
  assert.deepEqual(
    new Set(g.shuffled_club_ids),
    new Set(p.clubs.map((c) => c.id)),
  );
  assert.deepEqual(state, view(g, p));
  assert.ok(state.clubs.every((c) => Object.keys(c).length === 2));
  assert.doesNotMatch(JSON.stringify(state), /Riquelme|Argentina|wiki|Copa/);
});
test("requisitos, costo, años y título persistente", () => {
  for (const key of view(g,p).available) assert.equal(hint(g,key).remaining_lives,2);
  const ordered = hint(g, "order");
  assert.equal(ordered.remaining_lives, 2);
  assert.deepEqual(
    view(ordered, p).clubs.map((c) => c.name),
    p.clubs.map((c) => c.name),
  );
  assert.throws(() => hint(ordered, "order"));
  assert.throws(() => hint(ordered, "facts"));
  const years = hint(ordered, "years");
  assert.equal(view(years, p).clubs[0].start, 1996);
  assert.throws(() => hint(years, "years"));
  assert.equal(guess(years,"roman").score,80);
  const title = hint(g, "titles");
  assert.ok(p.titles.includes(title.revealed_hints.titles));
  assert.equal(
    view(title, p).hints.titles,
    view(guess(title, "otro"), p).hints.titles,
  );
  assert.equal(guess(title, "román").score, 90);
});
test("respuestas y bonificaciones", () => {
  assert.throws(() => guess(g, " ... "));
  assert.equal(guess(g, "  JUAN-romAn   Riquelme!").score, 125);
  const miss = guess(g, "Juan");
  assert.equal(guess(miss, "roman").score, 110);
  const paid = hint(g, "nationalities");
  assert.equal(guess(paid, "roman").score, 90);
  assert.equal(guess(guess(paid, "Juan"), "roman").score, 75);
});
test("última oportunidad y estados terminales", () => {
  const a = guess(guess(g,"otro"),"otro");
  assert.deepEqual(view(a,p).available, []);
  assert.throws(() => hint(a,"order"));
  assert.throws(() => hint(a, "years"));
  assert.equal(guess(a, "roman").score, 95);
  const lost = guess(a, "otro");
  assert.equal(lost.status, "lost");
  assert.equal(lost.score, 0);
  assert.equal(view(lost, p).name, p.name);
  assert.throws(() => guess(lost, "roman"));
  assert.throws(() => hint(lost, "years"));
});
