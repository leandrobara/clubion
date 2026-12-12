import { load } from "cheerio";
import { article, Invalid, validate, normalize, type Player } from "./model";
const clean = (s: string) =>
  s
    .replace(/[\u200b-\u200f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const excluded =
  /juvenil|formativas|inferiores|entrenador|técnico|selección|youth|manager|coach|\b(?:sub|u)[ -]?\d{2}\b|olímpic/i;
export function parseCareer(html: string, url: string) {
  const { title, lang } = article(url);
  const $ = load(html);
  $("sup,style,script,.mw-editsection,.noprint,.flagicon,.sortkey").remove();
  $("br").replaceWith("|");
  const box = $(".infobox,.infobox_v2,.vcard").first();
  if (
    !/fútbol|football|soccer|futbolista/i.test(
      box.text() + " " + $("p").slice(0, 6).text(),
    )
  )
    throw new Invalid(
      "No pudimos identificar a un futbolista en ese artículo.",
    );
  const name = clean(
    box.find("caption").first().text() ||
      (lang === "es" ? box.find("tr").first().text() : "") ||
      title.replace(/ \(.+\)$/, ""),
  );
  const clubs: Omit<Player["clubs"][number], "id" | "order">[] = [];
  const nationalTeams: string[] = [],
    titles: string[] = [],
    facts: string[] = [];
  let fullName: string | null = null,
    nationalities: string[] = [],
    nicknames: string[] = [],
    mode = "";
  function add(team: string, period: string) {
    const dates = period.match(
      /((?:18|19|20)\d\d)\s*(?:([-–—−/]|hasta| a )\s*(\d{4}|\d{2})?)?/,
    );
    if (!dates || excluded.test(team) || /^(total|nota)/i.test(team)) return;
    const name = clean(
      team
        .replace(/[→➝↪]/g, "")
        .replace(/\((?:loan|cedido|cesión|préstamo|c\.)\)/gi, ""),
    );
    if (!name) return;
    const startYear = +dates[1],
      isCurrent =
        !!(dates[2] && !dates[3]) || /actualidad|presente?|act\./i.test(period);
    let endYear = isCurrent ? null : Number(dates[3] || startYear);
    if (endYear !== null && endYear < 100)
      endYear +=
        Math.floor(startYear / 100) * 100 +
        (endYear < startYear % 100 ? 100 : 0);
    if (
      !clubs.some(
        (c) =>
          c.name === name && c.startYear === startYear && c.endYear === endYear,
      )
    )
      clubs.push({
        name,
        startYear,
        endYear,
        isCurrent,
        isLoan: /→|➝|↪|loan|cedido|cesión|préstamo|\(c\.\)/i.test(
          team + period,
        ),
      });
  }
  box.find("tr").each((_, row) => {
    const cells = $(row)
      .children("td,th")
      .map((_, e) => clean($(e).text()))
      .get();
    const [label = "", value = ""] = cells;
    if (cells.length === 1) {
      mode = /^Senior career/i.test(label)
        ? "clubs"
        : /^International career|^National team/i.test(label)
          ? "teams"
          : /^Trayectoria|^Clubes/i.test(label)
            ? "list"
            : "";
      return;
    }
    if (/^full name|^nombre completo/i.test(label)) fullName = value || null;
    if (/^nacionalidad|^nationality/i.test(label))
      nationalities = value.split("|").map(clean).filter(Boolean);
    if (/^apodo/i.test(label))
      nicknames = value.split(/[|,]/).map(clean).filter(Boolean);
    if (/^selección$/i.test(label) && value && !excluded.test(value))
      nationalTeams.push(value.replace(/^[A-Z]{3} /, ""));
    if (/^posición|^position/i.test(label) && value) {
      const positions: Record<string, string> = {
        striker: "delantero",
        forward: "delantero",
        midfielder: "mediocampista",
        defender: "defensor",
        goalkeeper: "arquero",
        winger: "extremo",
      };
      const position = lang === "es" ? value : positions[value.toLowerCase()];
      if (position) facts.push("Posición: " + position);
    }
    if (/^\d{4}/.test(label) && mode === "clubs") add(value, label);
    if (
      /^\d{4}/.test(label) &&
      mode === "teams" &&
      value &&
      !excluded.test(value)
    )
      nationalTeams.push(value);
    if (mode === "list" && value) add(label, value);
  });
  if (!clubs.length)
    box.find("li").each((_, el) => {
      const t = clean($(el).text()),
        m = t.match(/^(.+?)\s*\((\d{4}[^)]*)\)/);
      const heading = $(el)
        .closest("tr")
        .prevAll("tr")
        .filter(
          (_, r) => $(r).children().length === 1 && !$(r).find("li").length,
        )
        .first()
        .text();
      if (
        m &&
        !excluded.test(heading) &&
        !excluded.test(t) &&
        !excluded.test($(el).closest("ul").prev().text())
      )
        add(m[1], m[2] + t.slice(m[0].length));
    });
  let honours = false,
    playing = true,
    staff = false;
  $("h2,h3,h4,dt,b,table.wikitable,li").each((_, el) => {
    const e = $(el),
      t = clean(e.text());
    if (e.is("h2,h3,h4")) staff = excluded.test(t);
    if (e.is("h2")) {
      honours = /^(palmarés|honours|honors)/i.test(t);
      playing = true;
    }
    if (honours && e.is("dt,b") && /^individual/i.test(t)) playing = false;
    if (
      e.is("h3,h4") &&
      /como (?:vice|presidente|entrenador|dirigente)|manager|individual|amistosos|otros logros/i.test(
        t,
      )
    )
      playing = false;
    if (e.is("table")) {
      const rows = e.find("tr"),
        head = rows
          .first()
          .children()
          .map((_, c) => clean($(c).text()))
          .get();
      const clubTable =
        !staff &&
        !clubs.length &&
        /^(club|equipo)$/i.test(head[0]) &&
        !excluded.test(e.find("caption").text());
      const season = head.findIndex((h) => /^temporada$/i.test(h));
      const stats = clubTable && season > 0 && season < head.length - 1;
      const fallback =
        clubTable &&
        !stats &&
        /temporada|años?|per[ií]odo/i.test(head.at(-1) || "") &&
        head.length <= 4;
      if (stats) {
        // Track merged cells only up to the season column.
        const occupiedUntil: number[] = [];
        let team = "";
        let first = "";
        let last = "";
        function finishStage() {
          if (first) add(team, first + "-" + last);
          first = last = "";
        }
        rows.each((i, row) => {
          let column = 0;
          $(row)
            .children("td,th")
            .each((_, cell) => {
              while (occupiedUntil[column] > i) column++;
              if (column > season) return false;
              const value = clean($(cell).text());
              const width = Number($(cell).attr("colspan")) || 1;
              if (column === 0) {
                finishStage();
                team = width === 1 ? value.split("|")[0] : "";
              }
              if (column === season && team && width === 1) {
                const years = value.match(
                  /^(\d{4})(?:\s*[-–—−/]\s*(\d{4}|\d{2}))?$/,
                );
                if (years) {
                  first ||= years[1];
                  last = years[2] || years[1];
                }
              }
              const until = i + (Number($(cell).attr("rowspan")) || 1);
              for (let j = 0; j < width && column <= season; j++)
                occupiedUntil[column++] = until;
            });
        });
        finishStage();
      }
      rows.slice(1).each((_, r) => {
        const cells = $(r)
          .children()
          .map((_, c) => clean($(c).text()))
          .get();
        if (fallback) add(cells[0] || "", cells.at(-1) || "");
        if (
          honours &&
          playing &&
          /^título/i.test(head[0]) &&
          cells.length &&
          !excluded.test(cells.join(" ")) &&
          /\d{4}/.test(cells.at(-1)!)
        )
          titles.push(cells[0] + " " + cells.at(-1));
      });
    }
    if (
      honours &&
      playing &&
      lang === "en" &&
      e.is("li") &&
      !excluded.test(t) &&
      /:.*\d{4}/.test(t) &&
      t.length < 150 &&
      !/runner.up|medal|third place/i.test(t)
    )
      titles.push(t.split(/[:;]/)[0]);
  });
  if (!clubs.length)
    throw new Invalid(
      "No encontramos una trayectoria profesional. Probá el artículo en otro idioma.",
    );
  if (
    clubs.length > 1 &&
    clubs.every((c, i) => !i || c.startYear! <= clubs[i - 1].startYear!) &&
    clubs[0].startYear! > clubs.at(-1)!.startYear!
  )
    clubs.reverse();
  return {
    name,
    fullName,
    aliases: [] as string[],
    nationalities,
    nationalTeams,
    titles: [...new Set(titles)].slice(0, 80),
    nicknames,
    facts,
    clubs,
    wikipediaUrl: url,
  };
}
async function read(url: string) {
  const response = await fetch(url, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6500),
    headers: {
      "User-Agent":
        process.env.WIKIMEDIA_USER_AGENT ||
        "Clubion/1.0 (https://clubion.vercel.app)",
    },
  });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader(),
    chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > 6500000) {
      await reader.cancel();
      throw Error();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString();
}
export async function extract(url: string) {
  const { lang, title } = article(url),
    host = "https://" + lang + ".wikipedia.org",
    slug = encodeURIComponent(title.replaceAll(" ", "_"));
  const data = read(
    "https://www.wikidata.org/w/api.php?" +
      new URLSearchParams({
        action: "wbgetentities",
        format: "json",
        sites: lang + "wiki",
        titles: title,
        props: "aliases|claims",
        languages: "es|en",
      }),
  )
    .then((s) => JSON.parse(s).entities)
    .catch(() => null);
  const html = await read(host + "/api/rest_v1/page/html/" + slug)
    .catch(() => read(host + "/wiki/" + slug))
    .catch(() => {
      throw new Invalid(
        "No pudimos consultar Wikipedia. Verificá el enlace o intentá más tarde.",
      );
    });
  const p = parseCareer(html, url);
  const entities = await data;
  const entity = entities?.[Object.keys(entities)[0]];
  const visible = [
    ...p.nicknames,
    ...p.facts,
    ...p.titles,
    ...p.clubs.map((c) => c.name),
    ...p.nationalities,
    ...p.nationalTeams,
  ];
  for (const { value } of entity?.aliases?.[lang] || []) {
    if (
      value.length >= 3 &&
      value.length < 100 &&
      normalize(value) !== normalize(p.name) &&
      !visible.some((s) => normalize(s).includes(normalize(value)))
    )
      p.aliases.push(value);
    if (p.aliases.length >= 12) break;
  }
  const ids = (entity?.claims?.P27 || [])
    .map(
      (c: { mainsnak: { datavalue?: { value: { id: string } } } }) =>
        c.mainsnak.datavalue?.value.id,
    )
    .filter((id: string) => /^Q\d+$/.test(id))
    .slice(0, 8);
  if (!p.nationalities.length && ids.length) {
    const countries = await read(
      "https://www.wikidata.org/w/api.php?" +
        new URLSearchParams({
          action: "wbgetentities",
          format: "json",
          ids: ids.join("|"),
          props: "labels",
          languages: "es",
        }),
    )
      .then((s) => JSON.parse(s).entities)
      .catch(() => null);
    p.nationalities = ids
      .map((id: string) => countries?.[id]?.labels?.es?.value)
      .filter(Boolean);
  }
  p.nicknames = p.nicknames.filter(
    (n) => !normalize(n).includes(normalize(p.name)),
  );
  return validate(p);
}
