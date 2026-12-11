const test = require("node:test"),
  assert = require("node:assert/strict"),
  { fixture } = require("./fixture.cjs");
test("Inicialización idempotente y registro por lotes", () => {
  const { c } = fixture(),
    rows = [],
    handlers = new Set();
  const sh = {
    getLastRow: () => rows.length,
    appendRow: (v) => rows.push(v),
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    getRange: (start) => ({
      getValues: () => [rows[start - 1]],
      setNumberFormat() {},
      setValues(values) {
        values.forEach((row, i) => (rows[start + i - 1] = row));
      },
    }),
  };
  c.book_ = () => ({ getSheetByName: () => sh });
  c.locked_ = (f) => f();
  c.SpreadsheetApp = { flush() {} };
  c.prop_ = (k) =>
    k === "INITIAL_ADMIN_PASSWORD"
      ? "prueba-inicial"
      : k === "SHEET_ID"
        ? "sheet"
        : "";
  c.ScriptApp = {
    getProjectTriggers: () =>
      [...handlers].map((key) => ({ getHandlerFunction: () => key })),
    newTrigger: (key) => ({
      timeBased: () => ({
        everyMinutes: () => ({ create: () => handlers.add(key) }),
      }),
    }),
  };
  c.instalarNubControl();
  c.instalarNubControl();
  assert.equal(handlers.size, 1);
  assert.equal(rows.length, 4);
  const db = c.db_();
  assert.equal(db.list("user").length, 1);
  db.put("report", "test", { notes: "=suma(1)" });
  db.commit();
  assert.equal(typeof rows.at(-1)[7], "string");
  assert.equal(rows.at(-1)[7][0], "{");
  assert.equal(c.db_().get("report", "test").notes, "=suma(1)");
});
test("Importación repetida preserva el plan y el original", () => {
  const { db, c } = fixture();
  c.db_ = () => db;
  c.locked_ = (f) => f();
  db.commit = () => {};
  c.prop_ = () =>
    JSON.stringify([
      { username: "b-local", month: "2026-12", revenue: 2254000 },
    ]);
  db.put("plan", "b/2026-12", { days: 21, revenue: null });
  c.importPanels_();
  c.importPanels_();
  assert.equal(db.list("import").length, 1);
  assert.equal(db.get("plan", "b/2026-12").days, 21);
  assert.equal(db.get("plan", "b/2026-12").revenue, 2254000);
});
test("Regla adicional cambia niveles solo desde la vigencia indicada", () => {
  const { db, c, call } = fixture();
  call("a", "type", { name: "Capacitación", questions: ["Actividad"] });
  const type = db.list("type")[0].id,
    rules = {
      ...c.rules,
      custom: [{ type, minimum: 1, threshold: 100, bonus: 2 }],
    };
  call("a", "rule", { month: "2027-01", rules });
  const s = c.result_(
    [{ type, answers: { resultado: "Cumple" }, status: "Completado" }],
    rules,
    {},
  );
  assert.equal(s.rate, 34);
  assert.equal(s.maximum, 42);
  assert.equal(call("b", "view", { month: "2026-12" }).results[0].maximum, 40);
});
test("Estado activo requiere booleano para preservar el último administrador", () => {
  const { call } = fixture();
  assert.throws(
    () =>
      call("a", "user", {
        id: "a",
        name: "Admin",
        username: "a-local",
        role: "Administrador",
        active: "false",
      }),
    /administrador activo/,
  );
});
