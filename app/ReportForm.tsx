import { useState } from "react";
import { Data, Mutate, Report, Slot, categories, typeName } from "./lib";
export function ReportForm({
  d,
  mutate,
  slot,
  old,
  done,
}: {
  d: Data;
  mutate: Mutate;
  slot?: Slot;
  old?: Report;
  done: () => void;
}) {
  const [type, setType] = useState(old?.type || slot?.type || "Ingresos");
  const fields: [string, string, string[] | string][] = [];
  const pass = ["Cumple", "No cumple"],
    yn = ["No", "Sí"];
  if (type === "Ingresos")
    fields.push(
      ["hora", "Hora real de llegada", "time"],
      ["resultado", "Resultado", [...pass, "Justificado"]],
    );
  else if (type === "Servicios")
    fields.push(["estado","¿Cómo va el servicio en este momento?",["En horario","Atrasado","Justificado"]]);
  else if (type === "Limpieza")
    fields.push(
      ["momento", "Momento del control", ["Apertura","Después del servicio","Durante la jornada","Cierre",...(old?.answers.momento && !["Apertura","Después del servicio","Durante la jornada","Cierre"].includes(old.answers.momento)?[old.answers.momento]:[])]],
      ...d.clean.map((k): [string, string, string[]] => [k, k, pass]),
      ["critica", "Falta crítica comprobada", yn],
    );
  else if (type === "Reseñas")
    fields.push(
      ["cliente", "Cliente", "text"],
      ["enlace", "Enlace a la reseña", "url"],
      ["valida", "Reseña válida", ["Sí", "No"]],
    );
  else
    fields.push(
      ...(d.types.find((t) => t.id === type)?.questions || []).map(
        (k): [string, string, string] => [k, k, "text"],
      ),
      ["resultado", "Resultado", pass],
    );
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const answers = Object.fromEntries(
          fields.map(([k]) => [k, f.get("a." + k)]),
        );
        if (
          await mutate("report", {
            ...Object.fromEntries(f),
            type,
            barber: old?.barber || slot?.barber || f.get("barber"),
            slot: old ? undefined : slot?.id,
            id: old?.id,
            answers,
            requestId,
          })
        )
          done();
      }}
    >
      <h2>{old ? "Corregir control" : "Registrar control"}</h2>
      <div className="grid2">
        <label>
          Barbero
          <select
            name="barber"
            defaultValue={old?.barber || slot?.barber}
            disabled={!!old || !!slot}
            required
          >
            {d.results
              .filter((b) => b.active || b.id === old?.barber)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Tipo de control
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            disabled={!!slot || !!old}
          >
            {[...categories, ...d.types.map((x) => x.id)].map((x) => (
              <option value={x} key={x}>
                {typeName(d, x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha
          <input
            type="date"
            name="date"
            defaultValue={old?.date || d.now.slice(0, 10)}
            max={d.now.slice(0, 10)}
            readOnly={!!slot || !!old}
            required
          />
        </label>
        <label>
          Hora en que se realizó el control
          <input
            type="time"
            name="time"
            defaultValue={old?.time || d.now.slice(11)}
            required
          />
        </label>
        {fields.filter(([k])=>type!=="Limpieza"||!d.clean.includes(k)).map(([k, label, options]) => (
          <label key={type + k}>
            {label}
            {Array.isArray(options) ? (
              <select
                name={"a." + k}
                defaultValue={old?.answers[k] || (k==="estado" && old ? (!old.score[1]?"Justificado":old.score[0]?"En horario":"Atrasado") : "")}
                required
              >
                <option value="">Elegir…</option>
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <input
                type={options}
                name={"a." + k}
                min={options === "number" ? 1 : undefined}
                maxLength={500}
                defaultValue={old?.answers[k]}
                required
              />
            )}
          </label>
        ))}
      </div>
      {type==="Limpieza"&&<fieldset className="clean-checks"><legend>¿Está limpio y ordenado?</legend>{d.clean.map(k=><div className="clean-row" key={k}><span>{k}</span>{[["Cumple","Sí"],["No cumple","No"]].map(([value,label])=><label key={value}><input type="radio" name={"a."+k} value={value} defaultChecked={old?.answers[k]===value} required/>{label}</label>)}</div>)}</fieldset>}
      <label>
        Observaciones
        <textarea name="notes" maxLength={1500} defaultValue={old?.notes} />
      </label>
      {old && (
        <label>
          Motivo de la corrección
          <input name="reason" required />
        </label>
      )}
      <div className="actions">
        <button>Guardar control</button>
        <button type="button" className="quiet" onClick={done}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
