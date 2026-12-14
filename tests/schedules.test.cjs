const test = require("node:test"),
  assert = require("node:assert/strict"),
  { fixture } = require("./fixture.cjs");
const settings = {
  type: "Limpieza",
  barbers: [],
  each: true,
  active: true,
  start: "10:00",
  end: "15:00",
  window: 10,
  days: [1, 2, 3, 4, 5],
  count: 3,
  fixed: [],
};
function runDates(c, db, first, last, rand) {
  for (
    let d = new Date(first + "T12:00:00Z");
    d.toISOString().slice(0, 10) <= last;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const day = d.toISOString().slice(0, 10);
    c.generate_(db, day, () => rand);
    c.generate_(db, day, () => 1 - rand);
  }
}
test("Tres controles por semana por barbero en días sorteados, sin repetir al reiniciar", () => {
  for (const chance of [0.02, 0.98]) {
    const { c, db, call } = fixture();
    call("a", "schedule", { ...settings, period: "week", reason: undefined });
    db.put("absence", "local/2026-12-09", { active: true });
    runDates(c, db, "2026-12-07", "2026-12-13", chance);
    for (const id of ["b", "c"]) {
      const slots = db.list("slot").filter((s) => s.barber === id);
      assert.equal(slots.length, 3);
      assert.equal(new Set(slots.map((s) => s.date)).size, 3);
      assert.ok(
        slots.every(
          (s) =>
            s.date !== "2026-12-09" &&
            s.date <= "2026-12-11" &&
            s.time >= "10:00" &&
            s.until <= "15:00",
        ),
      );
      assert.equal(
        slots.some((s) => s.date === "2026-12-07"),
        chance < 0.5,
      );
    }
    runDates(c, db, "2026-12-14", "2026-12-20", chance);
    assert.equal(db.list("slot").length, 12);
  }
});
test("Cupo mensual del equipo y horas fijas en días aleatorios", () => {
  const { c, db, call } = fixture();
  call("a", "schedule", {
    ...settings,
    period: "month",
    count: 5,
    fixed: ["12:30"],
    each: false,
  });
  runDates(c, db, "2026-12-11", "2026-12-31", 0.43);
  assert.equal(db.list("slot").length, 5);
  assert.ok(db.list("slot").every((s) => s.time === "12:30"));
  runDates(c, db, "2027-01-01", "2027-01-31", 0.53);
  assert.equal(db.list("slot").length, 10);
});
test("Días fijos de programaciones anteriores conservan su cantidad diaria", () => {
  const { c, db } = fixture();
  db.put("schedule", "original", {
    ...settings,
    days: [1, 3],
    count: 1,
    fixed: ["12:00"],
  });
  runDates(c, db, "2026-12-07", "2026-12-13", 0.5);
  assert.deepEqual(
    db.list("slot").map((s) => s.date),
    ["2026-12-07", "2026-12-07", "2026-12-09", "2026-12-09"],
  );
});
test("Reglas y mínimos desde el mes en curso, con conservación del mes anterior", () => {
  const { c, db, call } = fixture(),
    m = "2026-12";
  call("a", "minimum", { type: "Limpieza", month: m, minimum: 3 });
  const rules = { ...c.rules, base: 34 };
  delete rules.cleanMinimum;
  delete rules.serviceMinimum;
  call("a", "rule", { month: m, rules });
  assert.equal(c.rules_(db, m).cleanMinimum, 3);
  assert.equal(c.summary_(db, "b", m).rate, 32);
  assert.equal(c.summary_(db, "b", "2026-11").rate, 32);
  assert.throws(
    () => call("a", "rule", { month: "2026-11", rules }),
    /mes actual/,
  );
  assert.throws(() =>
    call("a", "minimum", { type: "Servicios", month: m, minimum: 0 }),
  );
  call("a", "user", {
    username: "nuevo",
    name: "Nuevo",
    role: "Barbero",
    active: true,
    password: "ejemplo local",
    reason: undefined,
  });
  assert.equal(db.reason, "Alta de usuario");
});

test("Servicio observado, mínimos de puntualidad y escalones de reseñas",()=>{
 const {c,db,call}=fixture(),month="2026-12";
 for(const [estado,expected] of [["En horario",[1,1]],["Atrasado",[0,1]],["Justificado",[0,0]]]){
 const a=c.answers_("Servicios",{estado},db);
 assert.deepEqual(Array.from(c.score_("Servicios",a,c.rules)),expected);
 }
 for(const [type,minimum] of [["Ingresos",2],["Reseñas",3]])call("a","minimum",{month,type,minimum});
 const r=c.rules_(db,month),report=(type,answers)=>({type,answers,status:"Completado"});
 const rows=[report("Ingresos",{resultado:"Cumple"}),...Array.from({length:6},()=>report("Reseñas",{valida:"Sí"}))];
 assert.equal(c.result_(rows,r,{}).rate,34);
 rows.push(report("Ingresos",{resultado:"Cumple"}));assert.equal(c.result_(rows,r,{}).rate,36);
 call("a","minimum",{month,type:"Ingresos",minimum:null});assert.equal(c.result_(rows,c.rules_(db,month),{}).rate,34);
 call("a","plan",{month,barber:"b",days:2,revenue:1000,reason:undefined});assert.ok(db.reason);
});
