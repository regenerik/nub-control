import { useState, useRef, useEffect } from "react";
import { api, Data, Result, Report, currency, fmtDate, typeName, csv } from "./lib";
export function Overview({ d, month, onMonthChange }: { d: Data; month:string; onMonthChange:(month:string)=>void }) {
  const [id, setId] = useState("");
  const b = d.results.find((x) => x.id === id) || d.results[0];
  if (!b) return <p className="empty">Todavía no hay barberos registrados.</p>;
  const r = d.rules,
    targets = [
      (r.arrivalMinimum ? r.arrivalMinimum+" controles como mínimo · " : "Todas las jornadas previstas · ") +
        r.arrivalThreshold +
        " % o 100 % de puntualidad",
      r.serviceMinimum +
        " servicios válidos · " +
        r.serviceThreshold +
        " % en horario",
      r.cleanMinimum +
        " auditorías · " +
        r.cleanThreshold +
        " % de ítems y cero faltas críticas",
      "Cada " +
        r.reviewStep +
        " reseñas válidas suma " +
        r.reviewBonus +
        " punto(s)",
    ];
  return (
    <>
      <header className={"section" + (d.user.role === "Barbero" ? " barber-overview-heading" : "")}>
        <h2>Desempeño mensual</h2>
        {d.user.role !== "Barbero" && (
          <select
            aria-label="Ver barbero"
            value={b.id}
            onChange={(e) => setId(e.target.value)}
          >
            {d.results.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </header>
      <div className={"hero" + (d.user.role === "Barbero" ? " barber-hero" : "")}>
        <Avatar key={b.photo} b={b} />
        <div>
          <small>
            {b.closed ? "COMISIÓN DEFINITIVA" : d.user.role === "Barbero" ? "Comisión alcanzada hasta ahora" : "COMISIÓN PROVISIONAL"}
          </small>
          <div className="rate">
            {b.rate}
            <span>%</span>
          </div>
          <b>{b.name}</b>{b.rate>=32&&b.rate<=40&&Number.isInteger(b.rate)&&<small>Nivel {b.rate-32+(d.user.role === "Barbero" ? 1 : 0)} de {d.user.role === "Barbero" ? 9 : 8}</small>}
        </div>
        {d.user.role === "Barbero" && <div className="barber-payout"><small>Tu ganancia por servicios {b.closed ? "definitiva" : "hasta ahora"}</small><strong>{currency(b.payout)}</strong></div>}
        <div className="heroAside">
          Base <b>{b.base} %</b>
          <br />
          Máximo del régimen <b>{b.maximum} %</b>
          {!b.closed && b.ceiling < b.maximum && (
            <>
              <br />
              Techo con los controles actuales <b>{b.ceiling} %</b>
            </>
          )}
        </div>
        {d.user.role === "Barbero" && <label className="barber-card-period">Período<input type="month" value={month} onChange={e => onMonthChange(e.target.value)} /></label>}
      </div>
      <div className="metrics">
        {d.user.role !== "Barbero" && <article>
          <small>Comisión por servicios {b.closed ? "definitiva" : "provisional"}</small>
          <strong>{currency(b.payout)}</strong>
        </article>}
        <article>
          <small>Facturación mensual</small>
          <strong>{currency(b.plan.revenue)}</strong>
        </article>
        <article>
          <small>Mes anterior cerrado</small>
          <strong>{b.prior === null ? "Sin cierre" : b.prior + " %"}</strong>
        </article>
      </div>
      {b.cashError&&<p className="notice">{b.cashError}</p>}
      {b.guarantee!=null&&<p>Asegurado {currency(b.guarantee)} · Total estimado {currency(b.total??null)}</p>}
      {d.user.role==="Administrador"&&<ControlSquares d={d} barber={b.id} month={month}/>}
      <h2>Objetivos del mes</h2>
      <div className="grid2">
        {b.stats.map((s, i) => (
          <article key={s.type}>
            <header className="section">
              <h3>{typeName(d, s.type)}</h3>
              <b className="lime">
                {s.positive} favorables
              </b>
            </header>
            <p>
              {s.target!==undefined ? (s.target ? s.target+" controles programados · cada resultado favorable aporta al progreso" : "Sin controles programados para esta categoría") : targets[i] ||
                "Mínimo " +
                  r.custom.find((c) => c.type === s.type)?.minimum +
                  " controles · " +
                  r.custom.find((c) => c.type === s.type)?.threshold +
                  " % de cumplimiento"}
            </p>
            <progress
              max={100}
              value={
                s.type === "Reseñas"
                  ? Math.min(
                      100,
                      (100 * s.ok) /
                        (Number(r.reviewCap) * Number(r.reviewStep)),
                    )
                  : s.n
                    ? (100 * s.ok) / s.n
                    : 0
              }
            />
            <small>
              {s.n
                ? s.ok + " / " + s.n + " favorables"
                : "Pendiente de evaluación"}{" "}
              · {s.count} registros
            </small>
            <small>
              {s.positive} positivos · {s.negative} negativos
            </small>
            {i === 0 && s.target===undefined && !r.arrivalMinimum && (
              <small>Jornadas previstas · {b.plan.days ?? "sin cargar"}</small>
            )}
            {i === 2 && <small>Faltas críticas · {b.critical}</small>}
          </article>
        ))}
      </div>
      {b.trend.length > 0 && (
        <>
          <h2>Comisión por fecha evaluada</h2>
          <div className="trend">
            {b.trend.map((t) => (
              <div key={t.day}>
                <small>{fmtDate(t.day)}</small>
                <progress
                  max={b.maximum - b.base || 1}
                  value={t.rate - b.base}
                />
                <b>{t.rate} %</b>
              </div>
            ))}
          </div>
        </>
      )}
      {b.stats.some((s) => s.negative > 0) && (
        <>
          <h2>Incumplimientos frecuentes</h2>
          {b.stats
            .filter((s) => s.negative > 0)
            .sort((a, b) => b.negative - a.negative)
            .map((s) => (
              <div className="row" key={s.type}>
                <b>{typeName(d, s.type)}</b>
                <span>{s.negative} controles negativos</span>
              </div>
            ))}
        </>
      )}
      <h2>Evolución de los controles</h2>
      <Trend
        reports={d.reports.filter(
          (x) => x.barber === b.id && x.status === "Completado",
        )}
      />
      {d.user.role !== "Barbero" && (
        <>
          <h2>Comisiones del equipo</h2>
          {d.results.map((x) => (
            <div className="row" key={x.id}>
              <b>{x.name}</b>
              <progress value={x.rate} max={x.maximum} />
              <strong>{x.rate} %</strong>
            </div>
          ))}
        </>
      )}
    </>
  );
}
function Avatar({ b }: { b: Result }) {
  const [failed, setFailed] = useState(false);
  return b.photo && !failed ? (
    <img
      className="avatar"
      src={b.photo}
      alt={b.name}
      onError={() => setFailed(true)}
    />
  ) : (
    <div className="avatar initials">{b.name.slice(0, 2).toUpperCase()}</div>
  );
}
function Trend({ reports }: { reports: Report[] }) {
  const days = Array.from(new Set(reports.map((x) => x.date))).sort();
  if (!days.length)
    return (
      <p className="empty">La evolución aparecerá con el primer control.</p>
    );
  return (
    <div className="trend">
      {days.map((day) => {
        const rows = reports.filter((x) => x.date === day && x.score[1] > 0),
          ok = rows.filter(
            (x) => x.score[0] === x.score[1] && x.answers.critica !== "Sí",
          ).length;
        return (
          <div key={day}>
            <small>{fmtDate(day)}</small>
            <progress max={rows.length || 1} value={ok} />
            <small>
              {ok} de {rows.length} positivos
            </small>
          </div>
        );
      })}
    </div>
  );
}
type HistoryMonth = {month:string;closed:boolean;revenue:number|null;rate:number|null;payout:number|null};
type HistoryControl = Pick<Report, "id"|"date"|"time"|"type"|"answers"|"notes"|"score">;
export function BarberHistory({d}:{d:Data}) {
  const [months,setMonths]=useState<HistoryMonth[]|null>(null);
  const [error,setError]=useState("");
  const [open,setOpen]=useState<string|null>(null);
  const [details,setDetails]=useState<Record<string,HistoryControl[]>>({});
  const [loading,setLoading]=useState<Record<string,boolean>>({});
  const [detailError,setDetailError]=useState<Record<string,string>>({});
  const loadMonths=()=>{setError("");api<HistoryMonth[]>("barberHistory").then(setMonths).catch(e=>setError(e.message));};
  useEffect(()=>{loadMonths();},[]);
  const toggle=async(month:string)=>{
    if(open===month){setOpen(null);return;}
    setOpen(month);
    if(details[month]||loading[month])return;
    setDetailError(old=>({...old,[month]:""}));
    setLoading(old=>({...old,[month]:true}));
    try {const rows=await api<HistoryControl[]>("barberHistoryDetails",{month});setDetails(old=>({...old,[month]:rows}));}
    catch(e){setDetailError(old=>({...old,[month]:(e as Error).message}));}
    finally{setLoading(old=>({...old,[month]:false}));}
  };
  const monthName=(month:string)=>new Intl.DateTimeFormat("es-AR",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(month+"-01T12:00:00Z"));
  if(error)return <div className="notice"><p>No se pudo cargar el historial: {error}</p><button onClick={loadMonths}>Reintentar</button></div>;
  if(!months)return <p className="loading-indicator" role="status"><span className="spinner" aria-hidden="true"/>Cargando meses anteriores…</p>;
  if(!months.length)return <p className="empty">Todavía no hay meses anteriores para mostrar.</p>;
  return <section className="barber-history" aria-label="Meses anteriores">
    {months.map(item=><article className="history-month" key={item.month}>
      <button type="button" className="history-month-toggle" aria-expanded={open===item.month} onClick={()=>void toggle(item.month)}>
        <span className="history-month-title">{monthName(item.month)}</span><span aria-hidden="true">{open===item.month?"−":"+"}</span>
        <span className="history-month-values">
          <span><small>Facturación bruta</small><strong>{currency(item.revenue)}</strong></span>
          <span><small>Porcentaje alcanzado</small><strong>{item.rate===null?"Sin cierre":item.rate+" %"}</strong></span>
          <span><small>Ganancia con tu porcentaje</small><strong>{currency(item.payout)}</strong></span>
        </span>
      </button>
      {!item.closed&&<p>Este mes todavía no tiene un cierre guardado.</p>}
      {open===item.month&&<div className="history-month-details">
        <h3>Controles del mes</h3>
        {loading[item.month]?<p className="loading-indicator" role="status"><span className="spinner" aria-hidden="true"/>Cargando controles…</p>:detailError[item.month]?<p role="alert">No se pudieron cargar los controles. Cerrá y abrí el mes para reintentar.</p>:!details[item.month]?.length?<p>No hay controles realizados en este mes.</p>:details[item.month].map(r=><div className="history-control" key={r.id}>
          <strong>{typeName(d,r.type)}</strong><span>{fmtDate(r.date)} · {r.time}</span>
          <b>{!r.score[1]?"Exceptuado":r.score[0]===r.score[1]&&r.answers.critica!=="Sí"?"Positivo":"Negativo"}</b>
          {Object.entries(r.answers).map(([key,value])=><p key={key}>{key} · {value}</p>)}{r.notes&&<p>{r.notes}</p>}
        </div>)}
      </div>}
    </article>)}
  </section>;
}

export function History({
  d,
  edit,
  invalidate,
}: {
  d: Data;
  edit: (r: Report) => void;
  invalidate: (r: Report) => void;
}) {
  const [barber, b] = useState(""),
    [type, t] = useState(""),
    [outcome, o] = useState(""),
    [state, s] = useState(""),
    [limit, l] = useState(30);
  const status = (r: Report) =>
    !r.score[1]
      ? "Exceptuado"
      : r.score[0] === r.score[1] && r.answers.critica !== "Sí"
        ? "Positivo"
        : "Negativo";
  const rows = d.reports
    .filter(
      (r) =>
        (!barber || r.barber === barber) &&
        (!type || r.type === type) &&
        (!state || state === r.status) &&
        (!outcome || outcome === status(r)),
    )
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  return (
    <>
      <header className="section">
        <h2>Historial de controles</h2>
        <button className="quiet" onClick={() => csv(rows, d)}>
          Exportar CSV
        </button>
      </header>
      <div className="filters">
        {[
          [barber, b, d.results.map((v) => [v.id, v.name]), "Barbero"],
          [
            type,
            t,
            Array.from(new Set(d.reports.map((r) => r.type))).map((v) => [
              v,
              typeName(d, v),
            ]),
            "Tipo",
          ],
          [
            outcome,
            o,
            ["Positivo", "Negativo", "Exceptuado"].map((v) => [v, v]),
            "Resultado",
          ],
          [state, s, ["Completado", "Invalidado"].map((v) => [v, v]), "Estado"],
        ].map((entry, i) => {
          const [value, set, options, label] = entry as [
            string,
            (v: string) => void,
            string[][],
            string,
          ];
          return (
            <label key={i}>
              {label}
              <select value={value} onChange={(e) => set(e.target.value)}>
                <option value="">Todos</option>
                {options.map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      {!rows.length && (
        <p className="empty">No hay controles para estos filtros.</p>
      )}
      {rows.slice(0, limit).map((r) => (
        <details key={r.id} className={r.status==="Completado"?"status-completed":""}>
          <summary>
            {fmtDate(r.date)} · {r.time} · {typeName(d, r.type)} ·{" "}
            {d.results.find((b) => b.id === r.barber)?.name}{" "}
            <b>{r.status === "Invalidado" ? r.status : status(r)}</b>
          </summary>
          {(r.submittedAt||r.created)&&<p>Enviado el {new Date(r.submittedAt||r.created||"").toLocaleString("es-AR",{timeZone:d.zone})}</p>}
          {Object.entries(r.answers).map(([k, v]) => (
            <p key={k}>
              {k} · {v}
            </p>
          ))}
          <p>{r.notes}</p>
          {d.user.role === "Administrador" && (
            <div className="actions">
              <button onClick={() => edit(r)}>Corregir</button>
              <button className="quiet" onClick={() => invalidate(r)}>
                Invalidar
              </button>
            </div>
          )}
        </details>
      ))}
      {rows.length > limit && (
        <button onClick={() => l(limit + 30)}>Ver más</button>
      )}
    </>
  );
}

function ControlSquares({d,barber,month}:{d:Data;barber:string;month:string}){
 const [selected,select]=useState<{title:string;date:string;time:string;status:string;answers?:Record<string,string>;notes?:string;actor?:string}|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(selected)dialog.current?.showModal()},[selected]);
 const reports=d.reports.filter(r=>r.barber===barber&&r.status==="Completado");
 const slots=d.slots.filter(s=>s.barber===barber&&s.date.startsWith(month)&&["Programado","Pendiente","Vencido"].includes(s.status));
 const items=[...reports.map(r=>({key:r.id,title:typeName(d,r.type),date:r.date,time:r.time,status:!r.score[1]?"Exceptuado":r.score[0]===r.score[1]&&r.answers.critica!=="Sí"?"Positivo":"Negativo",answers:r.answers,notes:r.notes,actor:r.actor})),...slots.map(s=>({key:s.id,title:typeName(d,s.type),date:s.date,time:s.time,status:s.status}))].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 return <section><h2>Controles del mes</h2><small>Verde · favorable / Rojo · incumplimiento / Vacío · pendiente o programado. Los controles aleatorios aparecen cuando se generan sus fechas.</small><div className="control-squares">{items.map(i=><button key={i.key} type="button" className={"control-square "+(i.status==="Positivo"?"positive":i.status==="Negativo"?"negative":"")} aria-label={i.title+" · "+i.date+" · "+i.status} title={i.title+" · "+i.status} onClick={()=>select(i)}/>)}</div>{!items.length&&<p>Sin controles registrados o programados en este período.</p>}
 {selected&&<dialog ref={dialog} onCancel={e=>{e.preventDefault();select(null)}}><div className="notification-help"><h2>{selected.title}</h2><p>{fmtDate(selected.date)} {selected.time} · {selected.status}</p>{selected.actor&&<p>Registrado por {d.users.find(u=>u.id===selected.actor)?.name||selected.actor}</p>}{selected.answers&&Object.entries(selected.answers).map(([k,v])=><p key={k}>{k} · {v}</p>)}{selected.notes&&<p>{selected.notes}</p>}<button onClick={()=>select(null)}>Cerrar</button></div></dialog>}</section>;
}
