import { api } from "./lib";
export async function notifications() {
  if (!("serviceWorker" in navigator) || !("Notification" in window))
    throw Error("Este navegador admite los avisos dentro de la agenda.");
  if ((await Notification.requestPermission()) !== "granted")
    throw Error("Habilitá las notificaciones en el navegador.");
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  if (!reg.pushManager)
    return "Avisos habilitados mientras la aplicación esté abierta.";
  const key = await api<string>("pushKey");
  const bytes = Uint8Array.from(
    atob(key.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
  let sub = await reg.pushManager.getSubscription();
  if (
    sub &&
    String(
      new Uint8Array(sub.options.applicationServerKey || new ArrayBuffer(0)),
    ) !== String(bytes)
  ) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes,
  });
  await api("device", sub.toJSON());
  return "Avisos push habilitados en este dispositivo.";
}
