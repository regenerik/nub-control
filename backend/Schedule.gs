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
  const period = choice_(p.period || "day", ["day", "week", "month"]);
  const fixed = Array.from(new Set(p.fixed || []));
  ensure_(
    !fixed.length ||
      ((period !== "day" || fixed.length === p.count) &&
        fixed.every(
          (t) => minutes_(t) >= start && minutes_(t) + p.window <= end,
        )),
    "Horarios fijos inválidos",
  );
  let saturday=null;
  if(p.saturday){
    const saturdayStart=minutes_(p.saturday.start), saturdayEnd=minutes_(p.saturday.end);
    ensure_(saturdayEnd-saturdayStart>=p.window,"Horario del sábado inválido");
    const saturdayFixed=Array.from(new Set(p.saturday.fixed||[]));
    ensure_(Boolean(fixed.length)===Boolean(saturdayFixed.length),"Indicá los horarios fijos del sábado");
    ensure_(!saturdayFixed.length||((period!=="day"||saturdayFixed.length===p.count)&&saturdayFixed.every(t=>minutes_(t)>=saturdayStart&&minutes_(t)+p.window<=saturdayEnd)),"Horarios fijos del sábado inválidos");
    saturday={start:p.saturday.start,end:p.saturday.end,fixed:saturdayFixed};
  }
  const barbers = Array.from(new Set(p.barbers));
  barbers.forEach((id) => barber_(db, id));
  if (p.id) {
    const existing=db.get("schedule",p.id);
    ensure_(existing&&!existing.deleted,"Programación inexistente");
    const now=nowLocal_();
    for(const slot of db.list("slot").filter(s=>s.schedule===p.id&&!s.status&&s.date+"T"+s.time>now))
      db.put("slot",slot.id,Object.assign({},slot,{status:"Cancelado",cancelReason:"Programación editada"}));
    const key=p.id+"/"+now.slice(0,10);
    if(db.get("generated",key))db.put("generated",key,{date:now.slice(0,10),reset:true});
  }
  db.put("schedule", p.id || uid_(), {
    type,
    period,
    saturday,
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
// UTC calendar arithmetic on the local business date avoids DST offsets.
function calendarPeriod_(date, period) {
  const start = new Date(date + "T12:00:00Z"),
    end = new Date(start);
  if (period === "week") {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate() + 6);
  } else {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  }
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)];
}
function quantityToday_(rule, date, group, db, random) {
  if (!rule.period || rule.period === "day") {
    const existing=db.list("slot").filter(s=>s.schedule===rule.id&&s.date===date&&s.status!=="Cancelado"&&s.status!=="Reprogramado"&&(!rule.each||s.barber===group[0].id));
    return Math.max(0,rule.count-existing.length);
  }
  let [first, last] = calendarPeriod_(date, rule.period);
  if(rule.period==="week"){
    const monthStart=date.slice(0,7)+"-01";
    const monthEnd=new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10);
    first=first<monthStart?monthStart:first;
    last=last>monthEnd?monthEnd:last;
  }
  const used = db
    .list("slot")
    .filter(
      (s) =>
        s.schedule === rule.id && s.status !== "Cancelado" && s.status !== "Reprogramado" &&
        s.date >= first &&
        s.date <= last &&
        (!rule.each || s.barber === group[0].id),
    ).length;
  const left = Math.max(0, rule.count - used);
  let days = 0;
  for (
    const cursor = new Date(date + "T12:00:00Z");
    cursor.toISOString().slice(0, 10) <= last;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const day = cursor.toISOString().slice(0, 10);
    if (
      rule.days.includes(cursor.getUTCDay()) &&
      group.some((b) => !unavailable_(db, b.id, day))
    )
      days++;
  }
  if (!days) return 0;
  return Math.floor(left / days) + Number(random() < (left % days) / days);
}
function generate_(db, date, random, currentTime) {
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const occupied = db
    .list("slot")
    .filter((s) => s.date === date && s.status !== "Cancelado");
  const earliest = currentTime ? minutes_(currentTime) : 0;
  for (const rule of db
    .list("schedule")
    .filter((s) => s.active && s.days.includes(day))) {
    const key = rule.id + "/" + date;
    if (db.get("generated", key) && !db.get("generated",key).reset) continue;
    const barbers = db
      .list("user")
      .filter(
        (b) =>
          b.active &&
          b.role === "Barbero" &&
          (!rule.barbers.length || rule.barbers.includes(b.id)),
      );
    const hours = day===6 && rule.saturday ? rule.saturday : rule;
    const groups = rule.each ? barbers.map((b) => [b]) : [barbers];
    let missing = 0;
    for (const group of groups) {
      const present = group.filter((b) => !unavailable_(db, b.id, date));
      if (!present.length) continue;
      const count = quantityToday_(rule, date, group, db, random);
      for (let i = 0; i < count; i++) {
        const candidates = [];
        const low = Math.max(minutes_(hours.start), earliest),
          high = minutes_(hours.end) - rule.window;
        const fixed =
          rule.period && rule.period !== "day"
            ? hours.fixed
            : hours.fixed.slice(i, i + 1);
        for (const b of present) {
          for (let t = low; t <= high; t++) {
            if (fixed.length && !fixed.includes(hhmm_(t))) continue;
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
            randomTime: !hours.fixed.length,
          }),
        );
      }
    }
    db.put("generated", key, { date, missing });
  }
}

function tick_() {
  const jobs = locked_(() => {
    const db = db_();
    const now = nowLocal_();
    db.action = "Programación automática";
    rollover_(db, now);
    generate_(db, now.slice(0, 10), Math.random, now.slice(11));
    const jobs = [];
    for (const slot of db.list("slot")) {
      if (!["Pendiente", "Vencido"].includes(slotState_(slot, now))) continue;
      for (const device of db.list("device")) {
        const user = db.get("user", device.user);
        const key = slot.id + "/" + device.id;
        const notice = db.get("notice", key);
        if (!device.active || !device.subscription || !user?.active ||
            user.role === "Barbero" || user.version !== device.version ||
            notice?.sent || notice?.leaseUntil > Date.now() || jobs.length >= 20) continue;
        const claim = uid_();
        db.put("notice", key, { claim, leaseUntil: Date.now() + 120000 });
        jobs.push({key, claim, slot, device});
      }
    }
    db.commit();
    return jobs;
  });

  for (const job of jobs) {
    let status = 0;
    try {
      status = sendPush_(job.device.subscription, job.slot);
    } catch (error) {
      console.warn("Fallo en envío push: " + String(error));
    }
    locked_(() => {
      const db = db_();
      const notice = db.get("notice", job.key);
      if (notice?.claim !== job.claim || notice.sent) return;
      db.action = "Envío de notificación";
      if (status >= 200 && status < 300) {
        db.put("notice", job.key, { sent: nowLocal_() });
      } else {
        db.put("notice", job.key, { leaseUntil: 0 });
        if ([404, 410].includes(status)) {
          const current = db.get("device", job.device.id);
          if (current?.active && JSON.stringify(current.subscription) === JSON.stringify(job.device.subscription))
            db.put("device", job.device.id, Object.assign({}, current, {active:false}));
        }
      }
      db.commit();
    });
  }
}
