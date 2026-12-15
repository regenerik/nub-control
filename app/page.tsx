"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, Data, fmtDate, Report, Slot, typeName } from "./lib";
import { Overview, History, BarberHistory } from "./Dashboard";
import { Admin } from "./Admin";
import { ReportForm } from "./ReportForm";
import { notifications } from "./notifications";
function Brand() {
  return (
    <div className="brand">
      <img src="/nub.svg" alt="" />
      <b>
        NUB <i>Control</i>
      </b>
    </div>
  );
}
function PostponeControl({id,mutate}:{id:string;mutate:(action:string,data:Record<string,unknown>)=>Promise<boolean>}) {
  const [reason,setReason]=useState("");
  return <details><summary>No se puede evaluar ahora porque…</summary>
    <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);await mutate("postpone",{id,reason:f.get("reason"),notes:f.get("notes")||""});}}>
      <label>Motivo<select name="reason" required value={reason} onChange={e=>setReason(e.target.value)}>
        <option value="">Elegí un motivo…</option>
        <option>Limpieza - hoy no tenía clientes</option>
        <option>Tiempo de servicio - hoy no tenía clientes</option>
        <option>Otro</option>
      </select></label>
      {reason==="Otro"&&<label>Describí el motivo<input name="notes" required maxLength={500}/></label>}
      <button type="submit">Reprogramar</button>
    </form>
  </details>;
}
export default function Page() {
  const [session, setSession] = useState(""),
    [d, D] = useState<Data | null>(null),
    [month, M] = useState(""),
    [tab, T] = useState("Resumen"),
    [message, msg] = useState(""),
    [busy, Q] = useState(false),
    [loggingOut,setLoggingOut]=useState(false),
    [form, F] = useState<{ old?: Report; slot?: Slot } | null>(null);
  const [decision,setDecision]=useState<{title:string;needsReason:boolean;resolve:(value:string|null)=>void}|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [notificationHelp, setNotificationHelp] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const helpDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (notificationHelp) helpDialog.current?.showModal();
  }, [notificationHelp]);
  useEffect(()=>{if(decision)dialog.current?.showModal()},[decision]);
  useEffect(()=>{if(!message)return;const timer=setTimeout(()=>msg(""),5500);return ()=>clearTimeout(timer)},[message]);
  const firstLoad = useRef(true),
    seq = useRef(0),
    seen = useRef(new Set<string>()),
    ongoing = useRef(false),
    deep = useRef("");
  const end = useCallback(() => {
    seq.current++;
    sessionStorage.removeItem("nub.session");
    setSession("");
    D(null);
    F(null);
    T("Resumen");
    seen.current.clear();
    firstLoad.current = true;
  }, []);
  useEffect(() => {
    setSession(sessionStorage.getItem("nub.session") || "");
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date());
    M(
      parts.find((x) => x.type === "year")?.value +
        "-" +
        parts.find((x) => x.type === "month")?.value,
    );
    deep.current = new URLSearchParams(location.search).get("control") || "";
  }, []);
  const reload = useCallback(async () => {
    if (!session || !month) return;
    setLoadFailed(false);
    const id = ++seq.current;
    try {
      const data = await api<Data>("view", { month });
      if (id !== seq.current) return;
      D(data);
      if (firstLoad.current) {
        firstLoad.current = false;
        if (data.user.role !== "Barbero") T("Agenda");
      }
      if (deep.current) {
        const slot = data.slots.find((s) => s.id === deep.current);
        T("Agenda");
        if (slot && ["Pendiente","Vencido"].includes(slot.status)) F({ slot });
        deep.current = "";
      }
      if (
        data.user.role !== "Barbero" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const pending = data.slots.filter(
          (s) => ["Pendiente","Vencido"].includes(s.status) && !seen.current.has(s.id),
        );
        
        if (pending.length && "serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          for (const s of pending.slice(0, 3)) {
            if (!reg) break;
            await reg.showNotification(typeName(data, s.type), {
              body:
                (data.results.find((x) => x.id === s.barber)?.name || "") +
                " · " +
                s.time +
                " a " +
                s.until,
              tag: s.id,
              requireInteraction: true,
              data: { slot: s.id },
            });
            seen.current.add(s.id);
          }
        }
      }
      return true;
    } catch (e) {
      if (id !== seq.current) return;
      const error = String((e as Error).message);
      setLoadFailed(true);
      if (error === "Sesión expirada") end();
      msg(error);
    }
  }, [session, month, end]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (!ongoing.current)
        void reload();
    }, 60000);
    return () => {
      clearInterval(timer);
      seq.current++;
    };
  }, [reload]);
  async function signIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      fields = new FormData(form);
    Q(true);
    msg("");
    try {
      const { token } = await api<{ token: string }>("login", {
        username: fields.get("username"),
        password: fields.get("password"),
      });
      form.reset();
      sessionStorage.setItem("nub.session", token);
      setSession(token);
    } catch (error) {
      msg((error as Error).message);
    } finally {
      Q(false);
    }
  }
  async function mutate(action: string, data: Record<string, unknown>) {
    if (ongoing.current) return false;
    ongoing.current = true;
    const needsReason=action==="cancel"||action==="invalidate";
    const titles:Record<string,string>={deleteSchedule:"Eliminar la programación y cancelar sus controles pendientes y futuros",cancel:"Cancelar el control programado",invalidate:"Invalidar el reporte",close:"Aprobar el cierre mensual",reopen:"Reabrir el mes"};
    const title=titles[action]||(action==="photo"&&!data.file?"Eliminar la fotografía":action==="report"&&data.id?"Guardar la corrección y recalcular el mes":action==="user"&&data.id?"Guardar los cambios del usuario":"");
    if(title){
      const response=await new Promise<string|null>(resolve=>setDecision({title,needsReason,resolve}));
      if(response===null){ongoing.current=false;return false;}
      if(needsReason)data={...data,reason:response};
    }
    msg("");
    Q(true);
    try {
      await api(action, data);
      if(await reload())msg("Cambio guardado.");
      return true;
    } catch (e) {
      msg((e as Error).message);
      if ((e as Error).message === "Sesión expirada") end();
      return false;
    } finally {
      Q(false);
      ongoing.current = false;
    }
  }
  const changeTab = (v: string) => {
    T(v);
    F(null);
    msg("");
    setMobileMenu(false);
  };
  const changeMonth = (value: string) => {
    if (value) { D(null); M(value); F(null); }
  };
  const logout = async () => {
    setMobileMenu(false); Q(true); setLoggingOut(true);
    try { await api("logout"); end(); }
    catch { msg("No se pudo cerrar la sesión en el servidor. Volvé a intentar."); }
    finally { Q(false); setLoggingOut(false); }
  };
  const toast = session && busy ? <div className="app-toast" role="status"><span className="spinner" aria-hidden="true"/>{loggingOut?"Cerrando sesión…":"Guardando…"}</div> : message && (
    <div role="status" className="app-toast">
      {message}
      <button
        aria-label="Cerrar aviso"
        className="quiet"
        onClick={() => msg("")}
      >
        ×
      </button>
    </div>
  );
  if (!session)
    return (
      <main className="login">
        <div className="mast">
          <Brand />
          <span>PALERMO · BUENOS AIRES</span>
        </div>
        <div className="cover">
          <div className="poster">
            <small>NEGRO URBAN BARBER</small>
            <div className="word">
              NUB<span>CONTROL</span>
            </div>
            <div className="stripes" />
          </div>
          <section className="signin">
            <small>ACCESO AL EQUIPO</small>
            <h1>
              Ingresá a<br />
              tu panel.
            </h1>
            <p>
              Consultá los controles, el desempeño y las comisiones del mes con
              tu cuenta autorizada.
            </p>
            <form onSubmit={signIn} className="access-form">
              <label>
                Usuario
                <input
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </label>
              <label>
                Contraseña
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <button disabled={busy}>Ingresar</button>
            </form>
            {busy && <p className="loading-indicator" role="status"><span className="spinner" aria-hidden="true"/>Validando acceso…</p>}
            {toast}
          </section>
        </div>
      </main>
    );
  if (!d)
    return (
      <main className="loading">
        <Brand />
        {loadFailed ? <h2>No se pudo cargar tu panel</h2> : <h2 className="loading-indicator" role="status"><span className="spinner" aria-hidden="true"/>Cargando tu panel…</h2>}
        {toast}
        <button onClick={reload}>Volver a intentar</button>
        <button className="quiet" onClick={end}>
          Volver al acceso
        </button>
      </main>
    );
  const staff = d.user.role !== "Barbero",
    admin = d.user.role === "Administrador",
    pending = d.slots.filter((s) => ["Pendiente","Vencido"].includes(s.status)).length;
  return (
    <>
      <div className={"mast" + (!staff || admin ? " mobile-nav-mast" : "")}>
        <Brand />
        <button className="quiet mast-logout" onClick={logout}>
          Cerrar sesión
        </button>
        {(!staff || admin) && <div className="barber-mobile-menu">
          <button type="button" className="quiet menu-toggle" aria-label="Menú" aria-expanded={mobileMenu} aria-controls="barber-mobile-navigation" onClick={() => setMobileMenu(!mobileMenu)}>
            <span aria-hidden="true">☰</span>
          </button>
          {mobileMenu && <nav id="barber-mobile-navigation" aria-label="Menú principal">
            {admin && <button className={tab === "Agenda" ? "active" : ""} onClick={() => changeTab("Agenda")}>Controles{pending > 0 ? " · " + pending : ""}</button>}
            <button className={tab === "Resumen" ? "active" : ""} onClick={() => changeTab("Resumen")}>Resumen</button>
            <button className={tab === "Historial" ? "active" : ""} onClick={() => changeTab("Historial")}>Historial</button>
            {admin && <button className={tab === "Administración" ? "active" : ""} onClick={() => changeTab("Administración")}>Administración</button>}
            <button onClick={logout}>Cerrar sesión</button>
          </nav>}
        </div>}
      </div>
      <div className={"shell" + (!staff || admin ? " mobile-nav-shell" : "")}>
        <aside>
          <small>{d.user.role.toUpperCase()}</small>
          <h3>{d.user.name}</h3>
          <nav>
            {[
              ...(staff ? ["Agenda"] : []),
              "Resumen",
              "Historial",
              ...(admin ? ["Administración"] : []),
            ].map((t) => (
              <button
                className={t === tab ? "active" : ""}
                key={t}
                onClick={() => changeTab(t)}
              >
                {t === "Agenda" ? "Controles" : t}
                {t === "Agenda" && pending > 0 ? " · " + pending : ""}
              </button>
            ))}
          </nav>
        </aside>
        <main className="desk">
          <header className={"section" + (!staff && tab === "Resumen" && !form ? " barber-summary-heading" : "")}>
            <div>
              <small>NEGRO URBAN BARBER</small>
              <h1>{form ? "Control operativo" : tab === "Agenda" ? "Controles" : tab}</h1>
            </div>
            {(staff || tab !== "Historial") && <label className="header-period">
              Período
              <input
                type="month"
                value={month}
                onChange={(e) => changeMonth(e.target.value)}
              />
            </label>}
          </header>
          {toast}
          {decision&&<dialog ref={dialog} aria-labelledby="decision-title" onCancel={e=>{e.preventDefault();decision.resolve(null);setDecision(null);}}>
           <form onSubmit={e=>{e.preventDefault();decision.resolve(String(new FormData(e.currentTarget).get("reason")||""));setDecision(null);}}>
           <h2 id="decision-title">{decision.title}</h2>{decision.needsReason&&<label>Motivo<input name="reason" required maxLength={300}/></label>}
           <div className="actions"><button>Confirmar</button><button type="button" className="quiet" onClick={()=>{decision.resolve(null);setDecision(null)}}>Volver</button></div></form>
          </dialog>}
          <fieldset className="workspace" disabled={busy}>
            {form ? (
              <ReportForm
                key={form.old?.id || form.slot?.id || "nuevo"}
                d={d}
                mutate={mutate}
                {...form}
                done={() => F(null)}
              />
            ) : tab === "Resumen" ? (
              <Overview d={d} month={month} onMonthChange={changeMonth} />
            ) : tab === "Historial" ? (
              !staff ? <BarberHistory d={d} /> : <><History
                d={d}
                edit={(r) => F({ old: r })}
                invalidate={(r)=>{void mutate("invalidate",{id:r.id})}}
              />
              {staff&&<section><h2>Controles programados</h2>{d.slots.filter(s=>s.status!=="Completado").map(s=><article className={s.status==="Vencido"?"status-overdue":s.status==="Completado"?"status-completed":""} key={s.id}>{s.status==="Vencido"?"⚠ ":""}{fmtDate(s.date)} · {typeName(d,s.type)} · {d.results.find(b=>b.id===s.barber)?.name} · {s.status}{s.postponeReason&&<p>{s.postponeReason}{s.postponeNotes&&" · "+s.postponeNotes}</p>}</article>)}</section>}</>
            ) : tab === "Administración" && admin ? (
              <Admin d={d} month={month} mutate={mutate} />
            ) : staff ? (
              <>
                <div className="actions">
                  <button onClick={() => F({})}>Registrar control</button>
                  <button
                    className="quiet"
                    onClick={async () => {
                      try {
                        msg(await notifications());
                      } catch (e) {
                        msg((e as Error).message);
                      }
                    }}
                  >
                    Habilitar avisos
                  </button>
                  <button className="quiet" onClick={async()=>{try{
                    const reg=await navigator.serviceWorker.getRegistration();
                    if(!("Notification" in window)||Notification.permission!=="granted"||!reg)throw Error("Primero habilitá los avisos en este dispositivo.");
                    const subscription=await reg.pushManager?.getSubscription();
                    if(!subscription)throw Error("Habilitá los avisos nuevamente en este dispositivo.");
                    await api("testPush",{endpoint:subscription.endpoint});
                    msg("Prueba enviada. Revisá las notificaciones de tu computadora.");
                  }catch(e){msg((e as Error).message)}}}>Probar aviso</button>
                  <button className="quiet" type="button" aria-label="Ayuda para configurar las notificaciones" onClick={() => setNotificationHelp(true)}>?</button>
                </div>
                {notificationHelp && (
                  <dialog ref={helpDialog} aria-labelledby="notification-help-title" onCancel={(e) => { e.preventDefault(); setNotificationHelp(false); }}>
                    <div className="notification-help">
                      <h2 id="notification-help-title">Activar notificaciones en Windows</h2>
                      <ol>
                        <li>En Windows, abrí <b>Configuración → Sistema → Notificaciones</b> o <b>Notificaciones y acciones</b>.</li>
                        <li>Activá las notificaciones y buscá <b>Google Chrome</b> en la lista de aplicaciones.</li>
                        <li>Entrá en Google Chrome y activá los <b>banners</b>, el centro de notificaciones y el sonido.</li>
                        <li>Desactivá <b>No molestar</b> o el <b>Asistente de concentración</b> si está activado.</li>
                        <li>En Chrome, hacé clic en el ícono junto a la dirección de NUB Control y permití <b>Notificaciones</b>.</li>
                        <li>Volvé a esta agenda, pulsá <b>Habilitar avisos</b> y después <b>Probar aviso</b>.</li>
                      </ol>
                      <p>Si el cartel no aparece, revisá el centro de notificaciones de Windows.</p>
                      <button type="button" onClick={() => setNotificationHelp(false)}>Cerrar</button>
                    </div>
                  </dialog>
                )}
                <h2>Próximos hoy</h2>
                <p>{pending} controles sin cumplir</p>
                {d.slots.filter(s=>s.date===d.now.slice(0,10)&&s.status==="Programado").map(s=><article key={s.id}><b>{typeName(d,s.type)} · {d.results.find(b=>b.id===s.barber)?.name}</b><p>{s.randomTime?"Hoy en algún horario del día":s.time}</p></article>)}
                <h2>Controles programados</h2>
                {!d.slots.some(s=>s.status!=="Cancelado") && (
                  <p className="empty">
                    No hay controles programados para este período.
                  </p>
                )}
                {[...d.slots].filter(s=>s.status!=="Cancelado")
                  .sort(
                    (a, b) =>
                      Number(b.status === "Pendiente") -
                        Number(a.status === "Pendiente") ||
                      (a.date + a.time).localeCompare(b.date + b.time),
                  )
                  .map((s) => (
                    <article className={"row "+(s.status==="Vencido"?"status-overdue":s.status==="Completado"?"status-completed":"")} key={s.id}>
                      <div>
                        <small>
                          {fmtDate(s.date)} · {s.status==="Programado"&&s.randomTime?"Horario aleatorio":s.time+"–"+s.until}
                        </small>
                        <b>
                          {typeName(d, s.type)} ·{" "}
                          {d.results.find((b) => b.id === s.barber)?.name}
                        </b>
                      </div>
                      <span>{s.status==="Vencido"?"⚠ ":s.status==="Completado"?"✓ ":""}{s.status}</span>
                      {["Pendiente","Vencido"].includes(s.status) && (
                        <button onClick={() => F({ slot: s })}>Evaluar</button>
                      )}
                      {["Pendiente","Vencido"].includes(s.status)&&<details><summary>No se pudo realizar por ausencia del barbero</summary><form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await mutate("postpone",{id:s.id,reason:f.get("reason"),notes:f.get("notes")});}}><label>Motivo<select name="reason"><option>Ocasión especial</option><option>Vacaciones</option><option>Otro</option></select></label><label>Descripción<input name="notes" required maxLength={500}/></label><button>Reprogramar</button></form></details>}
                      {["Pendiente", "Programado", "Vencido"].includes(s.status) && <PostponeControl id={s.id} mutate={mutate}/>}
                    </article>
                  ))}
              </>
            ) : null}
          </fieldset>
        </main>
      </div>
    </>
  );
}
