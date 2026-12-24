#!/usr/bin/env node
/**
 * test-offline-queue.mjs — D5/D3 fondasi antrean offline (UX §7.10–11).
 *
 * Menguji pustaka antrean MURNI (`src/lib/offline-queue.ts`, storage injectable):
 *  (a) idempoten per id klien, FIFO, persist round-trip, storage rusak = kosong;
 *  (b) status per entri jujur: tertunda → terkirim / gagal (+lastError +attempts);
 *  (c) duplikat dari server (kontrak 409 check-in) = terkirim (sudah tercatat);
 *  (d) DRAFT FINANSIAL tidak pernah dikirim otomatis (kontribusi = konfirmasi);
 *  (e) kontrak sumber: banner memakai navigator.onLine + antrean nyata
 *      (tanpa angka hiasan), komponen standar sb-offline-banner/sb-sync-status,
 *      terpasang di app-shell.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const read = (p) => readFileSync(resolve(p), "utf8");
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
  ).toString("base64");

let passed = 0;
const ok = (label) => {
  passed++;
  console.log("✓", label);
};

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, value),
    dump: () => Object.fromEntries(map),
  };
}

const queueModule = await import(moduleUrl(read("src/lib/offline-queue.ts")));
const { createOfflineQueue, AUTO_SEND_KINDS, QUEUE_STORAGE_KEY } = queueModule;

const checkin = (id, label = "Absen kegiatan") => ({
  id,
  kind: "check_in",
  payload: { kind: "kegiatan", refId: "10000000-0000-4000-8000-000000000001", latitude: -6.99, longitude: 110.42, accuracyM: 12 },
  label,
});
const draft = (id) => ({ id, kind: "contribution_draft", payload: { amount: "50000" }, label: "Kontribusi iuran (draft)" });

/* ── (a) idempoten per id + FIFO + persist ── */
const storage = memoryStorage();
const queue = createOfflineQueue(storage);
const first = queue.enqueue(checkin("11111111-1111-4111-8111-111111111111"));
const again = queue.enqueue(checkin("11111111-1111-4111-8111-111111111111", "duplikat label"));
assert.equal(again.id, first.id, "id sama = entri sama (tidak ganda)");
assert.equal(queue.list().length, 1, "enqueue id yang sama tidak menggandakan");
queue.enqueue(checkin("22222222-2222-4222-8222-222222222222"));
assert.deepEqual(queue.list().map((e) => e.id), [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
], "urutan FIFO terjaga");
assert.equal(queue.pendingCount(), 2);
// Persist: instance baru dari storage yang sama melihat antrean yang sama.
const reborn = createOfflineQueue(storage);
assert.equal(reborn.list().length, 2, "antrean pulih dari storage");
ok("idempoten per id klien + FIFO + persist round-trip");

/* ── (b) status jujur: sukses / gagal + retry ── */
const transportLog = [];
const transport = async (entry) => {
  transportLog.push(entry.id);
  if (entry.id.startsWith("2222")) return { status: "error", error: "jaringan putus" };
  return { status: "ok", note: "Terkirim 201" };
};
const report1 = await queue.flush(transport);
assert.deepEqual(report1, { sent: 1, duplicates: 0, failed: 1, skipped: 0 });
let entries = queue.list();
assert.equal(entries[0].status, "terkirim");
assert.equal(entries[0].note, "Terkirim 201");
assert.equal(entries[1].status, "gagal");
assert.equal(entries[1].lastError, "jaringan putus", "kegagalan jujur tercatat (lastError)");
assert.equal(entries[1].attempts, 1, "percobaan terhitung");
assert.equal(queue.pendingCount(), 0);
assert.equal(queue.failedCount(), 1, "entri gagal tidak disembunyikan dari hitungan");
// Gagal tidak dicoba ulang tanpa retryFailed.
const reportNoRetry = await queue.flush(async () => ({ status: "ok" }));
assert.equal(reportNoRetry.skipped, 2, "terkirim + gagal dilewati tanpa retryFailed");
assert.equal(queue.list()[1].status, "gagal");
// Retry sadar → terkirim.
const reportRetry = await queue.flush(async () => ({ status: "ok" }), { retryFailed: true });
assert.equal(reportRetry.sent, 1);
entries = queue.list();
assert.equal(entries[1].status, "terkirim");
assert.equal(entries[1].attempts, 2);
assert.equal(entries[1].lastError, undefined, "sukses menghapus lastError lama");
ok("status per entri jujur: tertunda → terkirim/gagal (+lastError, +attempts, retry sadar)");

/* ── (c) duplikat server (kontrak 409 check-in) = terkirim ── */
const storage2 = memoryStorage();
const queue2 = createOfflineQueue(storage2);
queue2.enqueue(checkin("33333333-3333-4333-8333-333333333333"));
const dupReport = await queue2.flush(async () => ({ status: "duplicate", note: "Anda sudah absen untuk kegiatan ini hari ini." }));
assert.equal(dupReport.duplicates, 1);
assert.equal(queue2.list()[0].status, "terkirim");
assert.match(queue2.list()[0].note, /sudah absen/);
ok("replay check-in yang sudah tercatat (409) = terkirim-duplikat, tanpa tulis ganda");

/* ── (d) draft finansial TIDAK pernah dikirim otomatis ── */
const storage3 = memoryStorage();
const queue3 = createOfflineQueue(storage3);
queue3.enqueue(checkin("44444444-4444-4444-8444-444444444444"));
queue3.enqueue(draft("55555555-5555-4555-8555-555555555555"));
const sentKinds = [];
const report3 = await queue3.flush(async (entry) => {
  sentKinds.push(entry.kind);
  return { status: "ok" };
});
assert.deepEqual(sentKinds, ["check_in"], "hanya check_in yang dikirim ke transport");
assert.equal(AUTO_SEND_KINDS.contribution_draft, false, "kontrak: finansial tidak auto-send");
assert.equal(report3.skipped, 1, "draft dilewati flush");
const draftEntry = queue3.list().find((e) => e.kind === "contribution_draft");
assert.equal(draftEntry.status, "tertunda", "draft tetap menunggu konfirmasi");
assert.match(draftEntry.note, /konfirmasi Anda/, "alasan jujur tercatat pada draft");
ok("draft kontribusi finansial tidak pernah dikirim otomatis (pessimistic + konfirmasi)");

/* ── (lanjutan a) storage rusak = antrean kosong, tidak crash ── */
const broken = createOfflineQueue(memoryStorage({ [QUEUE_STORAGE_KEY]: "{rusak" }));
assert.deepEqual(broken.list(), [], "JSON rusak = antrean kosong");
assert.equal(broken.enqueue(checkin("66666666-6666-4666-8666-666666666666")).status, "tertunda", "masih bisa enqueue setelah storage rusak");
const notArray = createOfflineQueue(memoryStorage({ [QUEUE_STORAGE_KEY]: '{"bukan":"array"}' }));
assert.deepEqual(notArray.list(), [], "bentuk storage tak terduga = kosong");
ok("storage rusak/tak terduga = antrean kosong (pemulihan jujur, tanpa crash)");

/* ── (e) kontrak sumber: banner jujur, bukan hiasan ── */
const banner = read("src/components/offline-banner.tsx");
const hook = read("src/lib/use-online-status.ts");
const shell = read("src/components/app-shell.tsx");
assert.match(banner, /sb-offline-banner/, "komponen standar sb-offline-banner");
assert.match(banner, /sb-sync-status/, "komponen standar sb-sync-status");
assert.match(banner, /useOnlineStatus\(\)/, "status dari navigator.onLine nyata");
assert.match(banner, /useOfflineQueueCounts\(\)/, "angka dari antrean nyata");
assert.match(banner, /if \(online && pending === 0 && failed === 0\) return null/, "tampil hanya saat luring / ada antrean (tanpa hiasan)");
assert.doesNotMatch(banner, /\d+\s*(aksi|menunggu)/, "tidak ada angka hiasan hard-coded");
assert.match(hook, /navigator\.onLine/, "hook membaca status peramban sungguhan");
assert.match(shell, /<OfflineBanner \/>/, "banner terpasang di app-shell");
assert.match(shell, /import \{ OfflineBanner \} from "@\/components\/offline-banner"/);
ok("kontrak sumber: sb-offline-banner/sb-sync-status jujur + terpasang di app-shell");

console.log(`\ntest-offline-queue: PASS — ${passed} kelompok uji (idempoten/FIFO/persist · status jujur · duplikat-409 · draft finansial aman · pemulihan · kontrak banner)`);
