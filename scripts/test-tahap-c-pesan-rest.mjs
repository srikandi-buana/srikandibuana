#!/usr/bin/env node
/**
 * test-tahap-c-pesan-rest — Tahap C klaster pesan rest ADR-008 (kode menulis &
 * membaca v9 langsung) untuk 8 tabel: permintaan → v9.messages_requests,
 * preferensi → v9.messages_preferences, blokir → v9.messages_blocks, kehadiran
 * → v9.messages_presence, langganan_push → v9.messages_push_subscriptions,
 * email_ringkasan → v9.messages_email_digests, reaksi → v9.messages_reactions,
 * pin → v9.messages_pins. Invarian:
 *  1. Penjaga sumber: nol referensi 8 tabel rest di src/ (komentar boleh).
 *  2. Baca ekuivalen: view rollback ↔ tabel v9 identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9 → cermin *_arsip → view membaca.
 *  4. Dua arah: update via view lama ↔ kolom v9 baru (mis. tanda_baca ↔
 *     read_receipts, aktif_pada ↔ active_at, status/diselesaikan_pada).
 *  5. Jalur rollback tetap hidup: tulis lewat view lama masuk v9+arsip.
 *  6. Cascade: hapus percakapan menghapus turunan rest; arsip ikut bersih
 *     (kehadiran.thread_id di-SET NULL sesuai FK).
 *  7. Paritas arsip ↔ v9 (8 tabel) + ledger migrasi.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const db = new PGlite();

// 1. Penjaga sumber.
{
  const files = [];
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = `${dir}/${ent.name}`;
      if (ent.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(ent.name)) files.push(full);
    }
  };
  walk(new URL("../src", import.meta.url).pathname);
  const sisa = [];
  const pola = /pesan\.(permintaan|preferensi|blokir|kehadiran|langganan_push|email_ringkasan|reaksi|pin)\b/;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (pola.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi 8 tabel pesan rest (Tahap C pesan rest)");
  console.log("ok · penjaga sumber: nol pesan.{permintaan,preferensi,blokir,kehadiran,langganan_push,email_ringkasan,reaksi,pin} di src/");
}

// Skema + migrasi (rantaian sama dengan Tahap C-6).
await db.exec(`
  CREATE SCHEMA IF NOT EXISTS v9;
  CREATE SCHEMA IF NOT EXISTS komunitas;
  CREATE ROLE v9_app;
  CREATE TABLE v9.people (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text);
  CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid, email text, password_hash text);
  CREATE TABLE v9.community_interests (email text);
  CREATE TABLE v9.audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, action text, entity_type text, entity_id text, after_state jsonb);
  CREATE TABLE v9.file_assets (id uuid PRIMARY KEY, file_name text);
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
for (const f of ["0067_community_forum.sql", "0068_community_announcements_agenda.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql", "0075_community_kabar_attachments.sql", "0077_user_follow.sql", "0078_user_profile_social.sql", "0079_pesan_chat_messaging.sql", "0080_pesan_interaksi_push.sql", "0084_riwayat_sosial.sql", "0108_pesan_grup_bidang.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const u1 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u1@tahapc.test') RETURNING id")).rows[0].id;
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql", "0129_v9_messages_rest_compat.sql", "0130_fix_preferensi_view_write.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}

const u2 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u2@tahapc.test') RETURNING id")).rows[0].id;
const t = (await db.query(`INSERT INTO pesan.percakapan (dibuat_oleh, jenis, kunci_unik) VALUES ($1::uuid, 'pribadi', 'pribadi:u1:u2') RETURNING id`, [u1])).rows[0].id;
const m = (await db.query(`INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi) VALUES ($1::uuid, $2::uuid, 'teks', 'Halo rest') RETURNING id`, [t, u1])).rows[0].id;

// 2. Semai via VIEW LAMA → baca ekuivalen view ↔ v9 (kolom kunci lama).
{
  await db.query(`INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id, status) VALUES ($1::uuid, $2::uuid, $3::uuid, 'menunggu')`, [t, u1, u2]);
  await db.query(`INSERT INTO pesan.preferensi (user_id, izin_permintaan_pesan, tanda_baca, notifikasi_push) VALUES ($1::uuid, 'diikuti', true, false)`, [u1]);
  await db.query(`INSERT INTO pesan.blokir (pemblokir_id, diblokir_id) VALUES ($1::uuid, $2::uuid)`, [u1, u2]);
  await db.query(`INSERT INTO pesan.kehadiran (user_id, percakapan_id) VALUES ($1::uuid, $2::uuid)`, [u1, t]);
  await db.query(`INSERT INTO pesan.langganan_push (user_id, endpoint, p256dh, auth) VALUES ($1::uuid, 'https://push.test/ep1', 'dh1', 'au1')`, [u1]);
  await db.query(`INSERT INTO pesan.email_ringkasan (user_id, dedupe_key) VALUES ($1::uuid, 'ringkasan:u1:2026-12-01')`, [u1]);
  await db.query(`INSERT INTO pesan.reaksi (pesan_id, user_id, emoji) VALUES ($1::uuid, $2::uuid, '👍')`, [m, u1]);
  await db.query(`INSERT INTO pesan.pin (pesan_id, percakapan_id, oleh_id) VALUES ($1::uuid, $2::uuid, $3::uuid)`, [m, t, u1]);

  const samakan = async (viewSql, v9Sql, label) => {
    const v = (await db.query(viewSql)).rows;
    const t9 = (await db.query(v9Sql)).rows;
    assert.deepEqual(v, t9, label);
  };
  await samakan(
    `SELECT status, percakapan_id::text AS percakapan_id, pengirim_id::text AS pengirim_id, penerima_id::text AS penerima_id, diselesaikan_pada IS NULL AS belum FROM pesan.permintaan WHERE percakapan_id = '${t}'`,
    `SELECT status, thread_id::text AS percakapan_id, sender_id::text AS pengirim_id, recipient_id::text AS penerima_id, resolved_at IS NULL AS belum FROM v9.messages_requests WHERE thread_id = '${t}'`,
    "permintaan: view lama ↔ v9");
  await samakan(
    `SELECT izin_permintaan_pesan, tanda_baca, notifikasi_push FROM pesan.preferensi WHERE user_id = '${u1}'`,
    `SELECT request_permission AS izin_permintaan_pesan, read_receipts AS tanda_baca, push_notifications AS notifikasi_push FROM v9.messages_preferences WHERE user_id = '${u1}'`,
    "preferensi: view lama ↔ v9");
  await samakan(
    `SELECT pemblokir_id::text AS pemblokir_id, diblokir_id::text AS diblokir_id FROM pesan.blokir WHERE pemblokir_id = '${u1}'`,
    `SELECT blocker_id::text AS pemblokir_id, blocked_id::text AS diblokir_id FROM v9.messages_blocks WHERE blocker_id = '${u1}'`,
    "blokir: view lama ↔ v9");
  await samakan(
    `SELECT user_id::text AS user_id, percakapan_id::text AS percakapan_id, aktif_pada IS NOT NULL AS punya FROM pesan.kehadiran WHERE user_id = '${u1}'`,
    `SELECT user_id::text AS user_id, thread_id::text AS percakapan_id, active_at IS NOT NULL AS punya FROM v9.messages_presence WHERE user_id = '${u1}'`,
    "kehadiran: view lama ↔ v9");
  await samakan(
    `SELECT user_id::text AS user_id, endpoint, p256dh, auth FROM pesan.langganan_push WHERE endpoint = 'https://push.test/ep1'`,
    `SELECT user_id::text AS user_id, endpoint, p256dh, auth FROM v9.messages_push_subscriptions WHERE endpoint = 'https://push.test/ep1'`,
    "langganan_push: view lama ↔ v9");
  await samakan(
    `SELECT user_id::text AS user_id, dedupe_key, state FROM pesan.email_ringkasan WHERE dedupe_key = 'ringkasan:u1:2026-12-01'`,
    `SELECT user_id::text AS user_id, dedupe_key, state FROM v9.messages_email_digests WHERE dedupe_key = 'ringkasan:u1:2026-12-01'`,
    "email_ringkasan: view lama ↔ v9");
  await samakan(
    `SELECT pesan_id::text AS pesan_id, user_id::text AS user_id, emoji FROM pesan.reaksi WHERE pesan_id = '${m}'`,
    `SELECT message_id::text AS pesan_id, user_id::text AS user_id, emoji FROM v9.messages_reactions WHERE message_id = '${m}'`,
    "reaksi: view lama ↔ v9");
  await samakan(
    `SELECT pesan_id::text AS pesan_id, percakapan_id::text AS percakapan_id, oleh_id::text AS oleh_id FROM pesan.pin WHERE pesan_id = '${m}'`,
    `SELECT message_id::text AS pesan_id, thread_id::text AS percakapan_id, pinned_by::text AS oleh_id FROM v9.messages_pins WHERE message_id = '${m}'`,
    "pin: view lama ↔ v9");
  console.log("ok · ekuivalen 8 tabel: view lama ↔ v9 identik (kolom kunci lama)");
}

// 3. Tulis LANGSUNG ke v9 → view lama membaca + cermin arsip terisi.
let t2, m2;
{
  t2 = (await db.query(`INSERT INTO v9.messages_threads (created_by, kind, unique_key) VALUES ($1::uuid, 'pribadi', 'pribadi:u1:u2b') RETURNING id`, [u1])).rows[0].id;
  m2 = (await db.query(`INSERT INTO v9.messages (thread_id, sender_id, kind, content) VALUES ($1::uuid, $2::uuid, 'teks', 'tulis v9 rest') RETURNING id`, [t2, u1])).rows[0].id;
  await db.query(`INSERT INTO v9.messages_requests (thread_id, sender_id, recipient_id, status, resolved_at) VALUES ($1::uuid, $2::uuid, $3::uuid, 'diterima', now())`, [t2, u1, u2]);
  await db.query(`INSERT INTO v9.messages_preferences (user_id, request_permission, read_receipts, push_notifications) VALUES ($1::uuid, 'tidak_ada', false, true)`, [u2]);
  await db.query(`INSERT INTO v9.messages_blocks (blocker_id, blocked_id) VALUES ($1::uuid, $2::uuid)`, [u2, u1]);
  await db.query(`INSERT INTO v9.messages_presence (user_id, thread_id) VALUES ($1::uuid, $2::uuid)`, [u2, t2]);
  await db.query(`INSERT INTO v9.messages_push_subscriptions (user_id, endpoint, p256dh, auth, failed_at) VALUES ($1::uuid, 'https://push.test/ep2', 'dh2', 'au2', now())`, [u2]);
  await db.query(`INSERT INTO v9.messages_email_digests (user_id, dedupe_key, state) VALUES ($1::uuid, 'ringkasan:u2:2026-12-01', 'pending')`, [u2]);
  await db.query(`INSERT INTO v9.messages_reactions (message_id, user_id, emoji) VALUES ($1::uuid, $2::uuid, '❤️')`, [m2, u2]);
  await db.query(`INSERT INTO v9.messages_pins (message_id, thread_id, pinned_by) VALUES ($1::uuid, $2::uuid, $3::uuid)`, [m2, t2, u2]);

  const cekView = async (sql, harapan, label) => {
    const [row] = (await db.query(sql)).rows;
    assert.deepEqual(row, harapan, label);
  };
  await cekView(`SELECT status, diselesaikan_pada IS NOT NULL AS selesai FROM pesan.permintaan WHERE percakapan_id = '${t2}'`,
    { status: "diterima", selesai: true }, "view membaca tulis v9 (requests)");
  await cekView(`SELECT izin_permintaan_pesan, tanda_baca FROM pesan.preferensi WHERE user_id = '${u2}'`,
    { izin_permintaan_pesan: "tidak_ada", tanda_baca: false }, "view membaca tulis v9 (preferences)");
  await cekView(`SELECT count(*)::int AS n FROM pesan.blokir WHERE pemblokir_id = '${u2}'`, { n: 1 }, "view membaca tulis v9 (blocks)");
  await cekView(`SELECT percakapan_id::text AS percakapan_id FROM pesan.kehadiran WHERE user_id = '${u2}'`,
    { percakapan_id: t2 }, "view membaca tulis v9 (presence)");
  await cekView(`SELECT gagal_terakhir IS NOT NULL AS punya FROM pesan.langganan_push WHERE endpoint = 'https://push.test/ep2'`,
    { punya: true }, "view membaca tulis v9 (push)");
  await cekView(`SELECT state FROM pesan.email_ringkasan WHERE dedupe_key = 'ringkasan:u2:2026-12-01'`,
    { state: "pending" }, "view membaca tulis v9 (digests)");
  await cekView(`SELECT emoji FROM pesan.reaksi WHERE pesan_id = '${m2}'`, { emoji: "❤️" }, "view membaca tulis v9 (reactions)");
  await cekView(`SELECT oleh_id::text AS oleh FROM pesan.pin WHERE pesan_id = '${m2}'`, { oleh: u2 }, "view membaca tulis v9 (pins)");

  const cekArsip = async (sql, label) => {
    const n = (await db.query(sql)).rows[0].n;
    assert.equal(n, 1, `cermin arsip terisi (${label})`);
  };
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.permintaan_arsip WHERE percakapan_id = '${t2}'`, "permintaan");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.preferensi_arsip WHERE user_id = '${u2}'`, "preferensi");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.blokir_arsip WHERE pemblokir_id = '${u2}'`, "blokir");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.kehadiran_arsip WHERE user_id = '${u2}'`, "kehadiran");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.langganan_push_arsip WHERE endpoint = 'https://push.test/ep2'`, "langganan_push");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.email_ringkasan_arsip WHERE dedupe_key = 'ringkasan:u2:2026-12-01'`, "email_ringkasan");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.reaksi_arsip WHERE pesan_id = '${m2}'`, "reaksi");
  await cekArsip(`SELECT count(*)::int AS n FROM pesan.pin_arsip WHERE pesan_id = '${m2}'`, "pin");
  console.log("ok · tulis v9 langsung → arsip → view lama membaca");
}

// 4. Dua arah: update view lama ↔ v9.
{
  await db.query(`UPDATE pesan.preferensi SET tanda_baca = false, diperbarui_pada = now() WHERE user_id = $1::uuid`, [u1]);
  const [pref] = (await db.query(`SELECT read_receipts, updated_at IS NOT NULL AS punya FROM v9.messages_preferences WHERE user_id = $1::uuid`, [u1])).rows;
  assert.deepEqual(pref, { read_receipts: false, punya: true }, "update view lama (tanda_baca) → v9.read_receipts");
  await db.query(`UPDATE v9.messages_preferences SET show_online_status = false WHERE user_id = $1::uuid`, [u1]);
  const [pref2] = (await db.query(`SELECT tampilkan_status_online FROM pesan.preferensi WHERE user_id = $1::uuid`, [u1])).rows;
  assert.equal(pref2.tampilkan_status_online, false, "update v9 (show_online_status) → view lama.tampilkan_status_online");

  await db.query(`UPDATE pesan.permintaan SET status = 'diterima', diselesaikan_pada = now() WHERE percakapan_id = $1::uuid`, [t]);
  const [req] = (await db.query(`SELECT status, resolved_at IS NOT NULL AS selesai FROM v9.messages_requests WHERE thread_id = $1::uuid`, [t])).rows;
  assert.deepEqual(req, { status: "diterima", selesai: true }, "update view lama (status+diselesaikan_pada) → v9");

  await db.query(`UPDATE pesan.kehadiran SET aktif_pada = now() WHERE user_id = $1::uuid`, [u1]);
  const [pres] = (await db.query(`SELECT active_at IS NOT NULL AS punya FROM v9.messages_presence WHERE user_id = $1::uuid`, [u1])).rows;
  assert.equal(pres.punya, true, "update view lama (aktif_pada) → v9.active_at");
  console.log("ok · dua arah view lama ↔ v9");
}

// 5. Jalur rollback: tulis lewat view lama tetap masuk v9 + arsip.
{
  await db.query(`INSERT INTO pesan.reaksi (pesan_id, user_id, emoji) VALUES ($1::uuid, $2::uuid, '😂')`, [m, u2]);
  const [v9row] = (await db.query(`SELECT emoji FROM v9.messages_reactions WHERE message_id = $1::uuid AND user_id = $2::uuid`, [m, u2])).rows;
  assert.equal(v9row.emoji, "😂", "tulis view lama masuk v9 (reaksi)");
  const [ar] = (await db.query(`SELECT emoji FROM pesan.reaksi_arsip WHERE pesan_id = $1::uuid AND user_id = $2::uuid`, [m, u2])).rows;
  assert.equal(ar.emoji, "😂", "tulis view lama mengisi arsip (reaksi)");

  await db.query(`INSERT INTO pesan.email_ringkasan (user_id, dedupe_key, state) VALUES ($1::uuid, 'ringkasan:u2:2026-12-02', 'pending')`, [u2]);
  const [dg] = (await db.query(`SELECT state FROM v9.messages_email_digests WHERE dedupe_key = 'ringkasan:u2:2026-12-02'`)).rows;
  assert.equal(dg.state, "pending", "tulis view lama masuk v9 (email_ringkasan)");

  // pin m2 sudah ada dari uji 3 (pemicu do-nothing) — uji DELETE view lalu insert segar.
  await db.query(`DELETE FROM pesan.pin WHERE pesan_id = $1::uuid`, [m2]);
  const [pnHapus] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_pins WHERE message_id = $1::uuid`, [m2])).rows;
  assert.equal(pnHapus.n, 0, "hapus view lama membersihkan v9 (pin)");
  await db.query(`INSERT INTO pesan.pin (pesan_id, percakapan_id, oleh_id) VALUES ($1::uuid, $2::uuid, $3::uuid)`, [m2, t2, u1]);
  const [pn] = (await db.query(`SELECT pinned_by::text AS oleh FROM v9.messages_pins WHERE message_id = $1::uuid AND thread_id = $2::uuid`, [m2, t2])).rows;
  assert.equal(pn.oleh, u1, "tulis view lama masuk v9 (pin)");
  console.log("ok · jalur rollback tulis-view tetap hidup");
}

// 6. Cascade: hapus percakapan → turunan rest + arsip bersih (kehadiran SET NULL).
{
  const t3 = (await db.query(`INSERT INTO pesan.percakapan (dibuat_oleh, jenis, kunci_unik) VALUES ($1::uuid, 'pribadi', 'pribadi:u1:u2c') RETURNING id`, [u1])).rows[0].id;
  const m3 = (await db.query(`INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi) VALUES ($1::uuid, $2::uuid, 'teks', 'akan dihapus rest') RETURNING id`, [t3, u1])).rows[0].id;
  await db.query(`INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id, status) VALUES ($1::uuid, $2::uuid, $3::uuid, 'menunggu')`, [t3, u1, u2]);
  await db.query(`INSERT INTO pesan.reaksi (pesan_id, user_id, emoji) VALUES ($1::uuid, $2::uuid, '😢')`, [m3, u1]);
  await db.query(`INSERT INTO pesan.pin (pesan_id, percakapan_id, oleh_id) VALUES ($1::uuid, $2::uuid, $3::uuid)`, [m3, t3, u1]);
  // kehadiran = satu baris per user (PK) — pakai user segar agar baris menunjuk t3.
  const u3 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u3@tahapc.test') RETURNING id")).rows[0].id;
  await db.query(`INSERT INTO pesan.kehadiran (user_id, percakapan_id) VALUES ($1::uuid, $2::uuid)`, [u3, t3]);
  await db.query(`DELETE FROM pesan.percakapan WHERE id = $1::uuid`, [t3]);
  for (const [sql, label] of [
    [`SELECT count(*)::int AS n FROM pesan.permintaan_arsip WHERE percakapan_id = '${t3}'`, "permintaan (arsip)"],
    [`SELECT count(*)::int AS n FROM v9.messages_requests WHERE thread_id = '${t3}'`, "permintaan (v9)"],
    [`SELECT count(*)::int AS n FROM pesan.reaksi_arsip WHERE pesan_id = '${m3}'`, "reaksi (arsip)"],
    [`SELECT count(*)::int AS n FROM v9.messages_reactions WHERE message_id = '${m3}'`, "reaksi (v9)"],
    [`SELECT count(*)::int AS n FROM pesan.pin_arsip WHERE pesan_id = '${m3}'`, "pin (arsip)"],
    [`SELECT count(*)::int AS n FROM v9.messages_pins WHERE message_id = '${m3}'`, "pin (v9)"],
  ]) {
    const n = (await db.query(sql)).rows[0].n;
    assert.equal(n, 0, `cascade menghapus ${label}`);
  }
  const [pres] = (await db.query(`SELECT thread_id FROM v9.messages_presence WHERE user_id = $1::uuid AND thread_id IS NULL`, [u3])).rows ?? [];
  assert.ok(pres, "cascade SET NULL kehadiran.thread_id");
  console.log("ok · cascade percakapan → turunan rest + arsip bersih");
}

// 7. Paritas arsip ↔ v9 (8 tabel) + ledger.
{
  for (const [arsip, v9] of [
    ["pesan.permintaan_arsip", "v9.messages_requests"],
    ["pesan.preferensi_arsip", "v9.messages_preferences"],
    ["pesan.blokir_arsip", "v9.messages_blocks"],
    ["pesan.kehadiran_arsip", "v9.messages_presence"],
    ["pesan.langganan_push_arsip", "v9.messages_push_subscriptions"],
    ["pesan.email_ringkasan_arsip", "v9.messages_email_digests"],
    ["pesan.reaksi_arsip", "v9.messages_reactions"],
    ["pesan.pin_arsip", "v9.messages_pins"],
  ]) {
    const a = (await db.query(`SELECT count(*)::int AS n FROM ${arsip}`)).rows[0].n;
    const v = (await db.query(`SELECT count(*)::int AS n FROM ${v9}`)).rows[0].n;
    assert.equal(a, v, `paritas ${arsip} ↔ ${v9}`);
  }
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations`)).rows[0].n;
  assert.ok(ledger >= 8, "ledger v9.schema_migrations terisi");
  console.log("ok · paritas 8 tabel arsip ↔ v9 + ledger");
}

console.log("PASS · test-tahap-c-pesan-rest");
