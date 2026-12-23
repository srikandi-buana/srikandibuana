#!/usr/bin/env node
/**
 * test-tahap-c-pesan-trunk — Tahap C klaster pesan trunk ADR-008 (kode menulis &
 * membaca v9 langsung) untuk 6 tabel: percakapan → v9.messages_threads,
 * peserta → v9.messages_participants, pesan → v9.messages, pembaca →
 * v9.messages_reads, lampiran → v9.messages_attachments, sembunyi →
 * v9.messages_hidden. Invarian:
 *  1. Penjaga sumber: nol referensi 6 tabel trunk di src/ (sisa sah: *_arsip,
 *     field-chain JS `pesan.lampiran.`, komentar).
 *  2. Baca ekuivalen: view rollback ↔ tabel v9 identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9 → cermin *_arsip → view lama membaca.
 *  4. Dua arah: update via view lama ↔ kolom v9 baru (mis. bisu_pada ↔ muted_at).
 *  5. Jalur rollback tetap hidup: tulis lewat view lama masuk v9+arsip.
 *  6. Cascade: hapus percakapan menghapus seluruh turunannya; arsip ikut bersih.
 *  7. Paritas arsip ↔ v9 (6 tabel) + ledger migrasi.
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
  const pola = /pesan\.(percakapan|peserta|pembaca|sembunyi)\b(?!_)|pesan\.pesan\b(?!_)|pesan\.lampiran\b(?![.\w])/;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (pola.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi 6 tabel pesan trunk (Tahap C pesan)");
  console.log("ok · penjaga sumber: nol pesan.{percakapan,peserta,pesan,pembaca,lampiran,sembunyi} di src/");
}

// Skema + migrasi (rantaian sama dengan Tahap C-5).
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
const aset = (await db.query("INSERT INTO v9.file_assets (id, file_name) VALUES (gen_random_uuid(), 'aset-uji') RETURNING id")).rows[0].id;

// 2+3. Semai via VIEW LAMA (arah tulis Tahap C) → baca ekuivalen view ↔ v9.
{
  const t = (await db.query(
    `INSERT INTO pesan.percakapan (dibuat_oleh, jenis, judul, bidang) VALUES ($1::uuid, 'grup', 'Grup Trunk', 'organisasi') RETURNING id`, [u1])).rows[0].id;
  await db.query(`INSERT INTO pesan.peserta (percakapan_id, user_id, peran, terakhir_baca_pada, arsip_pada, bisu_pada) VALUES ($1::uuid, $2::uuid, 'admin', now(), now(), now())`, [t, u1]);
  await db.query(`INSERT INTO pesan.peserta (percakapan_id, user_id, peran) VALUES ($1::uuid, $2::uuid, 'anggota')`, [t, u2]);
  const m = (await db.query(`INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi) VALUES ($1::uuid, $2::uuid, 'teks', 'Halo trunk') RETURNING id`, [t, u1])).rows[0].id;
  await db.query(`INSERT INTO pesan.pembaca (pesan_id, user_id, terkirim_pada, dibaca_pada) VALUES ($1::uuid, $2::uuid, now(), now())`, [m, u2]);
  await db.query(`INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran) VALUES ($1::uuid, $2::uuid, 'laporan.pdf', 'application/pdf', 123)`, [m, aset]);
  await db.query(`INSERT INTO pesan.sembunyi (pesan_id, user_id) VALUES ($1::uuid, $2::uuid)`, [m, u2]);

  const samakan = async (viewSql, v9Sql, label) => {
    const v = (await db.query(viewSql)).rows;
    const t9 = (await db.query(v9Sql)).rows;
    assert.deepEqual(v, t9, label);
  };
  await samakan(
    `SELECT jenis, judul, bidang, kunci_unik, dibuat_oleh::text AS dibuat_oleh FROM pesan.percakapan WHERE id = $1::uuid`.replace("$1", `'${t}'`),
    `SELECT kind AS jenis, title AS judul, sector AS bidang, unique_key AS kunci_unik, created_by::text AS dibuat_oleh FROM v9.messages_threads WHERE id = '${t}'`,
    "percakapan: view lama ↔ v9");
  await samakan(
    `SELECT peran, terakhir_baca_pada IS NOT NULL AS punya_baca, arsip_pada IS NOT NULL AS punya_arsip, bisu_pada IS NOT NULL AS punya_bisu, aktif_pada IS NOT NULL AS punya_aktif FROM pesan.peserta WHERE user_id = $1::uuid`.replace("$1", `'${u1}'`),
    `SELECT role AS peran, last_read_at IS NOT NULL AS punya_baca, archived_at IS NOT NULL AS punya_arsip, muted_at IS NOT NULL AS punya_bisu, active_at IS NOT NULL AS punya_aktif FROM v9.messages_participants WHERE user_id = '${u1}'`,
    "peserta: view lama ↔ v9");
  await samakan(
    `SELECT jenis, isi, dihapus_pada IS NULL AS utuh, ditarik_pada IS NULL AS belum_ditarik FROM pesan.pesan WHERE id = $1::uuid`.replace("$1", `'${m}'`),
    `SELECT kind AS jenis, content AS isi, deleted_at IS NULL AS utuh, withdrawn_at IS NULL AS belum_ditarik FROM v9.messages WHERE id = '${m}'`,
    "pesan: view lama ↔ v9");
  await samakan(
    `SELECT terkirim_pada IS NOT NULL AS terkirim, dibaca_pada IS NOT NULL AS dibaca FROM pesan.pembaca WHERE pesan_id = $1::uuid`.replace("$1", `'${m}'`),
    `SELECT delivered_at IS NOT NULL AS terkirim, read_at IS NOT NULL AS dibaca FROM v9.messages_reads WHERE message_id = '${m}'`,
    "pembaca: view lama ↔ v9");
  await samakan(
    `SELECT nama_berkas, mime_type, ukuran FROM pesan.lampiran WHERE pesan_id = $1::uuid`.replace("$1", `'${m}'`),
    `SELECT file_name AS nama_berkas, mime_type, size_bytes AS ukuran FROM v9.messages_attachments WHERE message_id = '${m}'`,
    "lampiran: view lama ↔ v9");
  await samakan(
    `SELECT count(*)::int AS jumlah FROM pesan.sembunyi WHERE pesan_id = $1::uuid`.replace("$1", `'${m}'`),
    `SELECT count(*)::int AS jumlah FROM v9.messages_hidden WHERE message_id = '${m}'`,
    "sembunyi: view lama ↔ v9");
  console.log("ok · ekuivalen 6 tabel: view lama ↔ v9 identik (kolom kunci lama)");
}

// 4. Tulis LANGSUNG ke v9 → view lama membaca + kolom kunci lama utuh.
{
  const t = (await db.query(`INSERT INTO v9.messages_threads (created_by, kind, title, sector) VALUES ($1::uuid, 'grup', 'Tulis V9', 'pelatihan') RETURNING id`, [u1])).rows[0].id;
  await db.query(`INSERT INTO v9.messages_participants (thread_id, user_id, role, muted_at) VALUES ($1::uuid, $2::uuid, 'anggota', now())`, [t, u1]);
  const m = (await db.query(`INSERT INTO v9.messages (thread_id, sender_id, kind, content) VALUES ($1::uuid, $2::uuid, 'teks', 'langsung v9') RETURNING id`, [t, u1])).rows[0].id;
  await db.query(`INSERT INTO v9.messages_reads (message_id, user_id, read_at) VALUES ($1::uuid, $2::uuid, now())`, [m, u1]);
  await db.query(`INSERT INTO v9.messages_attachments (message_id, asset_id, file_name, mime_type, size_bytes) VALUES ($1::uuid, $2::uuid, 'v9.txt', 'text/plain', 9)`, [m, aset]);
  await db.query(`INSERT INTO v9.messages_hidden (message_id, user_id) VALUES ($1::uuid, $2::uuid)`, [m, u1]);
  const [viaView] = (await db.query(`SELECT judul, jenis FROM pesan.percakapan WHERE id = $1::uuid`, [t])).rows;
  assert.deepEqual(viaView, { judul: "Tulis V9", jenis: "grup" }, "view lama membaca tulis v9 (threads)");
  const [viaView2] = (await db.query(`SELECT isi, jenis FROM pesan.pesan WHERE id = $1::uuid`, [m])).rows;
  assert.deepEqual(viaView2, { isi: "langsung v9", jenis: "teks" }, "view lama membaca tulis v9 (messages)");
  const [viaView3] = (await db.query(`SELECT nama_berkas, ukuran FROM pesan.lampiran WHERE pesan_id = $1::uuid`, [m])).rows;
  assert.deepEqual(viaView3, { nama_berkas: "v9.txt", ukuran: 9 }, "view lama membaca tulis v9 (attachments)");
  const [viaArsip] = (await db.query(`SELECT isi FROM pesan.pesan_arsip WHERE id = $1::uuid`, [m])).rows;
  assert.equal(viaArsip.isi, "langsung v9", "cermin pesan_arsip terisi");
  const [viaArsip2] = (await db.query(`SELECT nama_berkas FROM pesan.lampiran_arsip WHERE pesan_id = $1::uuid`, [m])).rows;
  assert.equal(viaArsip2.nama_berkas, "v9.txt", "cermin lampiran_arsip terisi");
  console.log("ok · tulis v9 langsung → arsip → view lama membaca");
}

// 5. Dua arah: update view lama ↔ v9.
{
  const id = (await db.query(`SELECT id FROM v9.messages_threads WHERE title = 'Tulis V9'`)).rows[0].id;
  await db.query(`UPDATE pesan.peserta SET bisu_pada = NULL WHERE percakapan_id = $1::uuid`, [id]);
  const [row] = (await db.query(`SELECT muted_at FROM v9.messages_participants WHERE thread_id = $1::uuid`, [id])).rows;
  assert.equal(row.muted_at, null, "update view lama (bisu_pada) → v9.muted_at");
  await db.query(`UPDATE v9.messages_participants SET archived_at = now() WHERE thread_id = $1::uuid`, [id]);
  const [row2] = (await db.query(`SELECT arsip_pada IS NOT NULL AS punya FROM pesan.peserta WHERE percakapan_id = $1::uuid`, [id])).rows;
  assert.equal(row2.punya, true, "update v9 (archived_at) → view lama.arsip_pada");
  console.log("ok · dua arah view lama ↔ v9");
}

// 6. Cascade: hapus percakapan → semua turunan + arsip bersih.
{
  const t = (await db.query(`INSERT INTO pesan.percakapan (dibuat_oleh, jenis) VALUES ($1::uuid, 'grup') RETURNING id`, [u1])).rows[0].id;
  await db.query(`INSERT INTO pesan.peserta (percakapan_id, user_id) VALUES ($1::uuid, $2::uuid)`, [t, u1]);
  const m = (await db.query(`INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi) VALUES ($1::uuid, $2::uuid, 'teks', 'akan dihapus') RETURNING id`, [t, u1])).rows[0].id;
  await db.query(`INSERT INTO pesan.pembaca (pesan_id, user_id) VALUES ($1::uuid, $2::uuid)`, [m, u1]);
  await db.query(`INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran) VALUES ($1::uuid, $2::uuid, 'x.bin', 'application/octet-stream', 1)`, [m, aset]);
  await db.query(`INSERT INTO pesan.sembunyi (pesan_id, user_id) VALUES ($1::uuid, $2::uuid)`, [m, u1]);
  await db.query(`DELETE FROM pesan.percakapan WHERE id = $1::uuid`, [t]);
  for (const [sql, label] of [
    [`SELECT count(*)::int AS n FROM pesan.peserta WHERE percakapan_id = '${t}'`, "peserta"],
    [`SELECT count(*)::int AS n FROM pesan.pesan_arsip WHERE percakapan_id = '${t}'`, "pesan (arsip)"],
    [`SELECT count(*)::int AS n FROM pesan.pembaca_arsip WHERE pesan_id = '${m}'`, "pembaca (arsip)"],
    [`SELECT count(*)::int AS n FROM pesan.lampiran_arsip WHERE pesan_id = '${m}'`, "lampiran (arsip)"],
    [`SELECT count(*)::int AS n FROM pesan.sembunyi_arsip WHERE pesan_id = '${m}'`, "sembunyi (arsip)"],
  ]) {
    const n = (await db.query(sql)).rows[0].n;
    assert.equal(n, 0, `cascade menghapus ${label}`);
  }
  console.log("ok · cascade percakapan → turunan + arsip bersih");
}

// 7. Paritas arsip ↔ v9 + ledger.
{
  for (const [arsip, v9, on] of [
    ["pesan.percakapan_arsip", "v9.messages_threads", "id"],
    ["pesan.peserta_arsip", "v9.messages_participants", "id"],
    ["pesan.pesan_arsip", "v9.messages", "id"],
    ["pesan.pembaca_arsip", "v9.messages_reads", "message_id"],
    ["pesan.lampiran_arsip", "v9.messages_attachments", "message_id"],
    ["pesan.sembunyi_arsip", "v9.messages_hidden", "message_id"],
  ]) {
    const a = (await db.query(`SELECT count(*)::int AS n FROM ${arsip}`)).rows[0].n;
    const v = (await db.query(`SELECT count(*)::int AS n FROM ${v9}`)).rows[0].n;
    assert.equal(a, v, `paritas ${arsip} ↔ ${v9} (${on})`);
  }
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations`)).rows[0].n;
  assert.ok(ledger >= 8, "ledger v9.schema_migrations terisi");
  console.log("ok · paritas 6 tabel arsip ↔ v9 + ledger");
}

console.log("PASS · test-tahap-c-pesan-trunk");
