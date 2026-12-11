const test = require("node:test"),
  assert = require("node:assert/strict");
const { fixture } = require("./fixture.cjs");
const report = (type, answers) => ({ type, answers, status: "Completado" });
const repeat = (n, item) =>
  Array.from({ length: n }, () => structuredClone(item));
function full(c) {
  const clean = Object.fromEntries(c.clean.map((k) => [k, "Cumple"]));
  return [
    ...repeat(20, report("Ingresos", { resultado: "Cumple" })),
    ...repeat(
      12,
      report("Servicios", {
        servicio: c.services[0],
        minutos: 35,
        excepcion: "No",
      }),
    ),
    ...repeat(12, report("Limpieza", { ...clean, critica: "No" })),
    ...repeat(30, report("Reseñas", { valida: "Sí" })),
  ];
}
for (const [nombre, revenue, payout] of [
  ["Amir", 1439625, 460680],
  ["Emiliano", 2254000, 721280],
  ["Tobias", 2349000, 751680],
])
  test("Panel de diciembre · " + nombre, () => {
    const { c } = fixture(),
      r = c.result_([], c.rules, { revenue, days: null });
    assert.equal(r.rate, 32);
    assert.equal(r.payout, payout);
    assert.equal(r.covered, false);
  });
test("Nueve porcentajes, cobertura exacta, límites y falta crítica", () => {
  const { c } = fixture(),
    rows = full(c),
    calc = (days) => c.result_(rows, c.rules, { days });
  assert.equal(
    JSON.stringify(c.levels_(c.rules)),
    JSON.stringify([32, 33, 34, 35, 36, 37, 38, 39, 40]),
  );
  assert.equal(calc(20).rate, 40);
  rows[0].answers.resultado = "No cumple";
  assert.equal(calc(20).rate, 39);
  rows[1].answers.resultado = "No cumple";
  assert.equal(calc(20).rate, 38);
  assert.equal(calc(19).covered, false);
  rows[32].answers.critica = "Sí";
  assert.equal(calc(20).rate, 36);
  rows[20].answers.excepcion = "Sí";
  assert.equal(calc(20).rate, 35);
  assert.equal(calc(20).covered, false);
  for (const [i, max] of [
    [0, 35],
    [1, 50],
    [2, 60],
  ])
    for (const delta of [0, 1])
      assert.equal(
        c.score_(
          "Servicios",
          { servicio: c.services[i], minutos: max + delta, excepcion: "No" },
          c.rules,
        )[0],
        delta ? 0 : 1,
      );
});
test("Limpieza se promedia por ítem y las reseñas usan escalones", () => {
  const { c } = fixture(),
    rows = full(c).filter((r) => r.type === "Limpieza");
  rows.forEach((r) => (r.answers[c.clean[0]] = "No cumple"));
  assert.equal(c.result_(rows, c.rules, {}).rate, 34);
  rows[0].answers[c.clean[1]] = "No cumple";
  assert.equal(c.result_(rows, c.rules, {}).rate, 32);
  for (const n of [9, 10, 19, 20, 29, 30, 31])
    assert.equal(
      c.result_(repeat(n, report("Reseñas", { valida: "Sí" })), c.rules, {})
        .rate,
      32 + Math.min(3, Math.floor(n / 10)),
    );
});
test("Alta, recuperación de acceso, roles, último administrador y expiración", () => {
  const { db, call } = fixture();
  call("a", "user", {
    username: "nuevo",
    password: "clave-de-prueba",
    role: "Barbero",
    name: "Nuevo",
    active: true,
  });
  assert.equal(db.list("user").length, 6);
  assert.throws(() => call("r", "user", {}));
  assert.throws(() =>
    call("a", "user", {
      id: "a",
      username: "a-local",
      role: "Administrador",
      name: "a",
      active: false,
    }),
  );
  call("a", "user", {
    id: "r",
    username: "r-local",
    role: "Recepcionista",
    name: "r",
    active: false,
  });
  assert.throws(() => call("r", "view", { month: "2026-12" }), /expirada/);
  db.put("session", "hashb", { user: "b", version: 1, expires: 0 });
  assert.throws(() => call("b", "view", { month: "2026-12" }), /expirada/);
  call("r2", "logout");
  assert.throws(() => call("r2", "view", { month: "2026-12" }), /expirada/);
});
const input = {
  type: "Ingresos",
  barber: "b",
  requestId: "report1",
  date: "2026-12-11",
  time: "10:15",
  answers: { hora: "10:00", resultado: "Cumple" },
};
test("Un solo registro por turno y acceso individual", () => {
  const { db, call } = fixture();
  db.put("slot", "s", {
    type: "Ingresos",
    barber: "b",
    date: input.date,
    time: "10:00",
    until: "10:20",
  });
  call("r", "report", { ...input, slot: "s" });
  assert.throws(() =>
    call("r2", "report", { ...input, slot: "s", requestId: "second" }),
  );
  assert.throws(() => call("r", "report", { ...input, id: "report1" }));
  assert.throws(() => call("b", "report", input));
  const other = call("c", "view", { month: "2026-12", barber: "b" });
  assert.equal(other.reports.length, 0);
  assert.equal(other.slots.length, 0);
  assert.equal(other.results[0].id, "c");
  call("a", "report", {
    ...input,
    id: "report1",
    answers: { hora: "10:10", resultado: "No cumple" },
  });
  call("a", "invalidate", { id: "report1" });
  assert.equal(
    call("b", "view", { month: "2026-12" }).results[0].stats[0].n,
    0,
  );
});
test("Generación repetible sin reprogramar, ausencia y vencimiento", () => {
  const { db, c, call } = fixture();
  call("a", "schedule", {
    type: "Limpieza",
    days: [5],
    count: 3,
    window: 10,
    start: "10:00",
    end: "12:00",
    fixed: [],
    barbers: [],
    each: true,
    active: true,
  });
  db.put("absence", "c/2026-12-11", { active: true });
  c.generate_(db, "2026-12-11", () => 0.23);
  const slots = db.list("slot");
  assert.equal(slots.length, 3);
  assert.ok(slots.every((s) => s.barber === "b"));
  c.generate_(db, "2026-12-11", () => 0.99);
  assert.deepEqual(db.list("slot"), slots);
  for (const s of slots) {
    assert.equal(c.slotState_(s, "2026-12-11T13:00"), "Vencido");
    assert.throws(() =>
      call("r", "report", { ...input, slot: s.id, time: "10:00" }),
    );
  }
});
test("Cierre, rectificación, cambio de mes, foto y reglas futuras", () => {
  const { db, c, call } = fixture();
  full(c).forEach((r, i) =>
    db.put("report", "old" + i, {
      ...r,
      barber: "b",
      date: "2026-11-09",
      time: "10:00",
    }),
  );
  call("a", "plan", {
    month: "2026-11",
    barber: "b",
    days: 20,
    revenue: 10000,
  });
  call("a", "close", { barber: "b", month: "2026-11", reviewed: true });
  assert.throws(() => call("a", "invalidate", { id: "old0" }), /cerrado/);
  const newRules = { ...c.rules, base: 30 };
  call("a", "rule", { month: "2027-01", rules: newRules });
  assert.equal(call("b", "view", { month: "2027-01" }).results[0].rate, 30);
  db.put("image", "b/40", { url: "foto" });
  const b = call("b", "view", { month: "2026-11" }).results[0];
  assert.equal(b.closed, true);
  assert.equal(b.photo, "foto");
  assert.equal(b.payout, 4000);
  call("a", "reopen", { barber: "b", month: "2026-11" });
  call("a", "invalidate", { id: "old0" });
  const changed = call("b", "view", { month: "2026-11" }).results[0];
  assert.equal(changed.rate, 38);
  assert.equal(changed.photo, "");
});
test("Acceso local, contraseña incorrecta, bloqueo y renovación", () => {
  const { db, call } = fixture();
  call("a", "user", {
    id: "b",
    username: "bruno",
    name: "Bruno",
    password: "primera prueba",
    role: "Barbero",
    active: true,
  });
  const login = (password) =>
    call(null, "login", { username: " BRUNO ", password });
  assert.throws(() => login("incorrecta"), /incorrectos/);
  const { token } = login("primera prueba");
  assert.equal(call(token, "view", { month: "2026-12" }).user.id, "b");
  call("a", "user", {
    id: "b",
    username: "bruno",
    name: "Bruno",
    password: "segunda prueba",
    role: "Barbero",
    active: true,
  });
  assert.throws(() => call(token, "view", { month: "2026-12" }), /expirada/);
  assert.throws(() => login("primera prueba"), /incorrectos/);
  assert.ok(login("segunda prueba").token);
  assert.ok(db.get("credential", "b").hash.startsWith("$2b$10$"));
  for (let i = 0; i < 5; i++)
    assert.throws(() => login("incorrecta"), /incorrectos/);
  assert.throws(() => login("segunda prueba"), /Demasiados/);
});
