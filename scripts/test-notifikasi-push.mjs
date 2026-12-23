/**
 * test-notifikasi-push.mjs — Notifikasi push web + mobile yang konsisten
 * (langkah 41). Menguji skema 0111 + dispatcher terpadu kirimNotifikasi
 * (satu pintu: preferensi global untuk KEDUA kanal, muatan seragam, log
 * status jujur per kanal, isolasi kegagalan) + pengirim nyata pesan-push
 * (VAPID, pembersihan langganan mati) dan mobile-push (Expo, revoke token).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata ── */
const db = new PGlite();
globalThis.__notifDb = db;
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__notifDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0006_secretariat_meetings_minutes_attendance.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0079_pesan_chat_messaging.sql",
  "0080_pesan_interaksi_push.sql",
  "0082_mobile_push_tokens.sql",
  "0108_pesan_grup_bidang.sql",
  "0111_notification_delivery_log.sql",
  "0128_v9_messages_trunk_compat.sql",
  "0129_v9_messages_rest_compat.sql",
  "0130_fix_preferensi_view_write.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}
assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0111%'")).rows.length, 1, "ledger 0111 tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name='notification_deliveries'")).rows[0].n, 1, "tabel log terpasang");
console.log("PASS 1/5 skema 0111 termuat (log pengiriman + ledger)");

/* ── 2. Dispatcher terpadu (stub kedua pengirim) ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const userA = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('penerima-a@example.test','x','active') RETURNING id")).rows[0].id;

const panggilan = { web: [], mobile: [], webResult: 2, mobileResult: 1, webThrows: false, mobileThrows: false };
const webStubUrl = moduleUrl(`export async function kirimPushKePengguna(userId, judul, isi, url){const p=globalThis.__notifCalls;if(p.webThrows)throw Error('web boom');p.web.push({userId, judul, isi, url});return p.webResult;}`);
const mobileStubUrl = moduleUrl(`export async function kirimPushMobileKePengguna(userId, payload){const p=globalThis.__notifCalls;if(p.mobileThrows)throw Error('mobile boom');p.mobile.push({userId, payload});return p.mobileResult;}`);
globalThis.__notifCalls = panggilan;

const notif = await import(moduleUrl(read("../src/lib/notifikasi.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/pesan-push"), JSON.stringify(webStubUrl))
  .replace(quote("@/lib/mobile-push"), JSON.stringify(mobileStubUrl))));

const kirim = (over = {}) => notif.kirimNotifikasi({
  userId: userA,
  organizationId: org,
  kind: "pesan.chat",
  judul: "Pesan baru · Srikandi Buana",
  isi: "Halo, ini pratinjau.",
  url: "/app/pesan/abc",
  routeMobile: "/messages/abc",
  ...over,
});

// (a) default aktif — kedua kanal terkirim + log sent/sent
let hasil = await kirim();
assert.equal(hasil.web, "sent");
assert.equal(hasil.mobile, "sent");
assert.equal(panggilan.web[0].isi, "Halo, ini pratinjau.", "muatan web seragam");
assert.equal(panggilan.web[0].url, "/app/pesan/abc");
assert.equal(panggilan.mobile[0].payload.route, "/messages/abc", "rute mobile dipetakan");
assert.equal(panggilan.mobile[0].payload.title, "Pesan baru · Srikandi Buana");
let log = (await db.query("SELECT channel, status FROM v9.notification_deliveries ORDER BY channel")).rows;
assert.deepEqual(log.map((r) => `${r.channel}:${r.status}`), ["mobile:sent", "web:sent"], "log sent per kanal");

// (b) preferensi global mati — KEDUA kanal skipped, tidak ada kiriman
await db.query("INSERT INTO pesan.preferensi (user_id, notifikasi_push) VALUES ($1, false)", [userA]);
panggilan.web.length = 0; panggilan.mobile.length = 0;
hasil = await kirim();
assert.equal(hasil.web, "skipped");
assert.equal(hasil.mobile, "skipped");
assert.equal(panggilan.web.length + panggilan.mobile.length, 0, "tidak ada kiriman saat preferensi mati");
log = (await db.query("SELECT status FROM v9.notification_deliveries WHERE status='skipped' ORDER BY channel")).rows;
assert.equal(log.length, 2, "skipped tetap tercatat per kanal (jujur, bukan hilang diam)");
await db.query("UPDATE pesan.preferensi SET notifikasi_push = true WHERE user_id = $1", [userA]);

// (c) isolasi kegagalan — web gagal, mobile tetap terkirim
panggilan.webThrows = true;
hasil = await kirim({ kind: "tugas.pembaruan" });
assert.equal(hasil.web, "failed");
assert.equal(hasil.mobile, "sent");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.notification_deliveries WHERE kind='tugas.pembaruan' AND status='failed'")).rows[0].n, 1);
panggilan.webThrows = false;

// (d) tidak ada perangkat — unavailable jujur
panggilan.webResult = 0; panggilan.mobileResult = 0;
hasil = await kirim({ kind: "uji.kosong" });
assert.equal(hasil.web, "unavailable");
assert.equal(hasil.mobile, "unavailable");
console.log("PASS 2/5 dispatcher: gate global dua kanal, muatan seragam, log jujur, isolasi gagal");

/* ── 3. Pengirim web nyata (web-push di-stub) ── */
process.env.VAPID_PUBLIC_KEY = "pub";
process.env.VAPID_PRIVATE_KEY = "priv";
const kirimanWeb = [];
const webpushStubUrl = moduleUrl(`export function setVapidDetails(){}\nexport async function sendNotification(sub){const s=globalThis.__webSent;s.push(sub.endpoint);if(sub.endpoint.endsWith('mati')){const e=Error('gone');e.statusCode=410;throw e;}if(sub.endpoint.endsWith('rusak')){const e=Error('boom');e.statusCode=500;throw e;}return {statusCode:201};}`);
globalThis.__webSent = kirimanWeb;
const pesanPush = await import(moduleUrl(read("../src/lib/pesan-push.ts")
  .replace(quote("web-push"), JSON.stringify(webpushStubUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));

await db.query("INSERT INTO pesan.langganan_push (user_id, endpoint, p256dh, auth) VALUES ($1,'https://push.test/aktif','k','a'), ($1,'https://push.test/mati','k','a'), ($1,'https://push.test/rusak','k','a')", [userA]);
const terkirim = await pesanPush.kirimPushKePengguna(userA, "Judul", "Isi", "/app");
assert.equal(terkirim, 1, "hanya perangkat hidup yang dihitung terkirim");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pesan.langganan_push WHERE user_id=$1", [userA])).rows[0].n, 2, "langganan 410 dibersihkan");
assert.equal((await db.query("SELECT count(*)::int AS n FROM pesan.langganan_push WHERE endpoint='https://push.test/rusak' AND gagal_terakhir IS NOT NULL")).rows[0].n, 1, "kegagalan dicatat jujur");
delete process.env.VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
assert.equal(await pesanPush.kirimPushKePengguna(userA, "Judul", "Isi", "/app"), 0, "tanpa VAPID tidak ada klaim terkirim");
console.log("PASS 3/5 pengirim web: VAPID, 410 dibersihkan, gagal dicatat, tanpa VAPID = 0");

/* ── 4. Pengirim mobile nyata (fetch Expo di-stub) ── */
await db.query("INSERT INTO v9.mobile_push_tokens (user_id, organization_id, token, provider, platform) VALUES ($1,$2,'ExponentPushToken[abc123]','expo','android'), ($1,$2,'bukan-token-expo','expo','ios'), ($1,$2,'ExponentPushToken[mati999]','expo','android')", [userA, org]);
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({ data: [{ status: "ok", id: "1" }, { status: "error", details: { error: "DeviceNotRegistered" } }] }),
});
const mobilePush = await import(moduleUrl(read("../src/lib/mobile-push.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));
const terkirimMobile = await mobilePush.kirimPushMobileKePengguna(userA, { title: "T", body: "B", route: "/tasks?taskId=1", channelId: "default" });
assert.equal(terkirimMobile, 1, "token Expo hidup dihitung terkirim");
assert.equal((await db.query("SELECT revoked_at IS NOT NULL AS revoked FROM v9.mobile_push_tokens WHERE token='ExponentPushToken[mati999]'")).rows[0].revoked, true, "DeviceNotRegistered → token dicabut");
assert.equal((await db.query("SELECT revoked_at IS NOT NULL AS revoked FROM v9.mobile_push_tokens WHERE token='bukan-token-expo'")).rows[0].revoked, false, "token non-Expo tidak disentuh");
globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => null });
assert.equal(await mobilePush.kirimPushMobileKePengguna(userA, { title: "T", body: "B" }), 0, "respons ditolak → 0 tanpa klaim");
console.log("PASS 4/5 pengirim mobile: filter token, revoke DeviceNotRegistered, gagal jujur");

/* ── 5. Kawat pemanggil ── */
const sumberNotif = read("../src/lib/notifikasi.ts");
assert.match(sumberNotif, /notification_deliveries/, "dispatcher mencatat log per kanal");
assert.match(sumberNotif, /notifikasi_push/, "dispatcher menaati preferensi global");

const sumberPesan = read("../src/lib/pesan-kirim.ts");
assert.match(sumberPesan, /kirimNotifikasi\(\{[\s\S]*?kind: "pesan.chat"/, "chat memakai dispatcher terpadu");
assert.match(sumberPesan, /routeMobile: `\/messages\//, "rute mobile chat dipetakan");
assert.doesNotMatch(sumberPesan, /kirimPushMobileKePengguna/, "chat tidak lagi memanggil pengirim langsung");

const sumberTugas = read("../src/app/api/mobile/tasks/[id]/route.ts");
assert.match(sumberTugas, /kirimNotifikasi\(\{[\s\S]*?kind: "tugas.pembaruan"/, "pembaruan tugas memakai dispatcher (web+mobile)");
assert.doesNotMatch(sumberTugas, /kirimPushMobileKePengguna/, "tugas tidak lagi memanggil pengirim langsung");
console.log("PASS 5/5 kawat: chat + tugas melewati satu pintu notifikasi");
