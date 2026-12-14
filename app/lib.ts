export type Role = "Administrador" | "Recepcionista" | "Barbero";
export type User = {
  id: string;
  name: string;
  role: Role;
  active: boolean;
  username?: string;
  hasPassword?: boolean;
  cashCell?:string;
  guarantee?:number|null;
};
export type Answers = Record<string, string>;
export type Report = {
  id: string;
  barber: string;
  date: string;
  time: string;
  type: string;
  status: string;
  answers: Answers;
  score: [number, number];
  notes: string;
  submittedAt?: string;
  created?: string;
  actor: string;
  slot?:string;
};
export type Slot = {
  id: string;
  barber: string;
  date: string;
  time: string;
  until: string;
  type: string;
  status: string;
  randomTime?: boolean;
  postponeReason?: string;
  postponeNotes?: string;
};
export type Schedule = {
  period?: "day" | "week" | "month";
  saturday?: {start:string;end:string;fixed:string[]};
  id: string;
  type: string;
  days: number[];
  count: number;
  window: number;
  start: string;
  end: string;
  fixed: string[];
  each: boolean;
  active: boolean;
  barbers: string[];
};
export type Stat = {
  type: string;
  target?:number;
  ok: number;
  n: number;
  count: number;
  positive: number;
  negative: number;
  bonus: number;
};
export type Result = {
  levels?:number[];
  trend: { day: string; rate: number }[];
  id: string;
  name: string;
  active: boolean;
  closed: boolean;
  rate: number;
  base: number;
  maximum: number;
  totalTargets?:number;
  ceiling: number;
  prior: number | null;
  covered: boolean;
  critical: number;
  payout: number | null;
  photo: string;
  cashError?:string|null;
  guarantee?:number|null;
  total?:number|null;
  plan: { days: number | null; revenue: number | null };
  stats: Stat[];
};
export type Data = {
  zone: string;
  unassigned: { id: string; date: string; missing: number }[];
  user: User;
  now: string;
  results: Result[];
  reports: Report[];
  slots: Slot[];
  users: User[];
  types: { id: string; name: string; questions: string[] }[];
  services: string[];
  clean: string[];
  levels: number[];
  rules: Record<
    string,
    | number
    | number[]
    | { type: string; minimum: number; threshold: number; bonus: number }[]
  > & {
    custom: {
      type: string;
      minimum: number;
      threshold: number;
      bonus: number;
    }[];
  };
  cashSources?:{id:string;spreadsheet:string;tabs?:string[]}[];
  schedules: Schedule[];
  images: { id: string; url: string }[];
  absences: { id: string; date: string; barber: string; active: boolean }[];
  audit: {
    at: string;
    action: string;
    actor: string;
  slot?:string;
    entity: string;
    id: string;
    reason: string;
    before: unknown;
    value: unknown;
    role: string;
  }[];
};
export type Mutate = (
  action: string,
  data: Record<string, unknown>,
) => Promise<boolean>;
export const categories = ["Ingresos", "Servicios", "Limpieza", "Reseñas"];
export const currency = (n: number | null) =>
  n == null
    ? "Sin cargar"
    : n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
export const fmtDate = (d: string) =>
  d.slice(0, 10).split("-").reverse().join("/");
export const typeName = (d: Data, id: string) =>
  d.types.find((t) => t.id === id)?.name || (id==="Ingresos"?"Puntualidad":id==="Servicios"?"Servicio en horario":id);
export async function api<T>(action: string, data: unknown = {}): Promise<T> {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) throw Error("Falta configurar la URL de Apps Script.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action,
      data,
      token: sessionStorage.getItem("nub.session"),
    }),
    credentials: "omit",
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(55000),
  });
  if (!res.ok)
    throw Error("El servicio no está disponible (" + res.status + ").");
  const value = await res.json();
  if (!value.ok) throw Error(value.error);
  return value.data as T;
}
export function csv(reports: Report[], d: Data) {
  const cell = (v: string) =>
    '"' + (/^[=+@\-\s]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
  const rows = [
    [
      "Fecha",
      "Hora",
      "Barbero",
      "Tipo",
      "Estado",
      "Observaciones",
      "Respuestas",
    ],
    ...reports.map((r) => [
      r.date,
      r.time,
      d.results.find((b) => b.id === r.barber)?.name || "",
      typeName(d, r.type),
      r.status,
      r.notes,
      JSON.stringify(r.answers),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "nub-controles.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
