const CLEAN = [
  "Piso limpio",
  "Sillón limpio",
  "Espejo limpio",
  "Mesada limpia",
  "Productos ordenados",
  "Máquinas limpias",
  "Máquinas y cables ordenados",
  "Herramientas desinfectadas",
  "Capa limpia y guardada",
  "Puesto listo",
];
const DEFAULTS = {
  base: 32,
  arrivalFull: 2,
  arrivalPartial: 1,
  arrivalThreshold: 95,
  serviceBonus: 1,
  serviceMinimum: 12,
  serviceThreshold: 90,
  cleanBonus: 2,
  cleanMinimum: 12,
  cleanThreshold: 90,
  reviewStep: 10,
  reviewCap: 3,
  reviewBonus: 1,
  limits: [35, 50, 60],
  custom: [],
};
const SERVICES = [
  "Corte (30 min)",
  "Corte y barba (45 min)",
  "Corte, barba y toalla (55 min)",
];
const TYPES = ["Ingresos", "Servicios", "Limpieza", "Reseñas"];
function ensure_(value, message) {
  if (!value) throw Error(message);
}
function levels_(r) {
  let totals = [r.base];
  for (const bonuses of [
    [0, r.arrivalPartial, r.arrivalFull],
    [0, r.serviceBonus],
    [0, r.cleanBonus],
    Array.from({ length: r.reviewCap + 1 }, (_, i) => i * r.reviewBonus),
    ...(r.custom || []).map((c) => [0, c.bonus]),
  ]) {
    totals = Array.from(
      new Set(
        totals.flatMap((t) =>
          bonuses.map((b) => Math.round((t + b) * 100) / 100),
        ),
      ),
    );
  }
  return totals.sort((a, b) => a - b);
}
function score_(type, a, r) {
  switch (type) {
    case "Ingresos":
      return a.resultado === "Justificado"
        ? [0, 0]
        : [Number(a.resultado === "Cumple"), 1];
    case "Servicios":
      if(a.estado)return a.estado==="Justificado"?[0,0]:[Number(a.estado==="En horario"),1];
      return a.excepcion === "Sí"
        ? [0, 0]
        : [
            Number(
              a.minutos > 0 &&
                a.minutos <= r.limits[SERVICES.indexOf(a.servicio)],
            ),
            1,
          ];
    case "Limpieza":
      return [CLEAN.filter((k) => a[k] === "Cumple").length, CLEAN.length];
    case "Reseñas":
      return [Number(a.valida === "Sí"), 1];
    default:
      return [Number(a.resultado === "Cumple"), 1];
  }
}
function result_(reports, r, plan, targets) {
  const stats = [...TYPES, ...(r.custom || []).map((c) => c.type)].map(
    (type) => {
      const rows = reports.filter(
        (x) => x.type === type && x.status === "Completado",
      );
      let ok = 0,
        n = 0,
        positive = 0,
        negative = 0;
      for (const row of rows) {
        const [a, b] = score_(type, row.answers, r);
        ok += a;
        n += b;
        if (b) {
          if (a === b && row.answers.critica !== "Sí") positive++;
          else negative++;
        }
      }
      return { type, ok, n, positive, negative, count: rows.length, bonus: 0 };
    },
  );
  const [a, s, c, v] = stats;
  const hasMinimum = r.arrivalMinimum > 0;
  const coverage = hasMinimum ? a.n >= r.arrivalMinimum : plan.days > 0 && a.n === plan.days;
  const critical = reports.filter(
    (x) =>
      x.status === "Completado" &&
      x.type === "Limpieza" &&
      x.answers.critica === "Sí",
  ).length;
  a.bonus = coverage
    ? a.ok === a.n
      ? r.arrivalFull
      : a.ok * 100 >= a.n * r.arrivalThreshold
        ? r.arrivalPartial
        : 0
    : 0;
  s.bonus =
    s.n >= r.serviceMinimum && s.ok * 100 >= s.n * r.serviceThreshold
      ? r.serviceBonus
      : 0;
  c.bonus =
    c.count >= r.cleanMinimum &&
    !critical &&
    c.ok * 100 >= c.n * r.cleanThreshold
      ? r.cleanBonus
      : 0;
  v.bonus =
    Math.min(r.reviewCap, Math.floor(v.ok / r.reviewStep)) * r.reviewBonus;
  for (const extra of r.custom || []) {
    const stat = stats.find((x) => x.type === extra.type);
    if (stat.n >= extra.minimum && stat.ok * 100 >= stat.n * extra.threshold)
      stat.bonus = extra.bonus;
  }
  const totalTargets=targets?TYPES.reduce((sum,type)=>sum+(targets[type]||0),0):0;
  const completeSetup=targets&&TYPES.every(type=>targets[type]>0);
  const maximum=targets?(r.maxCommission??levels_(r).slice(-1)[0]):levels_(r).slice(-1)[0];
  if(targets){
    for(const stat of stats){
      stat.target=targets[stat.type]||0;
      stat.bonus=completeSetup&&totalTargets?Math.min(stat.positive,stat.target)*(maximum-r.base)/totalTargets:0;
    }
  }
  const rate=Math.round((r.base+stats.reduce((sum,stat)=>sum+stat.bonus,0))*100)/100;
  let ceiling = maximum - (critical ? r.cleanBonus : 0);
  if (!hasMinimum && plan.days > 0) {
    const missed = a.n - a.ok;
    const potential =
      a.n > plan.days
        ? 0
        : missed === 0
          ? r.arrivalFull
          : (plan.days - missed) * 100 >= r.arrivalThreshold * plan.days
            ? r.arrivalPartial
            : 0;
    ceiling -= r.arrivalFull - potential;
  }
  if(hasMinimum && a.n>a.ok)ceiling-=r.arrivalFull-r.arrivalPartial;
  if(targets)ceiling=completeSetup&&totalTargets?Math.round((maximum-stats.slice(0,4).reduce((lost,stat)=>lost+stat.negative*(maximum-r.base)/totalTargets,0))*100)/100:maximum;
  return {
    stats,
    totalTargets,
    rate,
    base: r.base,
    maximum,
    ceiling,
    critical,
    covered: targets ? TYPES.every((type,i)=>targets[type]>0&&stats[i].positive+stats[i].negative>=targets[type]) : coverage && s.n >= r.serviceMinimum && c.count >= r.cleanMinimum,
    payout: plan.revenue == null ? null : (plan.revenue * rate) / 100,
  };
}
function attainableLevels_(r,targets){
  const total=TYPES.reduce((sum,type)=>sum+(targets[type]||0),0);
  if(!total||!TYPES.every(type=>targets[type]>0))return [r.base];
  const maximum=r.maxCommission??levels_(r).slice(-1)[0];
  return Array.from(new Set(Array.from({length:total+1},(_,i)=>Math.round((r.base+(maximum-r.base)*i/total)*100)/100)));
}
function validRules_(r) {
  if(r.maxCommission!=null)ensure_(Number.isFinite(r.maxCommission)&&r.maxCommission>=r.base&&r.maxCommission<=100,"La comisión máxima debe estar entre la base y 100 %");
  for (const k of Object.keys(DEFAULTS).filter(
    (k) => !["limits", "custom"].includes(k),
  )) {
    ensure_(
      Number.isFinite(r[k]) && r[k] >= 0 && r[k] <= 1000,
      "Parámetro inválido: " + k,
    );
  }
  for (const k of ["serviceMinimum", "cleanMinimum", "reviewStep", "reviewCap"])
    ensure_(
      Number.isInteger(r[k]) && r[k] > 0 && r[k] <= 100,
      "Cantidad inválida",
    );
  ensure_(
    Array.isArray(r.custom) &&
      r.custom.length <= 12 &&
      new Set(r.custom.map((c) => c.type)).size === r.custom.length &&
      r.custom.every(
        (c) =>
          typeof c.type === "string" &&
          Number.isInteger(c.minimum) &&
          c.minimum > 0 &&
          Number.isFinite(c.threshold) &&
          c.threshold >= 0 &&
          c.threshold <= 100 &&
          Number.isInteger(c.bonus) &&
          c.bonus >= 0 &&
          c.bonus <= 100,
      ),
    "Criterio adicional inválido",
  );
  ensure_(
    r.arrivalPartial <= r.arrivalFull &&
      [r.arrivalThreshold, r.serviceThreshold, r.cleanThreshold].every(
        (v) => v <= 100,
      ) &&
      levels_(r).slice(-1)[0] <= 100,
    "Porcentajes inválidos",
  );
  ensure_(
    Array.isArray(r.limits) &&
      r.limits.length === 3 &&
      r.limits.every((v) => Number.isInteger(v) && v > 0),
    "Duraciones inválidas",
  );
  return r;
}
