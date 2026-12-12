import type { Player } from "../lib/model";
import { ArrowDown, ArrowUp, Trash2, Plus } from "lucide-react";
const fields = {
  aliases: "Otras respuestas válidas",
  nationalities: "Nacionalidades",
  nationalTeams: "Selecciones mayores",
  titles: "Títulos",
  nicknames: "Apodos",
  facts: "Datos de color",
};
export default function Editor({
  player,
  save,
  busy,
  cancel,
  error,
  update,
}: {
  player: Player;
  update: (p: Player) => void;
  save: (p: Player) => void;
  busy: boolean;
  cancel: () => void;
  error: string;
}) {
  const { clubs } = player;
  function read(form: HTMLFormElement) {
    const data = new FormData(form);
    const get = (key: string) => String(data.get(key) || "").trim();
    const p = {
      ...player,
      name: get("name"),
      fullName: get("fullName") || null,
      clubs: clubs.map((c, i) => ({
        ...c,
        name: get("club" + i),
        startYear: Number(get("start" + i)) || null,
        endYear: Number(get("end" + i)) || null,
        isLoan: !!get("loan" + i),
        isCurrent: !!get("current" + i),
      })),
    };
    for (const k of Object.keys(fields) as (keyof typeof fields)[])
      p[k] = get(k)
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    return p;
  }
  return (
    <main className="narrow">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          save(read(e.currentTarget));
        }}
      >
        <h2>Revisá el desafío</h2>
        <p>
          Corregí lo que haga falta. Usá un renglón por dato en las listas y
          evitá revelar la respuesta en las pistas.
        </p>
        <label>
          Nombre futbolístico
          <input required name="name" defaultValue={player.name} />
        </label>
        <label>
          Nombre completo
          <input name="fullName" defaultValue={player.fullName || ""} />
        </label>
        <h3>Trayectoria</h3>
        <p>
          Ordená los clubes del primero al último. Si sigue jugando, dejá el fin
          vacío y marcá «Actual».
        </p>
        {clubs.map((c, i) => (
          <div key={c.id} className="entry stack">
            <input
              aria-label={"Club " + (i + 1)}
              required
              name={"club" + i}
              defaultValue={c.name}
            />
            <div className="flex gap-2">
              {(["start", "end"] as const).map((k) => (
                <input
                  aria-label={k === "start" ? "Inicio" : "Fin"}
                  key={k}
                  type="number"
                  min={1800}
                  name={k + i}
                  placeholder={k === "start" ? "Inicio" : "Fin"}
                  defaultValue={
                    c[k === "start" ? "startYear" : "endYear"] ?? ""
                  }
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label>
                <input
                  type="checkbox"
                  name={"loan" + i}
                  defaultChecked={c.isLoan}
                />{" "}
                Préstamo
              </label>
              <label>
                <input
                  type="checkbox"
                  name={"current" + i}
                  defaultChecked={c.isCurrent}
                />{" "}
                Actual
              </label>
              {[ArrowUp, ArrowDown, Trash2].map((Icon, j) => (
                <button
                  type="button"
                  className="icon"
                  aria-label={["Subir", "Bajar", "Eliminar"][j]}
                  key={j}
                  disabled={
                    j === 0 ? !i : j === 1 ? i === clubs.length - 1 : false
                  }
                  onClick={(e) => {
                    const p = read(e.currentTarget.form!);
                    const [item] = p.clubs.splice(i, 1);
                    if (j !== 2) p.clubs.splice(i + (j ? 1 : -1), 0, item);
                    update(p);
                  }}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={(e) => {
            const p = read(e.currentTarget.form!);
            p.clubs.push({
              id: crypto.randomUUID(),
              order: clubs.length,
              name: "",
              startYear: null,
              endYear: null,
              isLoan: false,
              isCurrent: false,
            });
            update(p);
          }}
        >
          <Plus />
          Agregar club
        </button>
        {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
          <label key={k}>
            {fields[k]}
            <textarea name={k} defaultValue={player[k].join("\n")} />
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {busy ? "Guardando…" : "Crear desafío"}
        </button>
        <button type="button" disabled={busy} onClick={cancel}>
          Volver
        </button>
      </form>
    </main>
  );
}
