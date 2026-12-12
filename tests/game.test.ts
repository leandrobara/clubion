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
  remaining_lives: 4,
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
  for (const key of view(g, p).available)
    assert.equal(hint(g, key).remaining_lives, 3);
  const ordered = hint(g, "order");
  assert.equal(ordered.remaining_lives, 3);
  assert.deepEqual(
    view(ordered, p).clubs.map((c) => c.id),
    p.clubs.map((c) => c.id),
  );
  assert.throws(() => hint(ordered, "order"));
  assert.throws(() => hint(ordered, "facts"));
  const years = hint(ordered, "years");
  assert.equal(view(years, p).clubs[0].start, 1996);
  assert.throws(() => hint(years, "years"));
  assert.equal(guess(years, "roman").score, 80);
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
test("tres pistas y una última vida solo para arriesgar", () => {
  assert.equal(view(g, p).initial, 4);
  const last = hint(hint(hint(g, "order"), "years"), "titles");
  assert.equal(last.remaining_lives, 1);
  assert.deepEqual(view(last, p).available, []);
  assert.throws(() => hint(last, "nationalities"));
  assert.equal(guess(last, "roman").score, 70);
  assert.equal(guess(last, "otro").status, "lost");
});
test("última oportunidad y estados terminales", () => {
  const a = guess(guess(guess(g, "otro"), "otro"), "otro");
  assert.deepEqual(view(a, p).available, []);
  assert.throws(() => hint(a, "order"));
  assert.throws(() => hint(a, "years"));
  assert.equal(guess(a, "roman").score, 80);
  const lost = guess(a, "otro");
  assert.equal(lost.status, "lost");
  assert.equal(lost.score, 0);
  assert.equal(view(lost, p).name, p.name);
  assert.throws(() => guess(lost, "roman"));
  assert.throws(() => hint(lost, "years"));
});

test("clubes ocultos estables, independientes del orden y de los años", () => {
  const names = (game: Game) =>
    view(game, p)
      .clubs.filter((c) => c.name)
      .map((c) => c.id)
      .sort();
  assert.equal(names(g).length, 2);
  for (const k of ["order", "years"])
    assert.deepEqual(names(hint(g, k)), names(g));
  const all = hint(g, "clubs");
  assert.equal(names(all).length, 4);
  assert.throws(() => hint(all, "clubs"));
  assert.equal(names(guess(g, "roman")).length, 4);
});
test("tandas de clubes y costo según la longitud de la trayectoria", () => {
  for (const [n, initial] of [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 2],
    [7, 3],
    [9, 3],
    [10, 4],
  ]) {
    const clubs = Array.from({ length: n }, (_, i) => ({
      ...p.clubs[0],
      id: String(i),
      name: "Equipo-" + i + "!",
    }));
    const player = { ...p, clubs };
    let game = { ...g, shuffled_club_ids: shuffle(player) };
    for (let step = 0; step < 3; step++) {
      const state = view(game, player);
      const count = Math.min(n, initial * (step + 1));
      assert.equal(state.clubs.filter((c) => c.name).length, count);
      assert.equal(state.lives, 4 - step);
      assert.equal(state.paid, step);
      for (const c of state.clubs)
        if (!c.name)
          assert.ok(!JSON.stringify(state).includes(clubs[Number(c.id)].name));
      if (count === n) {
        assert.ok(!state.available.includes("clubs"));
        break;
      }
      assert.equal(state.nextClubs, Math.min(initial, n - count));
      game = move(game, player, "hint", "clubs");
    }
  }
});

test("lee Año en singular con países compartidos y excluye al entrenador", () => {
  const header = "<tr><th>Club</th><th>País</th><th>Año</th></tr>";
  const result = parseCareer(
    `<p>Fútbol</p>
    <h3>Como entrenador</h3><table class="wikitable">${header}
    <tr><td>Otro</td><td>Paraguay</td><td>2012</td></tr></table>
    <h3>Como jugador</h3><table class="wikitable">${header}
    <tr><td>Rosario Central</td><td rowspan="2">Argentina</td><td>1994-1995</td></tr>
    <tr><td>River Plate</td><td>1995-1998</td></tr></table>`,
    url,
  );
  assert.deepEqual(
    result.clubs.map((c) => c.name),
    ["Rosario Central", "River Plate"],
  );
});

test("agrupa temporadas por etapa, sin países, totales ni estadísticas", () => {
  const result = parseCareer(
    `<p>Fútbol</p><h3>Como jugador</h3>
    <table class="wikitable">
    <tr><th>Club</th><th>Div</th><th>Temporada</th><th>Liga</th><th>Total</th></tr>
    <tr><td rowspan="3">Ferro<br>Argentina</td><td rowspan="2">1ª</td><td>1993-94</td><td>20</td><td>20</td></tr>
    <tr><td>1994-95</td><td>18</td><td>18</td></tr>
    <tr><td colspan="2">Total club</td><td>38</td><td>38</td></tr>
    <tr><td>Boca</td><td>1ª</td><td>1996</td><td>1</td><td>1</td></tr>
    <tr><td>Ferro</td><td>2ª</td><td>2010</td><td>6</td><td>6</td></tr>
    </table>`,
    url,
  );
  assert.deepEqual(
    result.clubs.map((c) => [c.name, c.startYear, c.endYear]),
    [
      ["Ferro", 1993, 1995],
      ["Boca", 1996, 1996],
      ["Ferro", 2010, 2010],
    ],
  );
});
