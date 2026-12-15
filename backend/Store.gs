// El editor ejecuta instalarNubControl con la cuenta propietaria. La Web App recibe las solicitudes mediante doPost.
const HEADER = [
  "Entidad",
  "ID",
  "Fecha UTC",
  "Actor",
  "Rol",
  "Operación",
  "Motivo",
  "Datos JSON",
];
function prop_(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}
function uid_() {
  return Utilities.getUuid();
}
function digest_(v) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v),
  );
}
function locked_(f) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw Error("El sistema está procesando otra operación. Esperá unos segundos y volvé a intentar.");
  }
  try {
    return f();
  } finally {
    lock.releaseLock();
  }
}
function nowLocal_() {
  return Utilities.formatDate(new Date(), dbTimeZone_(), "yyyy-MM-dd'T'HH:mm");
}
function dbTimeZone_() {
  return prop_("TIME_ZONE") || "America/Argentina/Buenos_Aires";
}
function book_() {
  const id = (prop_("SHEET_ID") || "").trim();
  ensure_(/^[A-Za-z0-9_-]+$/.test(id), "Revisá SHEET_ID en Apps Script y ejecutá instalarNubControl desde la hoja.");
  return SpreadsheetApp.openById(id);
}
function instalarNubControl() {
  return locked_(() => {
    if (!prop_("SHEET_ID")) {
      const bound = SpreadsheetApp.getActiveSpreadsheet();
      ensure_(bound, "Abrí Apps Script desde la hoja del proyecto.");
      PropertiesService.getScriptProperties().setProperty(
        "SHEET_ID",
        bound.getId(),
      );
    }
    const b = book_(),
      sheet = b.getSheetByName("Registro") || b.insertSheet("Registro");
    if (!sheet.getLastRow()) sheet.appendRow(HEADER);
    ensure_(
      JSON.stringify(sheet.getRange(1, 1, 1, 8).getValues()[0]) ===
        JSON.stringify(HEADER),
      "Encabezados incompatibles",
    );
    const db = db_();
    initializeAccess_(db);
    if (!db.list("rule").length) db.put("rule", "2000-01", { rules: DEFAULTS });
    db.commit();
    PropertiesService.getScriptProperties().deleteProperty(
      "INITIAL_ADMIN_PASSWORD",
    );
    if (
      !ScriptApp.getProjectTriggers().some(
        (t) => t.getHandlerFunction() === "tick_",
      )
    )
      ScriptApp.newTrigger("tick_").timeBased().everyMinutes(5).create();
  });
}
function db_() {
  const sh = book_().getSheetByName("Registro"),
    rows = sh.getDataRange().getValues().slice(1),
    index = new Map(),
    queue = [];
  for (const [kind, id, , , , , , json] of rows)
    index.set(kind + "/" + id, JSON.parse(json));
  const db = {
    actor: { id: "sistema", role: "Sistema" },
    action: "Inicialización",
    reason: "",
    rows,
    list: (kind) =>
      Array.from(index.entries())
        .filter(([k]) => k.startsWith(kind + "/"))
        .map(([, v]) => v),
    get: (kind, id) => index.get(kind + "/" + id),
    put(kind, id, values) {
      const item = Object.assign({}, values, { id }),
        json = JSON.stringify(item);
      ensure_(json.length < 49000, "Registro demasiado extenso");
      queue.push([
        kind,
        id,
        new Date().toISOString(),
        db.actor.id,
        db.actor.role,
        db.action,
        JSON.stringify(db.reason),
        json,
      ]);
      index.set(kind + "/" + id, item);
      return item;
    },
    commit() {
      if (queue.length) {
        const range = sh.getRange(sh.getLastRow() + 1, 1, queue.length, 8);
        range.setNumberFormat("@");
        range.setValues(queue);
        SpreadsheetApp.flush();
        queue.length = 0;
      }
    },
  };
  return db;
}
function txt_(s, max) {
  ensure_(
    typeof s === "string" && s.trim().length > 0 && s.length <= max,
    "Texto inválido",
  );
  return s.trim();
}
function month_(s) {
  ensure_(/^20\d\d-(0[1-9]|1[0-2])$/.test(s), "Mes inválido");
  return s;
}
function date_(s) {
  month_(String(s).slice(0, 7));
  ensure_(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s,
    "Fecha inválida",
  );
  return s;
}
function clock_(v) {
  ensure_(/^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Hora inválida");
  return v;
}
function choice_(v, allowed) {
  ensure_(allowed.includes(v), "Opción inválida");
  return v;
}
function doPost(e) {
  try {
    ensure_(e.postData.length <= 3200000, "Solicitud demasiado grande");
    const q = JSON.parse(e.postData.contents);
    let snapshot;
    const data = locked_(() => {
      const db = db_();
      if(q.action==="view"||q.action==="adminSettlement")db.deferCash=true;
      const value = dispatch_(db, q);
      db.commit();
      snapshot=db;
      return value;
    });
    if(q.action==="view"){
      const month=month_(q.data.month);
      for(const person of data.results){
        if(person.closed)continue;
        const cash=caja_(snapshot,person.id,month);
        const configured=snapshot.get("cash",person.id);
        if(configured?.cell)person.plan.revenue=cash.revenue;
        person.cashError=cash.error;
        const revenue=person.plan.revenue;
        person.payout=revenue==null?null:revenue*person.rate/100;
        person.total=revenue==null?null:Math.max(person.payout,person.guarantee||0);
      }
    }
    if(q.action==="adminSettlement"&&!data.current.closed){
      const cash=caja_(snapshot,data.barber,data.month), configured=snapshot.get("cash",data.barber), person=data.current;
      if(configured?.cell)person.plan.revenue=cash.revenue;
      person.cashError=cash.error;
      const revenue=person.plan.revenue;
      person.payout=revenue==null?null:revenue*person.rate/100;
      person.total=revenue==null?null:Math.max(person.payout,person.guarantee||0);
    }
    return json_({ ok: true, data });
  } catch (e) {
    return json_({
      ok: false,
      error: String(e.message || "Error del servicio").slice(0, 250),
    });
  }
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function publicUser_(u) {
  return { id: u.id, name: u.name, role: u.role, active: u.active };
}
function authenticated_(db, token) {
  const s = db.get("session", digest_(String(token))),
    u = s && db.get("user", s.user);
  ensure_(
    u &&
      u.active &&
      db.get("credential", u.id) &&
      u.version === s.version &&
      s.expires > Date.now(),
    "Sesión expirada",
  );
  return u;
}
