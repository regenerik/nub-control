import { useState } from "react";
import { categories, Data, Mutate, Schedule, typeName } from "./lib";
const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const cadence = {
  day: "por día elegido",
  week: "por semana",
  month: "por mes",
};
export function Schedules({
  d,
  month,
  mutate,
}: {
  d: Data;
  month: string;
  mutate: Mutate;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const items = d.schedules;
  const minimums = [
    { type: "Limpieza", minimum: Number(d.rules.cleanMinimum) },
    { type: "Servicios", minimum: Number(d.rules.serviceMinimum) },
    {type:"Reseñas",minimum:Number(d.rules.reviewStep)},
    {type:"Ingresos",minimum:Number(d.rules.arrivalMinimum)||null},
    ...(d.rules.custom || []),
  ];

  function list(items: Schedule[]) {
    return items.map((s) => (
      <article className="row" key={s.id}>
        <div>
          <h3>{typeName(d, s.type)}</h3>
          <p>
            {s.count} {s.count === 1 ? "control" : "controles"}{" "}
            {cadence[s.period || "day"]} ·{" "}
            {s.each ? "Por barbero" : "Entre todos"}
          </p>
          <small>
            {s.period && s.period !== "day"
              ? "Días al azar entre "
              : "Días fijos · "}
            {s.days.map((i) => days[i]).join(", ")} ·{" "}
            {s.fixed.length
              ? s.fixed.join(", ")
              : "Horario al azar de " + s.start + " a " + s.end}{" "}
            {s.saturday && " · Sábados "+(s.saturday.fixed.length?s.saturday.fixed.join(", "):s.saturday.start+"–"+s.saturday.end)} · Plazo {s.window} min
          </small>
          <small>
            {s.barbers.length
              ? s.barbers
                  .map((id) => d.results.find((b) => b.id === id)?.name || id)
                  .join(", ")
              : "Todos los barberos activos"}
          </small>
        </div>
        <div className="actions"><button className="quiet" onClick={() => setEditing(s.id)}>Editar</button>
        <button className="quiet" onClick={()=>void mutate("deleteSchedule",{id:s.id})}>Eliminar</button></div>
      </article>
    ));
  }
  if (editing !== null)
    return (
      <ScheduleForm
        key={editing}
        d={d}
        mutate={mutate}
        schedule={items.find((s) => s.id === editing)}
        done={() => setEditing(null)}
      />
    );
  return (
    <>
      <div className="section">
        <h2>Programaciones vigentes</h2>
        <button onClick={() => setEditing("")}>Nueva programación</button>
      </div>
      {items.some((s) => s.active) ? (
        list(items.filter((s) => s.active))
      ) : (
        <p className="empty">Todavía no hay programaciones activas.</p>
      )}
      {items.some((s) => !s.active) && (
        <details>
          <summary>Programaciones inactivas</summary>
          {list(items.filter((s) => !s.active))}
        </details>
      )}
      {d.unassigned?.map((v) => (
        <p className="notice" key={v.id}>
          {v.date} · {v.missing} controles sin espacio en la franja.
        </p>
      ))}
      <section><h3>Mínimos para la comisión · {month}</h3>
      <p>Por barbero y por mes. En reseñas, el mínimo es la cantidad por cada aumento. En puntualidad, un campo vacío usa las jornadas previstas en Liquidación.</p>
      {minimums.map(row=><form className="minimum-row" key={month+row.type} onSubmit={async e=>{e.preventDefault();const value=new FormData(e.currentTarget).get("minimum");await mutate("minimum",{month,type:row.type,minimum:value===""?null:Number(value),reason:"Ajuste del mínimo de "+typeName(d,row.type)});}}>
      <label htmlFor={"min-"+row.type}>{typeName(d,row.type)}</label><input id={"min-"+row.type} key={String(row.minimum)} type="number" name="minimum" min={1} max={row.type==="Ingresos"?31:100} required={row.type!=="Ingresos"} defaultValue={row.minimum??""} placeholder="Jornadas previstas"/><button disabled={month<d.now.slice(0,7)} aria-label={"Guardar mínimo de "+typeName(d,row.type)}>Guardar</button></form>)}</section>
    </>
  );
}
function ScheduleForm({
  d,
  schedule: s,
  mutate,
  done,
}: {
  d: Data;
  schedule?: Schedule;
  mutate: Mutate;
  done: () => void;
}) {
  const [period, P] = useState<NonNullable<Schedule["period"]>>(
      s?.period || "day",
    ),
    [timeMode, H] = useState(s?.fixed.length ? "fixed" : "random"),
    [saturdayEnabled,setSaturdayEnabled]=useState(!!s?.saturday);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const fixed =
          timeMode === "fixed"
            ? String(f.get("fixed") || "")
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean)
            : [];
        if (timeMode === "fixed" && !fixed.length) return;
        const saved = await mutate("schedule", {
          id: s?.id,
          type: f.get("type"),
          period,
          count: Number(f.get("count")),
          window: Number(f.get("window")),
          start: f.get("start"),
          end: f.get("end"),
          days: f.getAll("days").map(Number),
          barbers: f.getAll("barbers"),
          each: f.get("scope") === "each",
          active: f.has("active"),
          fixed,
          saturday: f.has("saturdayEnabled") ? {start:f.get("saturdayStart"),end:f.get("saturdayEnd"),fixed:timeMode==="fixed"?String(f.get("saturdayFixed")||"").split(",").map(x=>x.trim()).filter(Boolean):[]} : null,
          reason: s ? String(f.get("reason") || "") : undefined,
        });
        if (saved) done();
      }}
    >
      <h2>{s ? "Editar programación" : "Nueva programación"}</h2>
      <label>
        Tipo de control
        <select name="type" defaultValue={s?.type || "Limpieza"}>
          {[...categories, ...d.types.map((t) => t.id)].map((t) => (
            <option value={t} key={t}>
              {typeName(d, t)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Cuándo hacer los controles
        <select
          value={period}
          onChange={(e) => P(e.target.value as typeof period)}
        >
          <option value="day">Días específicos cada semana</option>
          <option value="week">Días aleatorios de la semana</option>
          <option value="month">Días aleatorios del mes</option>
        </select>
      </label>
      <fieldset>
        <legend>
          {period === "day"
            ? "Días específicos"
            : "Días habilitados para el sorteo"}
        </legend>
        {days.map((name, i) => (
          <label key={name}>
            <input
              name="days"
              value={i}
              type="checkbox"
              defaultChecked={s ? s.days.includes(i) : i > 0}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <div className="grid2">
        <label>
          Controles {cadence[period]}
          <input
            type="number"
            name="count"
            defaultValue={s?.count || 1}
            min={1}
            max={30}
            required
          />
        </label>
        <label>
          Distribución
          <select
            name="scope"
            defaultValue={s?.each === false ? "group" : "each"}
          >
            <option value="each">Esa cantidad para cada barbero</option>
            <option value="group">Esa cantidad entre todos</option>
          </select>
        </label>
      </div>
      <label>
        Horario
        <select value={timeMode} onChange={(e) => H(e.target.value)}>
          <option value="random">Al azar dentro de una franja</option>
          <option value="fixed">A horas específicas</option>
        </select>
      </label>
      <div className="grid2">
        <label>
          Inicio de la franja
          <input
            name="start"
            type="time"
            defaultValue={s?.start || "10:00"}
            required
          />
        </label>
        <label>
          Fin de la franja
          <input
            name="end"
            type="time"
            defaultValue={s?.end || "18:00"}
            required
          />
        </label>
      </div>
      {timeMode === "fixed" && (
        <label>
          {period === "day"
            ? "Una hora por control, separadas por coma"
            : "Horas habilitadas, separadas por coma"}
          <input
            name="fixed"
            placeholder="10:30, 14:00"
            defaultValue={s?.fixed.join(", ")}
            required
          />
        </label>
      )}
      <label><input type="checkbox" name="saturdayEnabled" checked={saturdayEnabled} onChange={e=>setSaturdayEnabled(e.target.checked)}/> Usar horario diferente los sábados</label>
      {saturdayEnabled&&<fieldset><legend>Horario de los sábados</legend><div className="grid2"><label>Desde<input type="time" name="saturdayStart" defaultValue={s?.saturday?.start||s?.start||"10:00"} required/></label><label>Hasta<input type="time" name="saturdayEnd" defaultValue={s?.saturday?.end||s?.end||"18:00"} required/></label></div>{timeMode==="fixed"&&<label>Horas fijas del sábado, separadas por coma<input name="saturdayFixed" defaultValue={s?.saturday?.fixed.join(", ")||""} placeholder="10:30, 14:00" required/></label>}</fieldset>}
      <label>
        Minutos para completar cada control
        <input
          type="number"
          name="window"
          min={1}
          max={1440}
          defaultValue={s?.window || 15}
          required
        />
      </label>
      <fieldset>
        <legend>Barberos incluidos (vacío para todos)</legend>
        {d.results
          .filter((b) => b.active || s?.barbers.includes(b.id))
          .map((b) => (
            <label key={b.id}>
              <input
                type="checkbox"
                name="barbers"
                value={b.id}
                defaultChecked={s?.barbers.includes(b.id)}
              />
              {b.name}
            </label>
          ))}
      </fieldset>
      <label>
        <input
          type="checkbox"
          name="active"
          defaultChecked={s?.active ?? true}
        />{" "}
        Programación activa
      </label>
      {s && (
        <>
          <small>
            Los turnos ya generados se conservan. Podés cancelarlos desde
            Agenda.
          </small>
          <label>
            Motivo del cambio
            <input name="reason" maxLength={300} required />
          </label>
        </>
      )}
      <div className="actions">
        <button>Guardar programación</button>
        <button className="quiet" type="button" onClick={done}>
          Volver a la lista
        </button>
      </div>
    </form>
  );
}
