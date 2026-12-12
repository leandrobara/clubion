import { z } from "zod";
export class Invalid extends Error {}
export function article(url: string) {
  const match =
    /^https:\/\/(es|en)(?:\.m)?\.wikipedia\.org\/wiki\/([^?#/]+)(?:[?#].*)?$/.exec(
      url,
    );
  if (match && url.length <= 1500) {
    try {
      const title = decodeURIComponent(match[2]).replaceAll("_", " ").trim();
      if (title && !/[/:?#%\\\p{Cc}]/u.test(title) && !/^\.+$/.test(title))
        return { lang: match[1], title };
    } catch {}
  }
  throw new Invalid(
    "Pegá un enlace de Wikipedia en español o inglés con el formato https://es.wikipedia.org/wiki/Nombre.",
  );
}
const word = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[^<>]+$/)
  .transform((s) => s.replace(/\s+/g, " "));
const list = z
  .array(word)
  .max(100)
  .transform((a) => [...new Set(a)]);
const year = z
  .number()
  .int()
  .min(1800)
  .max(new Date().getFullYear() + 1)
  .nullable();
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const schema = z.object({
  name: word,
  fullName: word.nullable(),
  aliases: list,
  nationalities: list,
  nationalTeams: list,
  titles: list,
  nicknames: list,
  facts: list,
  wikipediaUrl: z.string(),
  clubs: z
    .array(
      z.object({
        name: word,
        startYear: year,
        endYear: year,
        isCurrent: z.boolean(),
        isLoan: z.boolean(),
      }),
    )
    .min(1)
    .max(80),
});
export type Player = ReturnType<typeof validate>;
export function validate(input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Invalid(
      "Revisá los campos y años. Indicá un nombre y al menos un club válido.",
    );
  const p = parsed.data;
  article(p.wikipediaUrl);
  if (!normalize(p.name)) throw new Invalid("Falta el nombre.");
  const clubs = p.clubs.map((c, order) => {
    if (
      (c.startYear && c.endYear && c.startYear > c.endYear) ||
      (c.isCurrent && c.endYear)
    )
      throw new Invalid("Revisá los años de " + c.name);
    return { ...c, id: crypto.randomUUID(), order };
  });
  const answers = [p.name, p.fullName || "", ...p.aliases]
    .map(normalize)
    .filter(Boolean);
  for (const s of [
    ...p.facts,
    ...p.nicknames,
    ...p.nationalities,
    ...p.nationalTeams,
    ...p.titles,
    ...clubs.map((c) => c.name),
  ]) {
    if (
      answers.some(
        (a) =>
          normalize(s) === a || (a.length >= 4 && normalize(s).includes(a)),
      )
    )
      throw new Invalid(
        "Hay una pista o club que revela la respuesta. Revisá “" + s + "”.",
      );
  }
  return { ...p, clubs };
}
