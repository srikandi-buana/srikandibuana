#!/usr/bin/env node
/**
 * test-tahap-c-wadah — Tahap C klaster wadah ADR-008 (kode menulis & membaca
 * v9 langsung) untuk 4 tabel: pengumuman → v9.community_announcements,
 * agenda → v9.community_agenda, lampiran → v9.forum_attachments,
 * riwayat_sosial → v9.community_social_history. Invarian:
 *  1. Penjaga sumber: nol referensi 4 tabel legacy di src/ (sisa sah: *_arsip).
 *  2. Baca ekuivalen: view rollback ↔ tabel v9 identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9 (RETURNING id utuh) → cermin
 *     to_legacy → arsip → view lama membacanya.
 *  4. Soft-delete sinkron dua arah: `aktif=false` (view) ↔ `active=false` (v9).
 *  5. Jalur rollback tetap hidup: tulis lewat view lama masuk v9+arsip.
 *  6. Cascade: hapus topik menghapus lampirannya; data lain utuh.
 *  7. Paritas arsip ↔ v9 + ledger migrasi.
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
  const pola = /komunitas\.(pengumuman|agenda|lampiran|riwayat_sosial)\b(?!_)/;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (pola.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi 4 tabel wadah (Tahap C wadah)");
  console.log("ok · penjaga sumber: nol komunitas.{pengumuman,agenda,lampiran,riwayat_sosial} di src/");
}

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
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql", "0129_v9_messages_rest_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;

// 2–3. Fixture via view lama + baca ekuivalen + tulis v9 langsung.
{
  // fixture via view (from_legacy) untuk pengumuman & riwayat
  await db.query(`INSERT INTO komunitas.pengumuman (penulis_id, judul, isi) VALUES ($1::uuid, 'Pengumuman Fixture', 'isi pengumuman')`, [u1]);
  await db.query(`INSERT INTO komunitas.agenda (penulis_id, judul, deskripsi, lokasi, mulai_pada) VALUES ($1::uuid, 'Agenda Fixture', 'deskripsi', 'lokasi', now())`, [u1]);
  const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ($1::uuid, $2::uuid, 'wadah-fixture', 'Wadah', 'isi', 'diskusi') RETURNING id`, [kat, u1])).rows[0].id;
  await db.query(`INSERT INTO komunitas.riwayat_sosial (user_id, aksi, target_jenis, target_id, target_label) VALUES ($1::uuid, 'ikuti_pengguna', 'pengguna', $2::uuid, 'Wadah')`, [u1, topik]);
  await db.query(`INSERT INTO komunitas.lampiran (topik_id, jenis, judul, url, urutan) VALUES ($1::uuid, 'tautan', 'Lampiran Fixture', 'https://contoh.test/f', 1)`, [topik]);

  const cek = async (viewSql, v9Sql, label) => {
    const v = (await db.query(viewSql)).rows;
    const t = (await db.query(v9Sql)).rows;
    assert.deepEqual(v, t, `${label} view ↔ v9 identik`);
    return t.length;
  };
  const n = 0
    + await cek(`SELECT id::text, penulis_id::text, judul, isi, aktif FROM komunitas.pengumuman`,
        `SELECT id::text, author_id::text AS penulis_id, title AS judul, content AS isi, active AS aktif FROM v9.community_announcements`, "pengumuman")
    + await cek(`SELECT id::text, penulis_id::text, judul, deskripsi, lokasi, aktif FROM komunitas.agenda`,
        `SELECT id::text, author_id::text AS penulis_id, title AS judul, description AS deskripsi, location AS lokasi, active AS aktif FROM v9.community_agenda`, "agenda")
    + await cek(`SELECT id::text, topik_id::text, jenis, judul, url, urutan FROM komunitas.lampiran`,
        `SELECT id::text, topic_id::text AS topik_id, kind AS jenis, title AS judul, url, sort_order AS urutan FROM v9.forum_attachments`, "lampiran")
    + await cek(`SELECT id::text, user_id::text, aksi, target_jenis, target_label FROM komunitas.riwayat_sosial`,
        `SELECT id::text, user_id::text, action AS aksi, target_kind AS target_jenis, target_label FROM v9.community_social_history`, "riwayat_sosial");
  assert.ok(n >= 4, "fixture wadah tersemai via view lama (from_legacy)");

  // tulis v9 langsung → arsip → view
  const p = (await db.query(`INSERT INTO v9.community_announcements (author_id, title, content) VALUES ($1::uuid, 'Tulis V9', 'langsung') RETURNING id`, [u1])).rows[0];
  assert.ok(p.id, "RETURNING id utuh pada INSERT v9 langsung");
  const [viaView] = (await db.query(`SELECT judul FROM komunitas.pengumuman WHERE id = $1::uuid`, [p.id])).rows;
  assert.equal(viaView.judul, "Tulis V9", "view lama membaca tulisan v9 langsung");
  const [viaArsip] = (await db.query(`SELECT judul FROM komunitas.pengumuman_arsip WHERE id = $1::uuid`, [p.id])).rows;
  assert.equal(viaArsip.judul, "Tulis V9", "mirror to_legacy mengisi arsip");
  console.log(`ok · baca ekuivalen ${n} baris + tulis v9 langsung → arsip → view`);
}

// 4. Soft-delete sinkron dua arah.
{
  const id = (await db.query(`SELECT id FROM v9.community_announcements WHERE title = 'Tulis V9'`)).rows[0].id;
  await db.query(`UPDATE komunitas.pengumuman SET aktif = false WHERE id = $1::uuid`, [id]);
  const [v9row] = (await db.query(`SELECT active FROM v9.community_announcements WHERE id = $1::uuid`, [id])).rows;
  assert.equal(v9row.active, false, "soft-delete via view → v9 (active=false)");
  await db.query(`UPDATE v9.community_agenda SET active = false WHERE title = 'Agenda Fixture'`);
  const [vAgenda] = (await db.query(`SELECT aktif FROM komunitas.agenda WHERE judul = 'Agenda Fixture'`)).rows;
  assert.equal(vAgenda.aktif, false, "soft-delete via v9 → view lama");
  console.log("ok · soft-delete aktif=false ↔ active=false sinkron dua arah");
}

// 5. Jalur rollback: tulis lewat view lama → v9 + arsip.
{
  await db.query(`INSERT INTO komunitas.riwayat_sosial (user_id, aksi, target_jenis, target_id, target_label) VALUES ($1::uuid, 'lapor_akun', 'akun', $1::uuid, 'Label')`, [u1]);
  const [diV9] = (await db.query(`SELECT action FROM v9.community_social_history WHERE action = 'lapor_akun'`)).rows;
  assert.equal(diV9.action, "lapor_akun", "tulis view lama masuk v9 (from_legacy)");
  const [diArsip] = (await db.query(`SELECT aksi FROM komunitas.riwayat_sosial_arsip WHERE aksi = 'lapor_akun'`)).rows;
  assert.equal(diArsip.aksi, "lapor_akun", "tulis view lama tercermin ke arsip");
  console.log("ok · jalur rollback hidup: tulis view lama → v9 + arsip");
}

// 6. Cascade: hapus topik → lampiran; data lain utuh.
{
  const topik = (await db.query(`SELECT id FROM v9.forum_topics WHERE slug = 'wadah-fixture'`)).rows[0].id;
  await db.query(`DELETE FROM v9.forum_topics WHERE id = $1::uuid`, [topik]);
  const sisaLampiran = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_attachments WHERE topic_id = $1::uuid`, [topik])).rows[0].n;
  assert.equal(sisaLampiran, 0, "cascade hapus topik → lampiran di jalur v9");
  const sisaView = (await db.query(`SELECT count(*)::int AS n FROM komunitas.lampiran WHERE topik_id = $1::uuid`, [topik])).rows[0].n;
  assert.equal(sisaView, 0, "view lama ikut bersih (cermin dua arah)");
  const pengumumanUtuh = (await db.query(`SELECT count(*)::int AS n FROM v9.community_announcements`)).rows[0].n;
  assert.ok(pengumumanUtuh > 0, "data pengumuman utuh setelah cascade");
  console.log("ok · cascade topik → lampiran bersih di kedua dunia, data lain utuh");
}

// 7. Paritas arsip ↔ v9 + ledger.
{
  for (const [arsip, v9t] of [["pengumuman_arsip", "community_announcements"], ["agenda_arsip", "community_agenda"], ["lampiran_arsip", "forum_attachments"], ["riwayat_sosial_arsip", "community_social_history"]]) {
    const n = (await db.query(`SELECT count(*)::int AS n FROM v9.${v9t} v FULL JOIN komunitas.${arsip} a ON a.id = v.id WHERE v.id IS NULL OR a.id IS NULL`)).rows[0].n;
    assert.equal(n, 0, `paritas ${arsip} ↔ v9.${v9t}`);
  }
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name LIKE '0127%'`)).rows[0].n;
  assert.ok(ledger > 0, "ledger mencatat migrasi 0127");
  console.log("ok · paritas 4 tabel arsip ↔ v9 + ledger");
}

console.log("PASS test-tahap-c-wadah — Tahap C klaster wadah: kode baca+tulis v9 langsung, soft-delete & cascade terjaga, jalur rollback hidup");
