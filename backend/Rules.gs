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
  if(targets){
    const bonuses=[r.arrivalFull,r.serviceBonus,r.cleanBonus,r.reviewCap*r.reviewBonus];
    for(let i=0;i<TYPES.length;i++){
      const stat=stats[i],target=targets[TYPES[i]]||0;
      stat.target=target;
      stat.bonus=target>0&&stat.positive>=target&&stat.negative===0?bonuses[i]:0;
    }
  }
  const rate =
    Math.round((r.base + stats.reduce((t, x) => t + x.bonus, 0)) * 100) / 100;
  const maximum = levels_(r).slice(-1)[0];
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
  if(targets)ceiling=maximum-stats.slice(0,4).reduce((lost,stat,i)=>lost+(stat.negative?[r.arrivalFull,r.serviceBonus,r.cleanBonus,r.reviewCap*r.reviewBonus][i]:0),0);
  return {
    stats,
    rate,
    base: r.base,
    maximum,
    ceiling,
    critical,
    covered: targets ? TYPES.every((type,i)=>targets[type]>0&&stats[i].positive+stats[i].negative>=targets[type]) : coverage && s.n >= r.serviceMinimum && c.count >= r.cleanMinimum,
    payout: plan.revenue == null ? null : (plan.revenue * rate) / 100,
  };
}
function validRules_(r) {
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
