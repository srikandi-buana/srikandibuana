/**
 * Service Worker Web Push — Srikandi Buana.
 * Menangani event push (notifikasi) + klik notifikasi → buka percakapan.
 */
self.addEventListener("push", (event) => {
  let data = { judul: "Pesan baru · Srikandi Buana", isi: "Anda menerima pesan baru.", url: "/app/pesan" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {
    /* data non-JSON — pakai default */
  }
  event.waitUntil(
    self.registration.showNotification(data.judul, {
      body: data.isi,
      icon: "/brand/emblem-gold.png",
      badge: "/brand/emblem-gold.png",
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app/pesan";
  event.waitUntil(
    (async () => {
      const semua = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const klien of semua) {
        if ("focus" in klien) {
          await klien.focus();
          if ("navigate" in klien) await klien.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
