function rules_(db, m) {
  return db
    .list("rule")
    .filter((v) => v.id <= m)
    .sort((a, b) => b.id.localeCompare(a.id))[0].rules;
}
function plan_(db, id, m) {
  return db.get("plan", id + "/" + m) || { days: null, revenue: null };
}
function barber_(db, id) {
  const u = db.get("user", id);
  ensure_(
    u &&
      (u.role === "Barbero" || db.list("report").some((r) => r.barber === id)),
    "Barbero inválido",
  );
  return u;
}
function open_(db, id, m) {
  ensure_(!db.get("close", id + "/" + m)?.closed, "El mes está cerrado");
}
function reports_(db, id, m) {
  return db
    .list("report")
    .filter((r) => r.barber === id && r.date.startsWith(m));
}
function caja_(db,id,m) {
  const config=db.get("cash",id);
  if(!config?.cell)return {revenue:null,error:"Vinculá la celda de caja en Administración → Equipo"};
  const year=m.slice(0,4);
  const tabs=["ENERO 26","FEBRERO 26","MARZO26","ABRIL26","MAYO26","JUNIO26","JULIO26","AGOSTO26","SEPTIEMBRE26","OCTUBRE26","NOVIEMBRE26","DICIEMBRE26"];
  const source=db.get("cashSource",year)||(year==="2026"?{spreadsheet:"13BcPV_70GLdzuUmkaYJv0mjC73Bc4-GwtXUXfZVoVTo",tabs}:null);
  if(!source)return {revenue:null,error:"Falta configurar el archivo de caja para "+year};
  try {
    const book=SpreadsheetApp.openById(source.spreadsheet);
    const index=Number(m.slice(5))-1;
    const months=["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
    const expected=months[index]+year.slice(-2);
    const matches=book.getSheets().filter(s=>s.getName().replace(/\s+/g,"").toUpperCase()===expected);
    const configured=source.tabs?.[index];
    const sheet=(configured&&book.getSheetByName(configured))||(matches.length===1?matches[0]:null);
    if(!sheet)return {revenue:null,error:"No se encontró una pestaña única para "+expected+" en la caja de "+year};
    const cell=sheet.getRange(config.cell),value=cell.getValue();
    if(cell.getDisplayValue()===""||typeof value!=="number"||!Number.isFinite(value)||value<0)return {revenue:null,error:"La celda de caja no contiene un importe válido"};
    return {revenue:value/0.32,error:null};
  }catch(e){return {revenue:null,error:"No se pudo leer la caja. Revisá los permisos del propietario de Apps Script."};}
}
function targets_(db,id,month){
  const slots=db.list("slot").filter(s=>s.barber===id&&s.date.startsWith(month)&&!["Cancelado","Reprogramado"].includes(s.status));
  const targets=Object.fromEntries(TYPES.map(type=>[type,0]));
  const schedules=db.list("schedule").filter(s=>s.active&&!s.deleted&&TYPES.includes(s.type)&&(!s.barbers.length||s.barbers.includes(id)));
  const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  for(const schedule of schedules){
    if(!schedule.each)continue;
    let eligible=0;const weeks=new Set();
    for(let day=1;day<=last;day++){
      const date=month+"-"+String(day).padStart(2,"0"),current=new Date(date+"T12:00:00Z");
      if(schedule.days.includes(current.getUTCDay())){eligible++;weeks.add(calendarPeriod_(date,"week")[0]);}
    }
    const count=schedule.period==="month"?schedule.count:schedule.period==="week"?schedule.count*weeks.size:schedule.count*eligible;
    targets[schedule.type]+=count;
  }
  const reports=reports_(db,id,month).filter(r=>r.status==="Completado");
  for(const type of TYPES){
    const performed=reports.filter(r=>r.type===type).length;
    const pending=slots.filter(s=>s.type===type&&!s.status).length;
    targets[type]=Math.max(targets[type],performed+pending);
  }
  return targets;
}
function summary_(db, id, m, useMonthlyTargets) {
  const closed = db.get("close", id + "/" + m),
    plan = plan_(db, id, m);
  if (closed?.closed) return closed.summary;
  const cash=db.deferCash?{revenue:null,error:null}:caja_(db,id,m);
  const livePlan=Object.assign({},plan,{revenue:db.get("cash",id)?.cell ? cash.revenue : plan.revenue});
  const targets=useMonthlyTargets||m>=nowLocal_().slice(0,7)?targets_(db,id,m):null;
  const calculated=result_(reports_(db,id,m),rules_(db,m),livePlan,targets);
  return Object.assign(calculated, {
    plan:livePlan,cashError:cash.error,guarantee:db.get("cash",id)?.guarantee??null,
    total:livePlan.revenue===null?null:Math.max(livePlan.revenue*calculated.rate/100,db.get("cash",id)?.guarantee||0),
    closed: false,
  });
}
function rollover_(db,now){
  const month=now.slice(0,7);
  const marker=db.get("system","month");
  if(!marker){db.put("system","month",{month});return;}
  if(marker.month>=month)return;
  let previous=marker.month;
  while(previous<month){
    for(const barber of db.list("user").filter(u=>u.role==="Barbero"||db.list("report").some(r=>r.barber===u.id&&r.date.startsWith(previous)))){
      const key=barber.id+"/"+previous;
      if(db.get("close",key)?.closed)continue;
      const wasDeferred=db.deferCash;
      db.deferCash=false;
      let result;
      try {result=summary_(db,barber.id,previous,true);} finally {db.deferCash=wasDeferred;}
      db.put("close",key,{closed:true,automatic:true,summary:Object.assign({},result,{closed:true}),rules:rules_(db,previous),approvedBy:"sistema"});
    }
    const next=new Date(previous+"-01T12:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);previous=next.toISOString().slice(0,7);
  }
  db.put("system","month",{month});
}
function answers_(type, a, db) {
  const out = {},
    yn = ["Sí", "No"],
    pass = ["Cumple", "No cumple"];
  switch (type) {
    case "Ingresos":
      out.hora = clock_(a.hora);
      out.resultado = choice_(a.resultado, [...pass, "Justificado"]);
      break;
    case "Servicios":
      out.estado=choice_(a.estado,["En horario","Atrasado","Justificado"]);
      break;
    case "Limpieza":
      out.momento = txt_(a.momento, 100);
      for (const q of CLEAN) out[q] = choice_(a[q], pass);
      out.critica = choice_(a.critica, yn);
      break;
    case "Reseñas":
      out.cliente = txt_(a.cliente, 100);
      out.enlace = txt_(a.enlace, 500);
      ensure_(/^https:\/\//.test(out.enlace), "Enlace HTTPS requerido");
      out.valida = choice_(a.valida, yn);
      break;
    default: {
      const custom = db.get("type", type);
      ensure_(custom, "Tipo inválido");
      for (const q of custom.questions) out[q] = txt_(a[q], 250);
      out.resultado = choice_(a.resultado, pass);
    }
  }
  return out;
}
function dispatch_(db, q) {
  if (q.action === "login") return login_(db, q.data);
  const u = authenticated_(db, q.token);
  db.actor = u;
  db.action = q.action;
  rollover_(db,nowLocal_());
  const p = q.data || {},
    admin = u.role === "Administrador",
    staff = u.role !== "Barbero";
  if(q.action==="adminSettlement"){
    ensure_(admin,"Acceso denegado");
    const person=barber_(db,p.barber), current=nowLocal_().slice(0,7), prefix=person.id+"/";
    const closed=db.list("close").filter(x=>x.closed&&x.id.startsWith(prefix)&&x.id.slice(prefix.length)<current)
      .map(x=>({month:x.id.slice(prefix.length),revenue:x.summary?.plan?.revenue??null,rate:x.summary?.rate??null,payout:x.summary?.payout??null}))
      .sort((a,b)=>b.month.localeCompare(a.month));
    return {barber:person.id,month:current,current:summary_(db,person.id,current),closed};
  }
  if (q.action === "pushKey") {
    ensure_(staff, "Acceso denegado");
    return pushKeys_().pub;
  }
  if (q.action === "device") {
    ensure_(staff, "Acceso denegado");
    const sub = subscription_(p);
    db.put("device", digest_(sub.endpoint), {
      subscription: sub,
      user: u.id,
      version: u.version,
      session: digest_(q.token),
      active: true,
    });
    return true;
  }
  if(q.action==="testPush"){
    ensure_(staff,"Acceso denegado");
    const device=db.get("device",digest_(txt_(p.endpoint,2048)));
    ensure_(device?.active && device.user===u.id && device.session===digest_(q.token) && device.version===u.version,"Habilitá los avisos nuevamente en este dispositivo");
    const status=sendPush_(device.subscription,{id:"prueba"});
    ensure_(status>=200&&status<300,"El servicio de notificaciones rechazó la prueba ("+status+")");
    return true;
  }
  if (q.action === "logout") {
    for (const device of db
      .list("device")
      .filter((v) => v.session === digest_(q.token) && v.active))
      db.put("device", device.id, { active: false });
    db.put("session", digest_(q.token), { expires: 0 });
    return true;
  }
  if (q.action === "barberHistory") {
    ensure_(u.role === "Barbero", "Acceso denegado");
    const current=nowLocal_().slice(0,7), prefix=u.id+"/";
    const months=new Set();
    for(const close of db.list("close")) if(close.id.startsWith(prefix)&&close.id.slice(prefix.length)<current&&close.closed) months.add(close.id.slice(prefix.length));
    for(const report of db.list("report")) if(report.barber===u.id&&report.status==="Completado"&&report.date.slice(0,7)<current) months.add(report.date.slice(0,7));
    return Array.from(months).sort().reverse().map(month=>{
      const close=db.get("close",prefix+month);
      if(close?.closed){const s=close.summary;return {month,closed:true,revenue:s.plan?.revenue??null,rate:s.rate??null,payout:s.payout??null};}
      return {month,closed:false,revenue:null,rate:null,payout:null};
    });
  }
  if (q.action === "barberHistoryDetails") {
    ensure_(u.role === "Barbero", "Acceso denegado");
    const month=month_(p.month);
    ensure_(month<nowLocal_().slice(0,7),"Elegí un mes anterior");
    const rules=rules_(db,month);
    return db.list("report").filter(r=>r.barber===u.id&&r.date.startsWith(month)&&r.status==="Completado")
      .map(r=>({id:r.id,date:r.date,time:r.time,type:r.type,answers:r.answers,notes:r.notes,score:score_(r.type,r.answers,rules)}))
      .sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  }
  if (q.action === "view") {
    for (const slot of db.list("slot")) {
      const schedule = db.get("schedule", slot.schedule);
      if (schedule?.deleted && ["Programado","Pendiente","Vencido"].includes(slotState_(slot, nowLocal_()))) {
        db.put("slot", slot.id, Object.assign({}, slot, {status:"Cancelado",cancelReason:"Programación eliminada"}));
      }
    }
    return view_(db, u, month_(p.month));
  }
  if(q.action==="postpone"){
    ensure_(staff,"Acceso denegado");
    const slot=db.get("slot",p.id),now=nowLocal_();
    ensure_(slot&&["Programado","Pendiente","Vencido"].includes(slotState_(slot,now)),"El control ya fue atendido");
    const reason=choice_(p.reason,["Ocasión especial","Vacaciones","Otro","Limpieza - hoy no tenía clientes","Tiempo de servicio - hoy no tenía clientes"]);
    const noClients=reason==="Limpieza - hoy no tenía clientes"||reason==="Tiempo de servicio - hoy no tenía clientes";
    const notes=noClients ? (p.notes ? txt_(p.notes,500) : "") : txt_(p.notes,500);
    const start=slot.date>now.slice(0,10)?slot.date:now.slice(0,10);
    const next=new Date(start+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);
    const schedule=db.get("schedule",slot.schedule);
    ensure_(schedule && !schedule.deleted, "La programación original ya no está disponible");
    const month=slot.date.slice(0,7), occupied=db.list("slot");
    let chosen=null;
    while(next.toISOString().slice(0,7)===month){
      const day=next.toISOString().slice(0,10);
      if(!unavailable_(db,slot.barber,day)&&schedule.days.includes(next.getUTCDay())){
        const hours=next.getUTCDay()===6 && schedule.saturday ? schedule.saturday : schedule;
        const duration=schedule.window || minutes_(slot.until)-minutes_(slot.time);
        const fixed=hours.fixed || [];
        const options=[];
        for(let t=minutes_(hours.start);t+duration<=minutes_(hours.end);t++){
          if(fixed.length&&!fixed.includes(hhmm_(t)))continue;
          if(occupied.some(s=>s.barber===slot.barber&&s.date===day&&!['Cancelado','Reprogramado'].includes(s.status)&&t<minutes_(s.until)&&t+duration>minutes_(s.time)))continue;
          options.push(t);
        }
        if(options.length){const t=options[Math.floor(Math.random()*options.length)];chosen={day,time:hhmm_(t),until:hhmm_(t+duration),randomTime:!fixed.length};break;}
      }
      next.setUTCDate(next.getUTCDate()+1);
    }
    ensure_(chosen,"No hay un horario disponible para reprogramar dentro del mismo mes. El control sigue pendiente.");
    db.put("slot",slot.id,Object.assign({},slot,{status:"Reprogramado",postponeReason:reason,postponeNotes:notes,postponedBy:u.id}));
    const replacement=uid_();
    db.put("slot",replacement,{schedule:slot.schedule,date:chosen.day,time:chosen.time,until:chosen.until,type:slot.type,barber:slot.barber,status:"",randomTime:chosen.randomTime,replaces:slot.id});
    return true;
  }
  if (q.action === "report") {
    ensure_(staff, "Acceso denegado");
    const old = p.id && db.get("report", p.id);
    if (p.id) ensure_(old, "Control inexistente");
    if (old) {
      ensure_(admin, "Solo administración puede corregir");
      db.reason = txt_(p.reason, 300);
    }
    const slot = p.slot && db.get("slot", p.slot);
    if (p.slot)
      ensure_(
        slot && ["Pendiente","Vencido"].includes(slotState_(slot, nowLocal_())) && !old,
        "El turno ya no está disponible",
      );
    const barber = barber_(db, old?.barber || slot?.barber || p.barber);
    ensure_(
      old || (barber.active && barber.role === "Barbero"),
      "Barbero inactivo",
    );
    if (slot)
      ensure_(
        !unavailable_(db, barber.id, slot.date),
        "Ausencia o día no laborable",
      );
    const date = date_(old?.date || (slot ? nowLocal_().slice(0,10) : p.date)),
      type = old?.type || slot?.type || p.type;
    ensure_(date <= nowLocal_().slice(0, 10), "Fecha futura");
    open_(db, barber.id, date.slice(0, 7));
    const id = old?.id || txt_(p.requestId, 60);
    ensure_(/^[a-zA-Z0-9-]+$/.test(id), "ID inválido");
    if (!old) ensure_(!db.get("report", id), "Este control ya se registró");
    const answers = answers_(type, p.answers, db),
      time = clock_(p.time),
      stamp = new Date().toISOString();
    if (type === "Ingresos" && answers.resultado !== "Justificado")
      ensure_(
        !reports_(db, barber.id, date.slice(0, 7)).some(
          (x) =>
            x.id !== id &&
            x.date === date &&
            x.type === type &&
            x.status === "Completado" &&
            x.answers.resultado !== "Justificado",
        ),
        "Ya hay un ingreso válido para esta jornada",
      );
    db.put("report", id, {
      barber: barber.id,
      date,
      type,
      time,
      answers,
      notes: String(p.notes || "").slice(0, 1500),
      actor: old?.actor || u.id,
      created: old?.created || stamp,
      submittedAt: old?.submittedAt || stamp,
      updated: stamp,
      slot: old?.slot || slot?.id || "",
      status: "Completado",
    });
    if (slot)
      db.put(
        "slot",
        slot.id,
        Object.assign({}, slot, { status: "Completado", report: id }),
      );
    return true;
  }
  ensure_(admin, "Acceso denegado");
  const creation = !p.id && ["user", "schedule"].includes(q.action);
  const automaticReasons={cashSource:"Configuración de caja anual",deleteSchedule:"Eliminación de programación",plan:"Actualización de facturación y jornadas",close:"Aprobación del cierre",reopen:"Reapertura del mes",rule:"Actualización de reglas",photo:p.file?"Carga de fotografía":"Eliminación de fotografía"};
  db.reason = Object.prototype.hasOwnProperty.call(automaticReasons,q.action)?automaticReasons[q.action]:creation
    ? q.action === "user"
      ? "Alta de usuario"
      : "Alta de programación"
    : txt_(p.reason, 300);
  switch (q.action) {
    case "user": {
      const old = p.id && db.get("user", p.id),
        username = normalizedUser_(p.username),
        role = choice_(p.role, ["Administrador", "Recepcionista", "Barbero"]);
      ensure_(
        !db
          .list("user")
          .some((x) => x.id !== p.id && loginName_(x) === username),
        "Usuario en uso",
      );
      ensure_(
        !old ||
          old.role !== "Administrador" ||
          (role === "Administrador" && p.active === true) ||
          db
            .list("user")
            .some(
              (x) => x.active && x.role === "Administrador" && x.id !== p.id,
            ),
        "Debe quedar un administrador activo",
      );
      const id = old?.id || uid_();
      if (p.password || !old || !db.get("credential", id))
        savePassword_(db, id, p.password);
      if(role==="Barbero" && p.cashCell!==undefined){
        const cell=String(p.cashCell||"").trim().toUpperCase(),guarantee=p.guarantee===""||p.guarantee==null?null:Number(p.guarantee);
        ensure_(!cell||/^[A-Z]{1,3}[1-9][0-9]{0,5}$/.test(cell),"Celda de caja inválida");
        ensure_(guarantee===null||(Number.isFinite(guarantee)&&guarantee>=0),"Asegurado inválido");
        db.put("cash",id,{cell,guarantee});
      }
      db.put("user", id, {
        name: txt_(p.name, 100),
        username,
        email: old?.email || "",
        role,
        active: p.active === true,
        version: (old?.version || 0) + 1,
      });
      break;
    }
    case "invalidate": {
      const r = db.get("report", p.id);
      ensure_(r, "Control inexistente");
      open_(db, r.barber, r.date.slice(0, 7));
      db.put(
        "report",
        r.id,
        Object.assign({}, r, {
          status: "Invalidado",
          updated: new Date().toISOString(),
        }),
      );
      break;
    }
    case "plan":
    case "close":
    case "reopen": {
      const m = month_(p.month),
        id = barber_(db, p.barber).id,
        key = id + "/" + m;
      if (q.action === "reopen") {
        ensure_(db.get("close", key)?.closed, "Mes abierto");
        db.put("close", key, { closed: false });
        break;
      }
      open_(db, id, m);
      if (q.action === "plan") {
        ensure_(
          Number.isInteger(p.days) &&
            p.days >= 0 &&
            p.days <= 31 &&
            (p.revenue === null ||
              (Number.isFinite(p.revenue) && p.revenue >= 0)),
          "Datos mensuales inválidos",
        );
        db.put("plan", key, { days: p.days, revenue: p.revenue });
        break;
      }
      const s = summary_(db, id, m);
      ensure_(s.plan.revenue!==null,"No se pudo leer la facturación de caja para cerrar");
      ensure_(
        m < nowLocal_().slice(0, 7) && s.covered && p.reviewed === true,
        "Revisá fin de mes, cobertura y control semanal",
      );
      db.put("close", key, {
        closed: true,
        summary: Object.assign({}, s, { closed: true }),
        rules: rules_(db, m),
        approvedBy: u.id,
      });
      break;
    }
    case "cashSource":{
      const year=String(p.year),spreadsheet=String(p.spreadsheet||"").trim(),tabs=p.tabs;
      ensure_(/^20[0-9]{2}$/.test(year)&&/^[A-Za-z0-9_-]{20,}$/.test(spreadsheet)&&(!tabs||(Array.isArray(tabs)&&tabs.length===12&&tabs.every(t=>typeof t==="string"&&t.trim().length>0&&t.length<=100))),"Revisá el ID de caja y los 12 nombres de pestaña");
      db.put("cashSource",year,{spreadsheet,...(tabs?{tabs:tabs.map(t=>t.trim())}:{})});break;
    }
    case "minimum": {
      const m = month_(p.month),
        type = p.type;
      ensure_(
        m >= nowLocal_().slice(0, 7),
        "Elegí el mes actual o uno posterior",
      );
      ensure_(
        (type==="Ingresos" && p.minimum===null) || (Number.isInteger(p.minimum) && p.minimum >= 1 && p.minimum <= (type==="Ingresos"?31:100)),
        "El mínimo debe ser de 1 a 100 controles",
      );
      const r = Object.assign({}, rules_(db, m));
      if(type==="Ingresos")r.arrivalMinimum=p.minimum;
      else if(type==="Reseñas")r.reviewStep=p.minimum;
      else if (type === "Servicios") r.serviceMinimum = p.minimum;
      else if (type === "Limpieza") r.cleanMinimum = p.minimum;
      else {
        ensure_(
          r.custom.some((c) => c.type === type),
          "Este tipo no tiene un bono configurado",
        );
        r.custom = r.custom.map((c) =>
          c.type === type ? Object.assign({}, c, { minimum: p.minimum }) : c,
        );
      }
      db.put("rule", m, { rules: r });
      break;
    }
    case "rule": {
      const m = month_(p.month);
      ensure_(
        m >= nowLocal_().slice(0, 7),
        "Elegí el mes actual o uno posterior",
      );
      const previous = rules_(db, m);
      p.rules = Object.assign({}, previous, p.rules);
      p.rules.arrivalMinimum=previous.arrivalMinimum??null;
      p.rules.limits=previous.limits;
      if(p.rules.reviewStep==null)p.rules.reviewStep=previous.reviewStep;
      if (p.rules.serviceMinimum == null)
        p.rules.serviceMinimum = previous.serviceMinimum;
      if (p.rules.cleanMinimum == null)
        p.rules.cleanMinimum = previous.cleanMinimum;
      for (const c of p.rules.custom || [])
        if (c.minimum == null)
          c.minimum =
            previous.custom.find((v) => v.type === c.type)?.minimum || 1;
      validRules_(p.rules);
      ensure_(
        p.rules.custom.every((c) => db.get("type", c.type)),
        "Tipo adicional inexistente",
      );
      db.put("rule", m, { rules: p.rules });
      break;
    }
    case "settings": {
      const zone = txt_(p.zone, 90);
      ensure_(/^[A-Za-z_]+(\/[A-Za-z_+-]+){1,3}$/.test(zone), "Zona inválida");
      new Intl.DateTimeFormat("es-AR", { timeZone: zone }).format(new Date());
      db.put("setting", "local", { zone });
      PropertiesService.getScriptProperties().setProperty("TIME_ZONE", zone);
      break;
    }
    case "deleteSchedule": {
      const schedule=db.get("schedule",p.id),now=nowLocal_();
      ensure_(schedule&&!schedule.deleted,"Programación inexistente");
      db.put("schedule",schedule.id,Object.assign({},schedule,{active:false,deleted:true}));
      for(const slot of db.list("slot").filter(s=>s.schedule===schedule.id&&["Programado","Pendiente","Vencido"].includes(slotState_(s,now))))
        db.put("slot",slot.id,Object.assign({},slot,{status:"Cancelado",cancelReason:"Programación eliminada"}));
      break;
    }
    case "schedule":
      saveSchedule_(db, p);
      break;
    case "cancel": {
      const s = db.get("slot", p.id);
      ensure_(
        s &&
          ["Pendiente", "Programado", "Vencido"].includes(
            slotState_(s, nowLocal_()),
          ),
        "Turno inválido",
      );
      db.put("slot", s.id, Object.assign({}, s, { status: "Cancelado" }));
      break;
    }
    case "calendar": {
      const day = date_(p.date);
      if (p.barber) barber_(db, p.barber);
      db.put("absence", (p.barber || "local") + "/" + day, {
        date: day,
        barber: p.barber || "",
        active: p.active === true,
      });
      break;
    }
    case "photo":
      image_(db, p);
      break;
    case "type": {
      const label = txt_(p.name, 60),
        questions = Array.from(new Set(p.questions.map((v) => txt_(v, 80))));
      ensure_(
        questions.length &&
          questions.length <= 15 &&
          questions.every(
            (k) =>
              !["__proto__", "constructor", "prototype", "resultado"].includes(
                k,
              ),
          ),
        "Preguntas inválidas",
      );
      db.put("type", uid_(), { name: label, questions });
      break;
    }
    default:
      throw Error("Operación desconocida");
  }
  return true;
}
function view_(db, u, m) {
  const admin = u.role === "Administrador",
    staff = u.role !== "Barbero",
    now = nowLocal_(),
    r = rules_(db, m);
  const reports = db
    .list("report")
    .filter((x) => x.date.startsWith(m) && (staff || x.barber === u.id))
    .map((x) => Object.assign({}, x, { score: score_(x.type, x.answers, r) }));
  const people = db
    .list("user")
    .filter(
      (x) =>
        (x.role === "Barbero" || reports.some((v) => v.barber === x.id)) &&
        (staff || x.id === u.id),
    );
  const results = people.map((b) => {
    const s = summary_(db, b.id, m),
      previous = new Date(m + "-01T12:00:00Z");
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    const prior = db.get(
      "close",
      b.id + "/" + previous.toISOString().slice(0, 7),
    );
    const history = reports
      .filter((x) => x.barber === b.id && x.status === "Completado")
      .sort((a, b) => a.date.localeCompare(b.date));
    const days = Array.from(new Set(history.map((x) => x.date)));
    const trend = days.map((day) => ({
      day,
      rate: result_(
        history.filter((x) => x.date <= day),
        r,
        s.plan,
        m>=nowLocal_().slice(0,7)?targets_(db,b.id,m):null,
      ).rate,
    }));
    return Object.assign({}, s, {
      trend,
      levels:attainableLevels_(),
      id: b.id,
      name: b.name,
      active: b.active,
      prior: prior?.closed ? prior.summary.rate : null,
      photo: db.get("image", b.id + "/" + s.rate)?.url || "",
    });
  });
  return {
    zone: dbTimeZone_(),
    unassigned: admin
      ? db
          .list("generated")
          .filter((v) => v.date.startsWith(m) && v.missing > 0)
      : [],
    user: publicUser_(u),
    now,
    rules: r,
    levels: attainableLevels_(),
    clean: CLEAN,
    services: SERVICES,
    types: db.list("type"),
    results,
    reports,
    slots: staff
      ? db
          .list("slot")
          .filter((x) => x.date.startsWith(m) || ["Pendiente","Vencido"].includes(slotState_(x,now)))
          .map((x) => {
            const state=slotState_(x,now),schedule=db.get("schedule",x.schedule);
            const randomTime=x.randomTime ?? !schedule?.fixed?.length;
            return Object.assign({},x,{status:state,randomTime,time:state==="Programado"&&randomTime?"":x.time,until:state==="Programado"&&randomTime?"":x.until});
          })
      : [],
    users: admin
      ? db.list("user").map((x) =>
          Object.assign(publicUser_(x), {
            username: loginName_(x),
            hasPassword: !!db.get("credential", x.id),
            cashCell:db.get("cash",x.id)?.cell||"",guarantee:db.get("cash",x.id)?.guarantee??null,
          }),
        )
      : [],
    cashSources: admin ? db.list("cashSource") : [],
    schedules: admin ? db.list("schedule").filter(s=>!s.deleted) : [],
    absences: admin ? db.list("absence") : [],
    images: admin ? db.list("image") : [],
    audit: admin
      ? db.rows
          .filter(
            (x) =>
              !["session", "device", "credential"].includes(x[0]) &&
              x[2].toString().startsWith(m),
          )
          .slice(-150)
          .reverse()
          .map((x) => ({
            entity: x[0],
            id: x[1],
            at: x[2],
            actor: x[3],
            role: x[4],
            action: x[5],
            reason: JSON.parse(x[6]),
            before: (() => {
              const i = db.rows.indexOf(x);
              const prev = db.rows
                .slice(0, i)
                .reverse()
                .find((v) => v[0] === x[0] && v[1] === x[1]);
              return prev ? JSON.parse(prev[7]) : null;
            })(),
            value: JSON.parse(x[7]),
          }))
      : [],
  };
}
