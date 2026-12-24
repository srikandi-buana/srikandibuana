"use client";

// sb-offline-banner / sb-sync-status (Standards §7.2) — status jujur, bukan hiasan.
// Tampil HANYA saat luring atau ada antrean sungguhan; angka dari antrean nyata.
import { useOfflineQueueCounts, useOnlineStatus } from "@/lib/use-online-status";

export function OfflineBanner() {
  const online = useOnlineStatus();
  const { pending, failed } = useOfflineQueueCounts();
  if (online && pending === 0 && failed === 0) return null;

  const message = !online
    ? "Anda luring — aksi aman seperti check-in akan diantre dan disinkronkan saat kembali daring. Aksi finansial tidak dijalankan otomatis."
    : pending > 0
      ? `Kembali daring — ${pending} aksi menunggu sinkron.`
      : "Semua aksi aman sudah tersinkron.";

  return (
    <div
      className="sb-offline-banner sb-sync-status no-print border-b border-line bg-paper px-4 py-2 text-sm text-ink"
      role="status"
      aria-live="polite"
    >
      <span>{message}</span>
      {failed > 0 ? (
        <span className="ml-2 font-medium text-danger">
          {failed} aksi gagal — perlu tinjauan di perangkat Anda.
        </span>
      ) : null}
    </div>
  );
}
