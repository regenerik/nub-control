import { useState } from "react";
import { Data, Mutate, categories, typeName } from "./lib";
const ruleLabels: Record<string, string> = {
  base: "Comisión base (%)",
  arrivalFull: "Ingreso perfecto (pp)",
  arrivalPartial: "Ingreso parcial (pp)",
  arrivalThreshold: "Umbral de ingreso (%)",
  serviceBonus: "Bono de servicios (pp)",
  serviceMinimum: "Mínimo de servicios",
  serviceThreshold: "Cumplimiento de servicios (%)",
  cleanBonus: "Bono de limpieza (pp)",
  cleanMinimum: "Mínimo de auditorías",
  cleanThreshold: "Cumplimiento de limpieza (%)",
  reviewStep: "Reseñas por escalón",
  reviewCap: "Máximo de escalones",
  reviewBonus: "Puntos por escalón",
  limits: "Límites por servicio, en minutos",
};
export function Admin({
  d,
  month,
  mutate,
}: {
  d: Data;
  month: string;
  mutate: Mutate;
}) {
  const [tab, setTab] = useState("Equipo"),
    [userId, U] = useState(""),
    [sid, S] = useState(""),
    [bid, B] = useState(d.results[0]?.id || ""),
    [file, F] = useState(""),
    [level, L] = useState(d.levels[0]);
  const user = d.users.find((x) => x.id === userId),
    schedule = d.schedules.find((x) => x.id === sid),
    barber = d.results.find((x) => x.id === bid),
    photo = d.images.find((x) => x.id === bid + "/" + level)?.url;
  const barberSelect = (
    <label>
      Barbero
      <select
        value={bid}
        onChange={(e) => {
          B(e.target.value);
          F("");
        }}
        required
      >
        {d.results.map((b) => (
          <option value={b.id} key={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
  const field = (
    label: string,
    name: string,
    type = "text",
    value: string | number = "",
    required = true,
  ) => (
    <label key={name}>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
  const select = (
    name: string,
    label: string,
    options: string[],
    v?: string,
  ) => (
    <label>
      {label}
      <select name={name} defaultValue={v}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <h2>Administración</h2>
      <div className="filters">
        {[
          "Equipo",
          "Liquidación",
          "Reglas",
          "Programación",
          "Calendario",
          "Fotografías",
          "Tipos",
          "Ajustes",
          "Auditoría",
        ].map((k) => (
          <button
            className={tab === k ? "" : "quiet"}
            key={k}
            onClick={() => {
              setTab(k);
              F("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === "Auditoría" ? (
        <>
          {!d.audit.length && <p>Sin movimientos en el período.</p>}
          {d.audit.map((a, i) => (
            <details key={i}>
              <summary>
                {new Date(a.at).toLocaleString("es-AR")} · {a.action} · {a.role}
              </summary>
              <p>
                {d.users.find((u) => u.id === a.actor)?.name || a.actor} ·{" "}
                {a.reason}
              </p>
              <pre>
                {JSON.stringify(
                  { anterior: a.before, nuevo: a.value },
                  null,
                  2,
                )}
              </pre>
            </details>
          ))}
        </>
      ) : (
        <form
          key={[tab, userId, sid, bid, month].join("/")}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form),
              v = Object.fromEntries(f),
              reason = String(v.reason),
              num = (k: string) => Number(v[k]);
            let action = "",
              p: Record<string, unknown> = {};
            switch (tab) {
              case "Equipo":
                action = "user";
                p = { ...v, id: userId, active: f.has("active") };
                break;
              case "Liquidación":
                action = String(v.operation);
                p = {
                  barber: bid,
                  month,
                  days: num("days"),
                  revenue: v.revenue === "" ? null : num("revenue"),
                  reviewed: f.has("reviewed"),
                };
                break;
              case "Reglas":
                action = "rule";
                p = {
                  month: v.effective,
                  rules: Object.fromEntries(
                    Object.keys(d.rules).map((k) => [
                      k,
                      k === "custom"
                        ? d.types
                            .filter((t) => f.has("enable" + t.id))
                            .map((t) => ({
                              type: t.id,
                              minimum: num("min" + t.id),
                              threshold: num("pct" + t.id),
                              bonus: num("bon" + t.id),
                            }))
                        : k === "limits"
                          ? String(v[k]).split(",").map(Number)
                          : num(k),
                    ]),
                  ),
                };
                break;
              case "Programación":
                action = "schedule";
                p = {
                  ...v,
                  id: sid,
                  count: num("count"),
                  window: num("window"),
                  barbers: f.getAll("barbers"),
                  days: f.getAll("days").map(Number),
                  each: f.has("each"),
                  active: f.has("active"),
                  fixed: String(v.fixed || "")
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                };
                break;
              case "Calendario":
                action = "calendar";
                p = { date: v.date, barber: v.barber, active: f.has("active") };
                break;
              case "Ajustes":
                action = "settings";
                p = { zone: v.zone };
                break;
              case "Tipos":
                action = "type";
                p = {
                  name: v.name,
                  questions: String(v.questions)
                    .split("\n")
                    .map((v) => v.trim())
                    .filter(Boolean),
                };
                break;
              case "Fotografías":
                action = "photo";
                if (!file && !photo) return;
                p = { barber: bid, month, level, file };
                break;
            }
            if (!confirm("¿Confirmás el cambio en " + tab.toLowerCase() + "?"))
              return;
            if (await mutate(action, { ...p, reason })) {
              F("");
              const password = form.elements.namedItem("password");
              if (password instanceof HTMLInputElement) password.value = "";
            }
          }}
        >
          {tab === "Equipo" && (
            <>
              <label>
                Usuario
                <select value={userId} onChange={(e) => U(e.target.value)}>
                  <option value="">Crear usuario</option>
                  {d.users.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              {field("Nombre", "name", "text", user?.name)}
              {field("Usuario de acceso", "username", "text", user?.username)}
              <label>
                {user?.hasPassword
                  ? "Nueva contraseña (opcional)"
                  : "Contraseña inicial"}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required={!user?.hasPassword}
                />
              </label>
              {select(
                "role",
                "Rol",
                ["Barbero", "Recepcionista", "Administrador"],
                user?.role,
              )}
              <label>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={user?.active ?? true}
                />{" "}
                Usuario activo
              </label>
              <small>
                Guardar cambios cierra las sesiones anteriores de este usuario.
                Usá al menos 10 caracteres para la contraseña.
              </small>
              {user?.role === "Barbero" && (
                <button
                  className="quiet"
                  type="button"
                  onClick={() => {
                    B(user.id);
                    setTab("Fotografías");
                  }}
                >
                  Gestionar fotografías por nivel
                </button>
              )}
            </>
          )}
          {tab === "Liquidación" && (
            <>
              {barberSelect}
              <p>
                {month} ·{" "}
                {barber?.closed
                  ? "Aprobado"
                  : barber?.covered
                    ? "Cobertura completa"
                    : "Revisar cobertura"}
              </p>
              <label>
                Operación
                <select name="operation">
                  {barber?.closed ? (
                    <option value="reopen">Reabrir el mes</option>
                  ) : (
                    <>
                      <option value="plan">
                        Guardar jornadas y facturación
                      </option>
                      <option value="close">
                        Aprobar los datos guardados y cerrar
                      </option>
                    </>
                  )}
                </select>
              </label>
              {field(
                "Jornadas evaluables previstas",
                "days",
                "number",
                barber?.plan.days ?? "",
                false,
              )}
              {field(
                "Facturación de caja (ARS)",
                "revenue",
                "number",
                barber?.plan.revenue ?? "",
                false,
              )}
              <label>
                <input name="reviewed" type="checkbox" /> Verifiqué jornadas,
                excepciones y tres controles semanales por rubro sobre los datos
                guardados.
              </label>
            </>
          )}
          {tab === "Reglas" && (
            <>
              {field("Vigencia desde el mes", "effective", "month")}
              <div className="grid2">
                {Object.entries(d.rules)
                  .filter(([k]) => k !== "custom")
                  .map(([k, v]) =>
                    field(
                      ruleLabels[k],
                      k,
                      Array.isArray(v) ? "text" : "number",
                      String(v),
                    ),
                  )}
              </div>
              {d.types.map((t) => {
                const c = d.rules.custom?.find((x) => x.type === t.id);
                return (
                  <fieldset key={t.id}>
                    <legend>{t.name}</legend>
                    <label>
                      <input
                        type="checkbox"
                        name={"enable" + t.id}
                        defaultChecked={!!c}
                      />{" "}
                      Incluir en la comisión
                    </label>
                    {field(
                      "Controles mínimos",
                      "min" + t.id,
                      "number",
                      c?.minimum ?? 1,
                    )}
                    {field(
                      "Cumplimiento requerido (%)",
                      "pct" + t.id,
                      "number",
                      c?.threshold ?? 100,
                    )}
                    {field(
                      "Puntos de comisión",
                      "bon" + t.id,
                      "number",
                      c?.bonus ?? 0,
                    )}
                  </fieldset>
                );
              })}
            </>
          )}
          {tab === "Programación" && (
            <>
              {d.unassigned?.map((v) => (
                <p className="notice" key={v.id}>
                  {v.date} · {v.missing} controles sin espacio en la ventana de
                  trabajo.
                </p>
              ))}
              <label>
                Programación
                <select value={sid} onChange={(e) => S(e.target.value)}>
                  <option value="">Crear programación</option>
                  {d.schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {typeName(d, s.type)} · {s.start}–{s.end} ·{" "}
                      {s.active ? "Activa" : "Inactiva"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tipo
                <select name="type" defaultValue={schedule?.type}>
                  {[...categories, ...d.types.map((t) => t.id)].map((k) => (
                    <option value={k} key={k}>
                      {typeName(d, k)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid2">
                {field(
                  "Cantidad diaria",
                  "count",
                  "number",
                  schedule?.count ?? 1,
                )}
                {field(
                  "Plazo en minutos",
                  "window",
                  "number",
                  schedule?.window ?? 15,
                )}
                {field("Desde", "start", "time", schedule?.start ?? "10:00")}
                {field("Hasta", "end", "time", schedule?.end ?? "18:00")}
              </div>
              {field(
                "Horas fijas separadas por coma (vacío para aleatorio)",
                "fixed",
                "text",
                schedule?.fixed.join(", ") || "",
                false,
              )}
              <fieldset>
                <legend>Días de aplicación</legend>
                {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map(
                  (x, i) => (
                    <label key={x}>
                      <input
                        type="checkbox"
                        name="days"
                        value={i}
                        defaultChecked={
                          schedule ? schedule.days.includes(i) : i > 0
                        }
                      />
                      {x}
                    </label>
                  ),
                )}
              </fieldset>
              <fieldset>
                <legend>Barberos incluidos (vacío para todos)</legend>
                {d.results
                  .filter((b) => b.active)
                  .map((b) => (
                    <label key={b.id}>
                      <input
                        name="barbers"
                        type="checkbox"
                        value={b.id}
                        defaultChecked={schedule?.barbers.includes(b.id)}
                      />
                      {b.name}
                    </label>
                  ))}
              </fieldset>
              <label>
                <input
                  type="checkbox"
                  name="each"
                  defaultChecked={schedule?.each ?? true}
                />{" "}
                Cantidad por barbero
              </label>
              <label>
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={schedule?.active ?? true}
                />{" "}
                Programación activa
              </label>
            </>
          )}
          {tab === "Calendario" && (
            <>
              {field("Fecha", "date", "date")}
              <label>
                Alcance
                <select name="barber">
                  <option value="">Todo el local</option>
                  {d.results.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input name="active" type="checkbox" defaultChecked /> Día no
                laborable o ausencia
              </label>
              {d.absences
                .filter((v) => v.active)
                .map((v) => (
                  <p key={v.id}>
                    {v.date} ·{" "}
                    {d.results.find((b) => b.id === v.barber)?.name ||
                      "Local cerrado"}
                  </p>
                ))}
            </>
          )}
          {tab === "Ajustes" &&
            field("Zona horaria del local (IANA)", "zone", "text", d.zone)}
          {tab === "Tipos" && (
            <>
              {field("Nombre del control adicional", "name")}
              <label>
                Preguntas, una por línea
                <textarea required name="questions" />
              </label>
              <small>
                Los controles adicionales se guardan con resultado y
                observaciones. Podés vincular un bono a este tipo en Reglas para
                un período futuro.
              </small>
            </>
          )}
          {tab === "Fotografías" && (
            <>
              {barberSelect}
              <label>
                Nivel de comisión
                <select
                  value={level}
                  onChange={(e) => {
                    L(Number(e.target.value));
                    F("");
                  }}
                >
                  {d.levels.map((n) => (
                    <option key={n} value={n}>
                      {n} % ·{" "}
                      {d.images.some((x) => x.id === bid + "/" + n && x.url)
                        ? "Cargada"
                        : "Faltante"}
                    </option>
                  ))}
                </select>
              </label>
              {(file || photo) && (
                <img
                  className="avatar"
                  src={file || photo}
                  alt="Vista previa"
                />
              )}
              <label>
                Foto (JPEG, PNG o WebP · hasta 2 MB)
                <input
                  key={level}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    F("");
                    if (!f) return;
                    if (f.size > 2097152) {
                      e.target.setCustomValidity("Máximo 2 MB");
                      e.target.reportValidity();
                      return;
                    }
                    e.target.setCustomValidity("");
                    const reader = new FileReader();
                    reader.onload = () => F(String(reader.result));
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
            </>
          )}
          {field("Motivo para la auditoría", "reason")}
          <button>
            {tab === "Fotografías" && !file && photo
              ? "Eliminar fotografía"
              : "Guardar cambios"}
          </button>
        </form>
      )}
    </>
  );
}
