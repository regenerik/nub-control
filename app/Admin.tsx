import { useEffect, useState } from "react";
import { api, currency, Data, Mutate, Result } from "./lib";
import { Schedules } from "./Schedules";
import { CashSettings } from "./CashSettings";
const managedElsewhere=["limits","arrivalMinimum","serviceMinimum","cleanMinimum","reviewStep","arrivalPartial","arrivalThreshold","serviceThreshold","cleanThreshold"];
const ruleLabels: Record<string, string> = {
  base: "Comisión inicial (%)",
  maxCommission:"Comisión máxima (%)",
  arrivalFull: "Puntos que suma la puntualidad perfecta",
  arrivalPartial: "Puntos que suma la puntualidad parcial",
  arrivalThreshold: "Llegadas a tiempo para el bono parcial (%)",
  serviceBonus: "Puntos que suma el bono de servicios",
  serviceThreshold: "Servicios dentro del tiempo requerido (%)",
  cleanBonus: "Puntos que suma el bono de limpieza",
  cleanThreshold: "Ítems de limpieza que deben cumplirse (%)",
  reviewCap: "Cantidad máxima de aumentos por reseñas",
  reviewBonus: "Puntos que suma cada aumento",
};
type Settlement = {barber:string;month:string;current:Result;closed:{month:string;revenue:number|null;rate:number|null;payout:number|null}[]};
function BarberSettlement({d,bid,onSelect}:{d:Data;bid:string;onSelect:(id:string)=>void}){
  const [data,setData]=useState<Settlement|null>(null),[error,setError]=useState(""),[attempt,retry]=useState(0);
  useEffect(()=>{if(!bid)return;let live=true;setData(null);setError("");api<Settlement>("adminSettlement",{barber:bid}).then(value=>{if(live)setData(value)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false};},[bid,attempt]);
  const name=(month:string)=>new Intl.DateTimeFormat("es-AR",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month+"-01T12:00:00Z"));
  const values=(revenue:number|null,rate:number|null,payout:number|null)=><div className="settlement-values"><div><small>Facturación total</small><strong>{currency(revenue)}</strong></div><div><small>Porcentaje alcanzado</small><strong>{rate==null?"Sin datos":rate+" %"}</strong></div><div><small>Facturación final</small><strong>{currency(payout)}</strong></div></div>;
  return <section className="settlement">
    <label>Barbero<select value={bid} onChange={e=>onSelect(e.target.value)}>{d.results.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>
    {!bid?<p>No hay barberos registrados.</p>:error?<div className="notice"><p>No se pudo cargar la liquidación: {error}</p><button type="button" onClick={()=>retry(attempt+1)}>Reintentar</button></div>:!data||data.barber!==bid?<p role="status" className="loading-indicator"><span className="spinner" aria-hidden="true"/>Cargando liquidación…</p>:<>
      <h3>Estado mes actual · {name(data.month)}</h3>
      <article>{values(data.current.plan.revenue,data.current.rate,data.current.payout)}{data.current.cashError&&data.current.plan.revenue==null&&<p>{data.current.cashError}</p>}</article>
      <h3>Meses cerrados</h3>
      {data.closed.length?data.closed.map(m=><article key={m.month}><h4>{name(m.month)}</h4>{values(m.revenue,m.rate,m.payout)}</article>):<p>No hay meses cerrados para este barbero.</p>}
    </>}
  </section>;
}
export function Admin({
  d,
  month,
  mutate,
}: {
  d: Data;
  month: string;
  mutate: Mutate;
}) {
  const [tab, setTab] = useState("Equipo"),
    [userId, U] = useState(""),
    [bid, B] = useState(d.results[0]?.id || ""),
    [file, F] = useState(""),
    [level, L] = useState(d.levels[0]);
  const user = d.users.find((x) => x.id === userId),
    barber = d.results.find((x) => x.id === bid),
    photo = d.images.find((x) => x.id === bid + "/" + level)?.url;
  const barberSelect = (
    <label>
      Barbero
      <select
        value={bid}
        onChange={(e) => {
          B(e.target.value);
          F("");
        }}
        required
      >
        {d.results.map((b) => (
          <option value={b.id} key={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
  const field = (
    label: string,
    name: string,
    type = "text",
    value: string | number = "",
    required = true,
  ) => (
    <label key={name}>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
  const select = (
    name: string,
    label: string,
    options: string[],
    v?: string,
  ) => (
    <label>
      {label}
      <select name={name} defaultValue={v}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <h2>Administración</h2>
      <div className="filters">
        {[
          "Equipo",
          "Liquidación",
          "Caja anual",
          "Reglas",
          "Programación",
          "Calendario",
          "Fotografías",
          "Tipos",
          "Ajustes",
          "Auditoría",
        ].map((k) => (
          <button
            className={tab === k ? "" : "quiet"}
            key={k}
            onClick={() => {
              setTab(k);
              F("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === "Liquidación" ? <BarberSettlement d={d} bid={bid} onSelect={B}/> : tab === "Caja anual" ? <CashSettings d={d} month={month} mutate={mutate}/> : tab === "Programación" ? (
        <Schedules d={d} month={month} mutate={mutate} />
      ) : tab === "Auditoría" ? (
        <>
          {!d.audit.length && <p>Sin movimientos en el período.</p>}
          {d.audit.map((a, i) => (
            <details key={i}>
              <summary>
                {new Date(a.at).toLocaleString("es-AR")} · {a.action} · {a.role}
              </summary>
              <p>
                {d.users.find((u) => u.id === a.actor)?.name || a.actor} ·{" "}
                {a.reason}
              </p>
              <pre>
                {JSON.stringify(
                  { anterior: a.before, nuevo: a.value },
                  null,
                  2,
                )}
              </pre>
            </details>
          ))}
        </>
      ) : (
        <form
          key={[tab, userId, bid, month].join("/")}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form),
              v = Object.fromEntries(f),
              reason = String(v.reason || ""),
              num = (k: string) => Number(v[k]);
            let action = "",
              p: Record<string, unknown> = {};
            switch (tab) {
              case "Equipo":
                action = "user";
                p = { ...v, id: userId, active: f.has("active") };
                break;
              case "Reglas":
                action = "rule";
                p = {
                  month: v.effective,
                  rules: Object.fromEntries(
                    Array.from(new Set([...Object.keys(d.rules),"maxCommission"]))
                      .filter(
                        (k) => !managedElsewhere.includes(k) && !["base","maxCommission","arrivalFull","serviceBonus","cleanBonus","reviewCap","reviewBonus"].includes(k),
                      )
                      .map((k) => [
                        k,
                        k === "custom"
                          ? d.types
                              .filter((t) => f.has("enable" + t.id))
                              .map((t) => ({
                                type: t.id,
                                threshold: num("pct" + t.id),
                                bonus: num("bon" + t.id),
                              }))
                          : num(k),
                      ]),
                  ),
                };
                break;
              case "Calendario":
                action = "calendar";
                p = { date: v.date, barber: v.barber, active: f.has("active") };
                break;
              case "Ajustes":
                action = "settings";
                p = { zone: v.zone };
                break;
              case "Tipos":
                action = "type";
                p = {
                  name: v.name,
                  questions: String(v.questions)
                    .split("\n")
                    .map((v) => v.trim())
                    .filter(Boolean),
                };
                break;
              case "Fotografías":
                action = "photo";
                if (!file && !photo) return;
                p = { barber: bid, month, level, file };
                break;
            }
            if (await mutate(action, { ...p, reason })) {
              F("");
              const password = form.elements.namedItem("password");
              if (password instanceof HTMLInputElement) password.value = "";
            }
          }}
        >
          {tab === "Equipo" && (
            <>
              <label>
                Usuario
                <select value={userId} onChange={(e) => U(e.target.value)}>
                  <option value="">Crear usuario</option>
                  {d.users.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              {field("Nombre", "name", "text", user?.name)}
              {field("Usuario de acceso", "username", "text", user?.username)}
              {user?.role==="Barbero"&&<><label>Celda de caja del barbero<input name="cashCell" defaultValue={user.cashCell||""} placeholder="Ej. K36"/></label><label>Asegurado mensual en pesos<input name="guarantee" type="number" min="0" step="0.01" defaultValue={user.guarantee??""}/></label><small>Emi K36 · Tobias J36 · Amir I36. Guardá la celda que corresponde a esta persona.</small></>}
              <label>
                {user?.hasPassword
                  ? "Nueva contraseña (opcional)"
                  : "Contraseña inicial"}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required={!user?.hasPassword}
                />
              </label>
              {select(
                "role",
                "Rol",
                ["Barbero", "Recepcionista", "Administrador"],
                user?.role,
              )}
              <label>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={user?.active ?? true}
                />{" "}
                Usuario activo
              </label>
              <small>
                Guardar cambios cierra las sesiones anteriores de este usuario.
                Usá al menos 10 caracteres para la contraseña.
              </small>
              {user?.role === "Barbero" && (
                <button
                  className="quiet"
                  type="button"
                  onClick={() => {
                    B(user.id);
                    setTab("Fotografías");
                  }}
                >
                  Gestionar fotografías por nivel
                </button>
              )}
            </>
          )}
          {tab === "Reglas" && (
            <>
              <label>
                Aplicar a partir de
                <input
                  type="month"
                  name="effective"
                  min={d.now.slice(0, 7)}
                  defaultValue={
                    month >= d.now.slice(0, 7) ? month : d.now.slice(0, 7)
                  }
                  required
                />
              </label>
              <p>
                La comisión va del 32 % al 40 % en nueve niveles. El progreso se calcula con los controles programados.
              </p>
              <div className="grid2">
                {Object.entries({...d.rules,maxCommission:d.rules.maxCommission??d.results[0]?.maximum??40})
                  .filter(
                    ([k]) =>
                      k!=="custom" && !managedElsewhere.includes(k) && !["base","maxCommission","arrivalFull","serviceBonus","cleanBonus","reviewCap","reviewBonus"].includes(k),
                  )
                  .map(([k, v]) =>
                    field(
                      ruleLabels[k],
                      k,
                      Array.isArray(v) ? "text" : "number",
                      String(v),
                    ),
                  )}
              </div>
              {d.types.map((t) => {
                const c = d.rules.custom?.find((x) => x.type === t.id);
                return (
                  <fieldset key={t.id}>
                    <legend>{t.name}</legend>
                    <label>
                      <input
                        type="checkbox"
                        name={"enable" + t.id}
                        defaultChecked={!!c}
                      />{" "}
                      Incluir en la comisión
                    </label>
                    {field(
                      "Cumplimiento requerido (%)",
                      "pct" + t.id,
                      "number",
                      c?.threshold ?? 100,
                    )}
                    {field(
                      "Puntos de comisión",
                      "bon" + t.id,
                      "number",
                      c?.bonus ?? 0,
                    )}
                  </fieldset>
                );
              })}
            </>
          )}
          {tab === "Calendario" && (
            <><p>Marcá un día de cierre para todo el local o una ausencia individual para que la agenda omita los controles de esa fecha.</p>
              {field("Fecha", "date", "date")}
              <label>
                Alcance
                <select name="barber">
                  <option value="">Todo el local</option>
                  {d.results.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input name="active" type="checkbox" defaultChecked /> Día no
                laborable o ausencia
              </label>
              {d.absences
                .filter((v) => v.active)
                .map((v) => (
                  <p key={v.id}>
                    {v.date} ·{" "}
                    {d.results.find((b) => b.id === v.barber)?.name ||
                      "Local cerrado"}
                  </p>
                ))}
            </>
          )}
          {tab === "Ajustes" &&
            field("Zona horaria del local (IANA)", "zone", "text", d.zone)}
          {tab === "Tipos" && (
            <>
              {field("Nombre del control adicional", "name")}
              <label>
                Preguntas, una por línea
                <textarea required name="questions" />
              </label>
              <small>
                Los controles adicionales se guardan con resultado y
                observaciones. Podés vincular un bono a este tipo en Reglas para
                el mes actual o uno posterior.
              </small>
            </>
          )}
          {tab === "Fotografías" && (
            <>
              {barberSelect}
              <label>
                Nivel de comisión
                <select
                  value={level}
                  onChange={(e) => {
                    L(Number(e.target.value));
                    F("");
                  }}
                >
                  {(barber?.levels||d.levels).map((n) => (
                    <option key={n} value={n}>
                      {n} % ·{" "}
                      {d.images.some((x) => x.id === bid + "/" + n && x.url)
                        ? "Cargada"
                        : "Faltante"}
                    </option>
                  ))}
                </select>
              </label>
              {(file || photo) && (
                <img
                  className="avatar"
                  src={file || photo}
                  alt="Vista previa"
                />
              )}
              <label>
                Foto (JPEG, PNG o WebP · hasta 2 MB)
                <input
                  key={level}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    F("");
                    if (!f) return;
                    if (f.size > 2097152) {
                      e.target.setCustomValidity("Máximo 2 MB");
                      e.target.reportValidity();
                      return;
                    }
                    e.target.setCustomValidity("");
                    const reader = new FileReader();
                    reader.onload = () => F(String(reader.result));
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
            </>
          )}
          {!["Liquidación","Reglas","Fotografías"].includes(tab) && (tab !== "Equipo" || userId) &&
            field("Motivo para la auditoría", "reason")}
          <button>
            {tab === "Fotografías" && !file && photo
              ? "Eliminar fotografía"
              : "Guardar cambios"}
          </button>
        </form>
      )}
    </>
  );
}
