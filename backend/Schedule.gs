function minutes_(v) {
  const parts = clock_(v).split(":").map(Number);
  return parts[0] * 60 + parts[1];
}
function hhmm_(m) {
  return (
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0")
  );
}
function slotState_(s, now) {
  if (s.status) return s.status;
  if (now < s.date + "T" + s.time) return "Programado";
  return now > s.date + "T" + s.until ? "Vencido" : "Pendiente";
}
function saveSchedule_(db, p) {
  const type = choice_(p.type, [...TYPES, ...db.list("type").map((t) => t.id)]),
    start = minutes_(p.start),
    end = minutes_(p.end);
  ensure_(
    Array.isArray(p.days) &&
      p.days.length &&
      p.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    "Días inválidos",
  );
  ensure_(
    Number.isInteger(p.count) &&
      p.count >= 1 &&
      p.count <= 30 &&
      Number.isInteger(p.window) &&
      p.window > 0 &&
      end - start >= p.window,
    "Horario o plazo inválido",
  );
  const fixed = Array.from(new Set(p.fixed || []));
  ensure_(
    !fixed.length ||
      (fixed.length === p.count &&
        fixed.every(
          (t) => minutes_(t) >= start && minutes_(t) + p.window <= end,
        )),
    "Horarios fijos inválidos",
  );
  const barbers = Array.from(new Set(p.barbers));
  barbers.forEach((id) => barber_(db, id));
  if (p.id) ensure_(db.get("schedule", p.id), "Programación inexistente");
  db.put("schedule", p.id || uid_(), {
    type,
    days: p.days,
    start: p.start,
    end: p.end,
    count: p.count,
    window: p.window,
    fixed,
    barbers,
    each: p.each === true,
    active: p.active === true,
  });
}
function unavailable_(db, id, d) {
  return (
    db.get("absence", "local/" + d)?.active ||
    db.get("absence", id + "/" + d)?.active ||
    !db.get("user", id)?.active
  );
}
function generate_(db, date, random) {
  const day = new Date(date + "T12:00:00Z").getUTCDay(),
    occupied = db
      .list("slot")
      .filter((s) => s.date === date && s.status !== "Cancelado");
  for (const rule of db
    .list("schedule")
    .filter((s) => s.active && s.days.includes(day))) {
    const key = rule.id + "/" + date;
    if (db.get("generated", key)) continue;
    const barbers = db
      .list("user")
      .filter(
        (b) =>
          b.role === "Barbero" &&
          !unavailable_(db, b.id, date) &&
          (!rule.barbers.length || rule.barbers.includes(b.id)),
      );
    let missing = 0;
    const groups = rule.each ? barbers.map((b) => [b]) : [barbers];
    for (const group of groups)
      for (let i = 0; i < rule.count; i++) {
        const candidates = [];
        for (const b of group) {
          const low = rule.fixed.length
              ? minutes_(rule.fixed[i])
              : minutes_(rule.start),
            high = rule.fixed.length ? low : minutes_(rule.end) - rule.window;
          for (let t = low; t <= high; t++)
            if (
              !occupied.some(
                (s) =>
                  s.barber === b.id &&
                  t < minutes_(s.until) &&
                  t + rule.window > minutes_(s.time),
              )
            )
              candidates.push([b.id, t]);
        }
        if (!candidates.length) {
          missing++;
          continue;
        }
        const [barber, t] =
          candidates[Math.floor(random() * candidates.length)];
        occupied.push(
          db.put("slot", uid_(), {
            schedule: rule.id,
            date,
            time: hhmm_(t),
            until: hhmm_(t + rule.window),
            type: rule.type,
            barber,
            status: "",
          }),
        );
      }
    db.put("generated", key, { date, missing });
  }
}
function tick_() {
  locked_(() => {
    const db = db_(),
      now = nowLocal_(),
      day = now.slice(0, 10);
    db.action = "Programación automática";
    generate_(db, day, Math.random);
    for (const s of db
      .list("slot")
      .filter(
        (s) => s.date === day && !s.status && unavailable_(db, s.barber, day),
      ))
      db.put("slot", s.id, Object.assign({}, s, { status: "Cancelado" }));
    db.commit();
    let budget = 20;
    for (const s of db
      .list("slot")
      .filter((s) => slotState_(s, now) === "Pendiente")) {
      for (const device of db.list("device")) {
        const u = db.get("user", device.user),
          key = s.id + "/" + device.id;
        if (
          !device.active ||
          !device.subscription ||
          !u?.active ||
          u.role === "Barbero" ||
          u.version !== device.version ||
          db.get("notice", key) ||
          budget <= 0
        )
          continue;
        budget--;
        let status;
        try {
          status = sendPush_(device.subscription, s);
        } catch {
          console.warn("Fallo en envío push");
          continue;
        }
        if (status >= 200 && status < 300) db.put("notice", key, { sent: now });
        else if ([404, 410].includes(status))
          db.put("device", device.id, { active: false });
        else console.warn("Web Push " + status);
      }
    }
    db.commit();
  });
}
