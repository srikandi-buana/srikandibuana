#!/usr/bin/env node
/**
 * test-laporan-dual-write — paritas Tahap A+B migrasi ADR-008 untuk lapisan
 * moderasi (migrasi 0126): komunitas.laporan → v9.forum_reports,
 * komunitas.laporan_akun → v9.community_account_reports.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill 2 tabel identik (checksum baris penuh).
 *  2. VIEW INSERT laporan: RETURNING id utuh (bukan NULL) + CTE audit jalan.
 *  3. Kontrak EXCEPTION: dobel laporan MENGALIRKAN unique_violation dengan
 *     nama index `laporan_topik_pelapor_once` / `laporan_balasan_pelapor_once`
 *     (dipakai catch kode → "Anda sudah melaporkan konten ini").
 *  4. Guard 0069 hidup lewat view & dua dunia: lapor diri sendiri ditolak
 *     ("from another author only"), peninjau = pelapor ditolak, ditindak_oleh
 *     NULL saat status diproses ditolak, peninjau = penulis konten ditolak.
 *  5. UPDATE tindak lewat view sinkron dua sisi (RETURNING jalan).
 *  6. laporan_akun: dobel laporan TERBUKA = do-nothing (RETURNING kosong,
 *     tanpa error — semantik ON CONFLICT dipertahankan); setelah 'selesai',
 *     laporan baru BOLEH masuk (unique parsial status<>'selesai').
 *  7. Tulis langsung v9 → arsip; tulis langsung arsip → v9 (anti-loop).
 *  8. Cascade paritas: hapus topik → laporannya hilang; hapus pengguna →
 *     laporan akunnya hilang, kedua sisi bersih.
 *  9. Paritas akhir + ledger 0126.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const db = new PGlite();

await db.exec(`
  CREATE SCHEMA IF NOT EXISTS v9;
  CREATE SCHEMA IF NOT EXISTS komunitas;
  CREATE ROLE v9_app;
  CREATE TABLE v9.people (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text);
  CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid, email text, password_hash text);
  CREATE TABLE v9.community_interests (email text);
  CREATE TABLE v9.audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, action text, entity_type text, entity_id text, after_state jsonb);
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
for (const f of ["0067_community_forum.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql", "0077_user_follow.sql", "0078_user_profile_social.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const buatUser = async (email) => (await db.query("INSERT INTO v9.user_accounts (email) VALUES ($1) RETURNING id", [email])).rows[0].id;
const uModerator = await buatUser("mod@example.test");   // penindak laporan
const uPenulis = await buatUser("penulis@example.test"); // penulis konten
const uPelapor = await buatUser("pelapor@example.test"); // pelapor
const kat = (await db.query(`SELECT id::text AS id FROM komunitas.kategori WHERE slug = 'budidaya-tanaman'`)).rows[0].id;

for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
// Fixture konten via view 0124, lalu fixture laporan di tabel legacy murni
// (0126 belum berjalan) — uji backfill.
const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi)
  VALUES ($1, $2, 'topik-laporan', 'Topik Laporan', '<p>x</p>') RETURNING id`, [kat, uPenulis])).rows[0].id;
const balasan = (await db.query(`INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
  VALUES ($1, $2, '<p>b</p>') RETURNING id`, [topik, uPenulis])).rows[0].id;
await db.exec(`
  INSERT INTO komunitas.laporan (id, topik_id, pelapor_id, alasan, detail, status, dibuat_pada)
  VALUES ('70000000-0000-4000-8000-000000000001', '${topik}', '${uPelapor}', 'spam', 'isi', 'terbuka', now());
  INSERT INTO komunitas.laporan (id, balasan_id, pelapor_id, alasan, status, dibuat_pada)
  VALUES ('70000000-0000-4000-8000-000000000002', '${balasan}', '${uPelapor}', 'penipuan', 'diproses', now());
  INSERT INTO komunitas.laporan_akun (id, pelapor_id, terlapor_id, alasan, detail, status, dibuat_pada)
  VALUES ('70000000-0000-4000-8000-000000000011', '${uPelapor}', '${uPenulis}', 'spam_penipuan', 'bot', 'terbuka', now());
`);
await db.exec(read(`../db/migrations/0126_v9_reports_compat.sql`));

async function paritasLaporan() {
  const [a] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (
    SELECT id::text||'|'||COALESCE(topik_id::text,'')||'|'||COALESCE(balasan_id::text,'')||'|'||pelapor_id::text||'|'||alasan||'|'||COALESCE(detail,'')||'|'||status||'|'||COALESCE(ditindak_pada::text,'')||'|'||COALESCE(ditindak_oleh::text,'')||'|'||dibuat_pada::text AS baris FROM komunitas.laporan_arsip) x`)).rows;
  const [v] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (
    SELECT id::text||'|'||COALESCE(topic_id::text,'')||'|'||COALESCE(reply_id::text,'')||'|'||reporter_id::text||'|'||reason||'|'||COALESCE(detail,'')||'|'||status||'|'||COALESCE(handled_at::text,'')||'|'||COALESCE(handled_by::text,'')||'|'||created_at::text AS baris FROM v9.forum_reports) x`)).rows;
  return { a, v };
}
async function paritasAkun() {
  const [a] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (
    SELECT id::text||'|'||pelapor_id::text||'|'||terlapor_id::text||'|'||alasan||'|'||detail||'|'||status||'|'||COALESCE(ditindak_pada::text,'')||'|'||COALESCE(ditindak_oleh::text,'')||'|'||dibuat_pada::text AS baris FROM komunitas.laporan_akun_arsip) x`)).rows;
  const [v] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (
    SELECT id::text||'|'||reporter_id::text||'|'||reported_id::text||'|'||reason||'|'||detail||'|'||status||'|'||COALESCE(handled_at::text,'')||'|'||COALESCE(handled_by::text,'')||'|'||created_at::text AS baris FROM v9.community_account_reports) x`)).rows;
  return { a, v };
}
async function paritasSemua() {
  return { laporan: await paritasLaporan(), akun: await paritasAkun() };
}

// 1. Backfill identik 2 tabel.
{
  const p = await paritasSemua();
  assert.deepEqual(p.laporan.v, p.laporan.a, "backfill identik: laporan");
  assert.deepEqual(p.akun.v, p.akun.a, "backfill identik: laporan_akun");
  assert.equal(p.laporan.a.n, 2); assert.equal(p.akun.a.n, 1);
  console.log("ok · backfill identik 2 tabel (checksum baris penuh)");
}

// 2. VIEW INSERT laporan: RETURNING id utuh + CTE audit.
{
  const rows = (await db.query(`
    WITH inserted AS (
      INSERT INTO komunitas.laporan (topik_id, pelapor_id, alasan, detail)
      VALUES ('${topik}'::uuid, '${uModerator}'::uuid, 'uji', NULL)
      RETURNING id, topik_id, balasan_id, alasan
    ), audit AS (
      INSERT INTO v9.audit_events (actor_user_id, action, entity_type, entity_id, after_state)
      SELECT '${uModerator}'::uuid, 'forum.laporan.dibuat', 'forum_laporan', id::text,
        jsonb_build_object('topik_id', topik_id, 'balasan_id', balasan_id, 'alasan', alasan)
      FROM inserted RETURNING id
    ) SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
  `)).rows;
  assert.ok(rows[0]?.id, "RETURNING id utuh lewat view (pola 0123 terkoreksi)");
  const [diArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.laporan_arsip WHERE id = '${rows[0].id}'`)).rows;
  assert.equal(diArsip.n, 1, "insert view → arsip tersinkron");
  console.log("ok · VIEW INSERT laporan: RETURNING id utuh, audit CTE jalan, arsip sinkron");
}

// 3. Kontrak EXCEPTION: dobel laporan mengalirkan unique_violation + nama index.
{
  const pesan = await db.query(`INSERT INTO komunitas.laporan (topik_id, pelapor_id, alasan)
    VALUES ('${topik}'::uuid, '${uPelapor}'::uuid, 'uji-dobel')`).then(() => "", (e) => String(e.message));
  assert.ok(pesan.includes("laporan_topik_pelapor_once"), `doibel topik: pesan memuat nama index (dapat: ${pesan})`);
  const pesanB = await db.query(`INSERT INTO komunitas.laporan (balasan_id, pelapor_id, alasan)
    VALUES ('${balasan}'::uuid, '${uPelapor}'::uuid, 'uji-dobel')`).then(() => "", (e) => String(e.message));
  assert.ok(pesanB.includes("laporan_balasan_pelapor_once"), `doibel balasan: pesan memuat nama index (dapat: ${pesanB})`);
  console.log("ok · dobel laporan = exception dengan nama index (kontrak catch kode)");
}

// 4. Guard 0069 lewat view: lapor diri sendiri, peninjau = pelapor, ditindak NULL, peninjau = penulis.
{
  const m1 = await db.query(`INSERT INTO komunitas.laporan (topik_id, pelapor_id, alasan)
    VALUES ('${topik}'::uuid, '${uPenulis}'::uuid, 'uji')`).then(() => "", (e) => String(e.message));
  assert.ok(m1.includes("from another author only"), `lapor diri sendiri ditolak (dapat: ${m1})`);
  const m2 = await db.query(`UPDATE komunitas.laporan SET status = 'diproses', ditindak_pada = now(), ditindak_oleh = '${uPelapor}'
    WHERE id = '70000000-0000-4000-8000-000000000001'`).then(() => "", (e) => String(e.message));
  assert.ok(m2.includes("may not review their own"), `peninjau = pelapor ditolak (dapat: ${m2})`);
  const m3 = await db.query(`UPDATE komunitas.laporan SET status = 'diproses', ditindak_pada = now()
    WHERE id = '70000000-0000-4000-8000-000000000001'`).then(() => "", (e) => String(e.message));
  assert.ok(m3.includes("must record who handled it"), `ditindak_oleh NULL ditolak (dapat: ${m3})`);
  const m4 = await db.query(`UPDATE komunitas.laporan SET status = 'diproses', ditindak_pada = now(), ditindak_oleh = '${uPenulis}'
    WHERE id = '70000000-0000-4000-8000-000000000001'`).then(() => "", (e) => String(e.message));
  assert.ok(m4.includes("their own community content"), `peninjau = penulis konten ditolak (dapat: ${m4})`);
  console.log("ok · guard 0069 hidup ganda lewat view (4 kasus ditolak)");
}

// 5. UPDATE tindak lewat view sinkron dua sisi + RETURNING.
{
  const rows = (await db.query(`UPDATE komunitas.laporan
    SET status = 'selesai', ditindak_pada = now(), ditindak_oleh = '${uModerator}'
    WHERE id = '70000000-0000-4000-8000-000000000001' RETURNING id`)).rows;
  assert.equal(rows.length, 1, "UPDATE tindak: RETURNING jalan");
  const [v9row] = (await db.query(`SELECT status, handled_by FROM v9.forum_reports WHERE id = '70000000-0000-4000-8000-000000000001'`)).rows;
  const [arow] = (await db.query(`SELECT status, ditindak_oleh FROM komunitas.laporan_arsip WHERE id = '70000000-0000-4000-8000-000000000001'`)).rows;
  assert.equal(v9row.status, "selesai"); assert.equal(v9row.handled_by, uModerator);
  assert.equal(arow.status, "selesai"); assert.equal(arow.ditindak_oleh, uModerator);
  console.log("ok · UPDATE tindak lewat view: kedua sisi sinkron");
}

// 6. laporan_akun: dobel TERBUKA = do-nothing; setelah 'selesai', laporan baru boleh.
{
  const skip = (await db.query(`INSERT INTO komunitas.laporan_akun (pelapor_id, terlapor_id, alasan)
    SELECT '${uPelapor}'::uuid, '${uPenulis}'::uuid, 'spam_penipuan'
    WHERE NOT EXISTS (SELECT 1 FROM komunitas.laporan_akun AS existing
      WHERE existing.pelapor_id = '${uPelapor}'::uuid AND existing.terlapor_id = '${uPenulis}'::uuid AND existing.status <> 'selesai')
    RETURNING id`)).rows;
  assert.equal(skip.length, 0, "doibel laporan terbuka = skip tanpa error (RETURNING kosong)");
  await db.query(`UPDATE komunitas.laporan_akun SET status = 'selesai', ditindak_pada = now(), ditindak_oleh = '${uModerator}'
    WHERE id = '70000000-0000-4000-8000-000000000011'`);
  const baru = (await db.query(`INSERT INTO komunitas.laporan_akun (pelapor_id, terlapor_id, alasan)
    SELECT '${uPelapor}'::uuid, '${uPenulis}'::uuid, 'pelecehan'
    WHERE NOT EXISTS (SELECT 1 FROM komunitas.laporan_akun AS existing
      WHERE existing.pelapor_id = '${uPelapor}'::uuid AND existing.terlapor_id = '${uPenulis}'::uuid AND existing.status <> 'selesai')
    RETURNING id`)).rows;
  assert.equal(baru.length, 1, "setelah 'selesai': laporan baru BOLEH masuk (unique parsial)");
  const bentrok = await db.query(`INSERT INTO komunitas.laporan_akun (pelapor_id, terlapor_id, alasan)
    VALUES ('${uPelapor}'::uuid, '${uPenulis}'::uuid, 'lainnya')`).then(() => "", (e) => String(e.message));
  assert.equal(bentrok, "", "race unik parsial ditelan trigger (semantik do-nothing penuh)");
  const p = await paritasAkun();
  assert.deepEqual(p.v, p.a, "paritas laporan_akun setelah rangkaian tulis");
  console.log("ok · laporan_akun: skip terbuka, izin setelah selesai, race ditelan");
}

// 7. Tulis langsung v9 → arsip; tulis langsung arsip → v9.
{
  await db.query(`INSERT INTO v9.forum_reports (reply_id, reporter_id, reason)
    VALUES ('${balasan}'::uuid, '${uModerator}'::uuid, 'v9-langsung')`);
  const [d1] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.laporan_arsip WHERE alasan = 'v9-langsung'`)).rows;
  assert.equal(d1.n, 1, "tulis v9 → arsip");
  const uBaru = await buatUser("u-baru@example.test");
  await db.query(`INSERT INTO komunitas.laporan_arsip (id, topik_id, pelapor_id, alasan)
    VALUES ('70000000-0000-4000-8000-000000000021', '${topik}'::uuid, '${uBaru}'::uuid, 'arsip-langsung')`);
  const [d2] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_reports WHERE id = '70000000-0000-4000-8000-000000000021'`)).rows;
  assert.equal(d2.n, 1, "tulis arsip → v9");
  const p = await paritasSemua();
  assert.deepEqual(p.laporan.v, p.laporan.a, "paritas laporan setelah tulis langsung");
  assert.deepEqual(p.akun.v, p.akun.a, "paritas akun setelah tulis langsung");
  console.log("ok · tulis v9/arsip langsung: cermin dua arah, paritas terjaga");
}

// 8. Cascade paritas: hapus topik → laporan hilang; hapus pengguna → laporan akun hilang.
{
  await db.query(`DELETE FROM komunitas.topik WHERE id = '${topik}'`);
  const [lArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.laporan_arsip WHERE topik_id = '${topik}'`)).rows;
  const [lV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_reports WHERE topic_id = '${topik}'`)).rows;
  assert.equal(lArsip.n, 0, "laporan topik terhapus (cascade) di arsip");
  assert.equal(lV9.n, 0, "laporan topik terhapus (cascade) di v9");
  await db.query(`DELETE FROM v9.user_accounts WHERE id = '${uPenulis}'`);
  const [aArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.laporan_akun_arsip WHERE pelapor_id = '${uPenulis}' OR terlapor_id = '${uPenulis}'`)).rows;
  const [aV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_account_reports WHERE reporter_id = '${uPenulis}' OR reported_id = '${uPenulis}'`)).rows;
  assert.equal(aArsip.n, 0, "laporan akun terhapus (cascade) di arsip");
  assert.equal(aV9.n, 0, "laporan akun terhapus (cascade) di v9");
  console.log("ok · cascade paritas: topik & pengguna, kedua sisi bersih");
}

// 9. Paritas akhir + ledger.
{
  const p = await paritasSemua();
  assert.deepEqual(p.laporan.v, p.laporan.a, "paritas akhir: laporan");
  assert.deepEqual(p.akun.v, p.akun.a, "paritas akhir: laporan_akun");
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0126_v9_reports_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0126 tercatat");
  console.log("ok · paritas akhir 2 tabel + ledger");
}

await db.close();
console.log("test-laporan-dual-write: PASS — Tahap A+B lapisan moderasi (2 tabel): view + cermin dua arah + kontrak exception & do-nothing terjaga");
