// Antrean offline untuk aksi aman (D5 check-in/tugas, D3 kontribusi draft).
//
// Aturan yang mengikat (UX §7.10–11 · V10_DOMAIN_BIDANG_LAPANGAN §REFACTOR Fase 5):
//  - aksi AMAN dapat diantre saat luring; aksi finansial TIDAK PERNAH dikirim
//    otomatis (kontribusi = draft lokal + konfirmasi pengguna saat daring);
//  - status per entri jujur: tertunda / terkirim / gagal (+ lastError);
//  - replay idempoten: id entri dibuat klien; respons 409 "sudah absen" dari
//    POST /api/mobile/checkins berarti SUDAH TERCATAT → terkirim (duplikat).
//
// Modul murni tanpa dependensi DOM/server; storage injectable agar teruji di Node.

export type OfflineMutationKind = "check_in" | "contribution_draft";
export type OfflineEntryStatus = "tertunda" | "terkirim" | "gagal";

export interface OfflineQueueEntry {
  /** UUID buatan klien — kunci idempoten replay. */
  id: string;
  kind: OfflineMutationKind;
  payload: Record<string, unknown>;
  /** Label manusia jujur untuk UI (bukan angka statis). */
  label: string;
  createdAt: string;
  attempts: number;
  status: OfflineEntryStatus;
  lastError?: string;
  note?: string;
}

export interface QueueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type TransportResult =
  | { status: "ok"; note?: string }
  | { status: "duplicate"; note?: string }
  | { status: "error"; error: string };

export type OfflineTransport = (entry: OfflineQueueEntry) => Promise<TransportResult>;

export interface FlushReport {
  sent: number;
  duplicates: number;
  failed: number;
  skipped: number;
}

/** Hanya jenis aksi yang aman dikirim otomatis saat kembali daring. */
export const AUTO_SEND_KINDS: Record<OfflineMutationKind, boolean> = {
  check_in: true,
  contribution_draft: false, // finansial: draft lokal + konfirmasi (pessimistic)
};

export const QUEUE_STORAGE_KEY = "sb_offline_queue_v1";

const ENTRY_STATUSES: readonly OfflineEntryStatus[] = ["tertunda", "terkirim", "gagal"];

function validEntry(value: unknown): value is OfflineQueueEntry {
  const entry = value as OfflineQueueEntry;
  return Boolean(
    entry &&
      typeof entry.id === "string" &&
      typeof entry.kind === "string" &&
      entry.kind in AUTO_SEND_KINDS &&
      typeof entry.label === "string" &&
      typeof entry.createdAt === "string" &&
      typeof entry.attempts === "number" &&
      ENTRY_STATUSES.includes(entry.status)
  );
}

export interface OfflineQueue {
  enqueue(input: {
    id: string;
    kind: OfflineMutationKind;
    payload: Record<string, unknown>;
    label: string;
    now?: () => Date;
  }): OfflineQueueEntry;
  list(): OfflineQueueEntry[];
  pendingCount(): number;
  failedCount(): number;
  remove(id: string): void;
  clearSent(): void;
  flush(transport: OfflineTransport, options?: { retryFailed?: boolean }): Promise<FlushReport>;
}

export function createOfflineQueue(storage: QueueStorage, key = QUEUE_STORAGE_KEY): OfflineQueue {
  const read = (): OfflineQueueEntry[] => {
    try {
      const raw = storage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(validEntry);
    } catch {
      // Storage rusak = antrean kosong (pemulihan jujur, jangan crash).
      return [];
    }
  };
  const write = (entries: OfflineQueueEntry[]): void => {
    storage.setItem(key, JSON.stringify(entries));
  };

  return {
    enqueue({ id, kind, payload, label, now }) {
      const entries = read();
      const existing = entries.find((entry) => entry.id === id);
      if (existing) return existing; // idempoten per id — tidak pernah ganda
      const entry: OfflineQueueEntry = {
        id,
        kind,
        payload,
        label,
        createdAt: (now ? now() : new Date()).toISOString(),
        attempts: 0,
        status: "tertunda",
      };
      entries.push(entry);
      write(entries);
      return entry;
    },
    list() {
      return read();
    },
    pendingCount() {
      return read().filter((entry) => entry.status === "tertunda").length;
    },
    failedCount() {
      return read().filter((entry) => entry.status === "gagal").length;
    },
    remove(id) {
      write(read().filter((entry) => entry.id !== id));
    },
    clearSent() {
      write(read().filter((entry) => entry.status !== "terkirim"));
    },
    async flush(transport, options = {}) {
      const report: FlushReport = { sent: 0, duplicates: 0, failed: 0, skipped: 0 };
      const entries = read();
      for (const entry of entries) {
        if (entry.status === "terkirim") {
          report.skipped++;
          continue;
        }
        if (entry.status === "gagal" && !options.retryFailed) {
          report.skipped++;
          continue;
        }
        if (!AUTO_SEND_KINDS[entry.kind]) {
          // Kontribusi draft: tetap lokal, menunggu konfirmasi pengguna.
          entry.note = "Menunggu konfirmasi Anda — aksi finansial tidak dijalankan otomatis.";
          report.skipped++;
          continue;
        }
        entry.attempts += 1;
        try {
          const result = await transport(entry);
          if (result.status === "ok") {
            entry.status = "terkirim";
            entry.note = result.note ?? "Terkirim";
            delete entry.lastError;
            report.sent++;
          } else if (result.status === "duplicate") {
            entry.status = "terkirim";
            entry.note = result.note ?? "Sudah tercatat di server";
            delete entry.lastError;
            report.duplicates++;
          } else {
            entry.status = "gagal";
            entry.lastError = result.error;
            report.failed++;
          }
        } catch (reason) {
          entry.status = "gagal";
          entry.lastError = reason instanceof Error ? reason.message : "Kesalahan tidak diketahui";
          report.failed++;
        }
      }
      write(entries);
      return report;
    },
  };
}
