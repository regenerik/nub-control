self.addEventListener("push", (event) => {
  const d = event.data?.json()?.data;
  if (d?.slot)
    event.waitUntil(
      self.registration.showNotification(d.title, {
        body: d.body,
        tag: d.slot,
        requireInteraction: true,
        data: { slot: d.slot },
      }),
    );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(
      "/?control=" + encodeURIComponent(event.notification.data?.slot || ""),
    ),
  );
});
