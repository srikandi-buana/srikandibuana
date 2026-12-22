#!/usr/bin/env node
/**
 * test-wadah-dual-write — paritas Tahap A+B migrasi ADR-008 untuk sisa
 * klaster komunitas (migrasi 0127): pengumuman → v9.community_announcements,
 * agenda → v9.community_agenda, lampiran → v9.forum_attachments,
 * riwayat_sosial → v9.community_social_history.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill 4 tabel identik (checksum baris penuh).
 *  2. VIEW INSERT + default (aktif/urutan/target_label/dibuat_pada) + RETURNING.
 *  3. Soft-delete pengumuman/agenda (UPDATE aktif=false) sinkron dua sisi.
 *  4. CHECK lampiran_sumber_check menggulung lewat view; urutan terjaga.
 *  5. Tulis langsung v9 → arsip; tulis langsung arsip → v9 (anti-loop).
 *  6. Cascade paritas: hapus topik → lampiran hilang; hapus pengguna →
 *     riwayat sosial hilang, kedua sisi bersih.
 *  7. Paritas akhir + ledger 0127.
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
  CREATE TABLE v9.file_assets (id uuid PRIMARY KEY, file_name text);
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
for (const f of ["0067_community_forum.sql", "0068_community_announcements_agenda.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql", "0075_community_kabar_attachments.sql", "0077_user_follow.sql", "0078_user_profile_social.sql", "0084_riwayat_sosial.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const buatUser = async (email) => (await db.query("INSERT INTO v9.user_accounts (email) VALUES ($1) RETURNING id", [email])).rows[0].id;
const u1 = await buatUser("u1@example.test");
const u2 = await buatUser("u2@example.test");
const kat = (await db.query(`SELECT id::text AS id FROM komunitas.kategori WHERE slug = 'budidaya-tanaman'`)).rows[0].id;

for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
// Fixture konten via view 0124 + lampiran/riwayat di tabel legacy murni.
const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi)
  VALUES ($1, $2, 'topik-wadah', 'Topik Wadah', '<p>x</p>') RETURNING id`, [kat, u1])).rows[0].id;
const balasan = (await db.query(`INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
  VALUES ($1, $2, '<p>b</p>') RETURNING id`, [topik, u1])).rows[0].id;
const asset = "80000000-0000-4000-8000-000000000001";
await db.exec(`
  INSERT INTO v9.file_assets (id, file_name) VALUES ('${asset}', 'foto.jpg');
  INSERT INTO komunitas.pengumuman (id, penulis_id, judul, isi, aktif)
  VALUES ('80000000-0000-4000-8000-000000000011', '${u1}', 'Judul P', 'Isi P', true);
  INSERT INTO komunitas.agenda (id, penulis_id, judul, deskripsi, lokasi, mulai_pada, aktif)
  VALUES ('80000000-0000-4000-8000-000000000021', '${u1}', 'Judul A', 'Desk A', 'Lok A', now() + interval '7 days', true);
  INSERT INTO komunitas.lampiran (id, topik_id, jenis, asset_id, judul, urutan)
  VALUES ('80000000-0000-4000-8000-000000000031', '${topik}', 'foto', '${asset}', 'Foto 1', 1);
  INSERT INTO komunitas.lampiran (id, topik_id, jenis, judul, url, urutan)
  VALUES ('80000000-0000-4000-8000-000000000032', '${topik}', 'tautan', 'Tautan 1', 'https://contoh.test', 2);
  INSERT INTO komunitas.riwayat_sosial (id, user_id, aksi, target_jenis, target_id, target_label)
  VALUES ('80000000-0000-4000-8000-000000000041', '${u1}', 'ikuti_pengguna', 'pengguna', '${u2}', 'U2');
  INSERT INTO komunitas.riwayat_sosial (id, user_id, aksi, target_jenis, target_id, target_label)
  VALUES ('80000000-0000-4000-8000-000000000042', '${u2}', 'lapor_akun', 'akun', '${u1}', 'U1');
`);
await db.exec(read(`../db/migrations/0127_v9_community_wadah_compat.sql`));

const K = {
  pengumuman: {
    a: "id::text||'|'||penulis_id::text||'|'||judul||'|'||isi||'|'||aktif::text||'|'||dibuat_pada::text",
    v: "id::text||'|'||author_id::text||'|'||title||'|'||content||'|'||active::text||'|'||created_at::text",
    ta: "komunitas.pengumuman_arsip", tv: "v9.community_announcements",
  },
  agenda: {
    a: "id::text||'|'||penulis_id::text||'|'||judul||'|'||COALESCE(deskripsi,'')||'|'||COALESCE(lokasi,'')||'|'||mulai_pada::text||'|'||COALESCE(selesai_pada::text,'')||'|'||aktif::text||'|'||dibuat_pada::text",
    v: "id::text||'|'||author_id::text||'|'||title||'|'||COALESCE(description,'')||'|'||COALESCE(location,'')||'|'||starts_at::text||'|'||COALESCE(ends_at::text,'')||'|'||active::text||'|'||created_at::text",
    ta: "komunitas.agenda_arsip", tv: "v9.community_agenda",
  },
  lampiran: {
    a: "id::text||'|'||topik_id::text||'|'||jenis||'|'||COALESCE(asset_id::text,'')||'|'||judul||'|'||COALESCE(url,'')||'|'||urutan::text||'|'||dibuat_pada::text",
    v: "id::text||'|'||topic_id::text||'|'||kind||'|'||COALESCE(asset_id::text,'')||'|'||title||'|'||COALESCE(url,'')||'|'||sort_order::text||'|'||created_at::text",
    ta: "komunitas.lampiran_arsip", tv: "v9.forum_attachments",
  },
  riwayat: {
    a: "id::text||'|'||user_id::text||'|'||aksi||'|'||target_jenis||'|'||target_id::text||'|'||target_label||'|'||dibuat_pada::text",
    v: "id::text||'|'||user_id::text||'|'||action||'|'||target_kind||'|'||target_id::text||'|'||target_label||'|'||created_at::text",
    ta: "komunitas.riwayat_sosial_arsip", tv: "v9.community_social_history",
  },
};
async function paritasSatu(k) {
  const [a] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT ${k.a} AS baris FROM ${k.ta}) x`)).rows;
  const [v] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT ${k.v} AS baris FROM ${k.tv}) x`)).rows;
  return { a, v };
}
async function paritasSemua() {
  const hasil = {};
  for (const [nama, k] of Object.entries(K)) hasil[nama] = await paritasSatu(k);
  return hasil;
}

// 1. Backfill identik 4 tabel.
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `backfill identik: ${nama}`);
  assert.equal(p.pengumuman.a.n, 1); assert.equal(p.agenda.a.n, 1);
  assert.equal(p.lampiran.a.n, 2); assert.equal(p.riwayat.a.n, 2);
  console.log("ok · backfill identik 4 tabel (checksum baris penuh)");
}

// 2. VIEW INSERT + default + RETURNING.
{
  const rows = (await db.query(`INSERT INTO komunitas.pengumuman (penulis_id, judul, isi)
    VALUES ('${u2}'::uuid, 'Baru', 'Isi baru') RETURNING id::text AS id, aktif`)).rows;
  assert.ok(rows[0]?.id, "RETURNING id utuh");
  assert.equal(rows[0].aktif, true, "default aktif=true");
  const [d] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.pengumuman_arsip WHERE id = '${rows[0].id}'`)).rows;
  assert.equal(d.n, 1, "insert view → arsip sinkron");
  const rowA = (await db.query(`INSERT INTO komunitas.agenda (penulis_id, judul, mulai_pada)
    VALUES ('${u2}'::uuid, 'Agenda Baru', now() + interval '1 day') RETURNING id::text AS id, aktif`)).rows;
  assert.equal(rowA[0].aktif, true, "agenda: default aktif=true");
  const p = await paritasSemua();
  assert.deepEqual(p.pengumuman.v, p.pengumuman.a); assert.deepEqual(p.agenda.v, p.agenda.a);
  console.log("ok · VIEW INSERT + default (aktif) + RETURNING, arsip sinkron");
}

// 3. Soft-delete pengumuman & agenda (pola hapusPengumuman/hapusAgenda).
{
  await db.query(`UPDATE komunitas.pengumuman SET aktif = false WHERE id = '80000000-0000-4000-8000-000000000011'`);
  await db.query(`UPDATE komunitas.agenda SET aktif = false WHERE id = '80000000-0000-4000-8000-000000000021'`);
  const [pv] = (await db.query(`SELECT active FROM v9.community_announcements WHERE id = '80000000-0000-4000-8000-000000000011'`)).rows;
  const [pa] = (await db.query(`SELECT aktif FROM komunitas.pengumuman_arsip WHERE id = '80000000-0000-4000-8000-000000000011'`)).rows;
  const [av] = (await db.query(`SELECT active FROM v9.community_agenda WHERE id = '80000000-0000-4000-8000-000000000021'`)).rows;
  const [aa] = (await db.query(`SELECT aktif FROM komunitas.agenda_arsip WHERE id = '80000000-0000-4000-8000-000000000021'`)).rows;
  assert.equal(pv.active, false); assert.equal(pa.aktif, false);
  assert.equal(av.active, false); assert.equal(aa.aktif, false);
  const [aktif] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.pengumuman WHERE aktif`)).rows;
  assert.ok(aktif.n >= 1, "kueri WHERE aktif lewat view tetap jalan");
  console.log("ok · soft-delete pengumuman/agenda sinkron dua sisi");
}

// 4. CHECK lampiran_sumber_check menggulung lewat view; urutan terjaga.
{
  const m = await db.query(`INSERT INTO komunitas.lampiran (topik_id, jenis, judul, url)
    VALUES ('${topik}'::uuid, 'foto', 'Salah', 'https://x.test')`).then(() => "", (e) => String(e.message));
  assert.ok(m.includes("lampiran_sumber_check"), `CHECK menggulung lewat view (dapat: ${m})`);
  await db.query(`INSERT INTO komunitas.lampiran (topik_id, jenis, judul, url, urutan)
    VALUES ('${topik}'::uuid, 'tautan', 'Tautan 2', 'https://dua.test', 3)`);
  const urut = (await db.query(`SELECT urutan FROM komunitas.lampiran WHERE topik_id = '${topik}' ORDER BY urutan`)).rows.map((r) => r.urutan);
  assert.deepEqual(urut, [1, 2, 3], "urutan terjaga lewat view");
  const p = await paritasSatu(K.lampiran);
  assert.deepEqual(p.v, p.a, "paritas lampiran");
  console.log("ok · lampiran: CHECK menggulung, urutan terjaga");
}

// 5. Tulis langsung v9 → arsip; tulis langsung arsip → v9.
{
  await db.query(`INSERT INTO v9.community_social_history (user_id, action, target_kind, target_id)
    VALUES ('${u1}'::uuid, 'favorit_profil', 'pengguna', '${u2}'::uuid)`);
  const [d1] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.riwayat_sosial_arsip WHERE aksi = 'favorit_profil'`)).rows;
  assert.equal(d1.n, 1, "tulis v9 → arsip");
  await db.query(`INSERT INTO komunitas.riwayat_sosial_arsip (id, user_id, aksi, target_jenis, target_id)
    VALUES ('80000000-0000-4000-8000-000000000051', '${u2}'::uuid, 'ikuti_kategori', 'kategori', '${kat}'::uuid)`);
  const [d2] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_social_history WHERE id = '80000000-0000-4000-8000-000000000051'`)).rows;
  assert.equal(d2.n, 1, "tulis arsip → v9");
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah tulis langsung: ${nama}`);
  console.log("ok · tulis v9/arsip langsung: cermin dua arah, paritas terjaga");
}

// 6. Cascade paritas: hapus topik → lampiran hilang; hapus pengguna → riwayat hilang.
{
  await db.query(`DELETE FROM komunitas.topik WHERE id = '${topik}'`);
  const [lArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.lampiran_arsip WHERE topik_id = '${topik}'`)).rows;
  const [lV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_attachments WHERE topic_id = '${topik}'`)).rows;
  assert.equal(lArsip.n, 0, "lampiran topik terhapus (cascade) di arsip");
  assert.equal(lV9.n, 0, "lampiran topik terhapus (cascade) di v9");
  await db.query(`DELETE FROM v9.user_accounts WHERE id = '${u2}'`);
  // target_id TANPA FK (semantik legacy): baris yang MENUNJUK u2 tidak cascade;
  // hanya baris MILIK u2 (user_id) yang ikut terhapus — di kedua sisi sama.
  const [rArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.riwayat_sosial_arsip WHERE user_id = '${u2}'`)).rows;
  const [rV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_social_history WHERE user_id = '${u2}'`)).rows;
  assert.equal(rArsip.n, 0, "riwayat milik u2 terhapus (cascade) di arsip");
  assert.equal(rV9.n, 0, "riwayat milik u2 terhapus (cascade) di v9");
  const [tArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.riwayat_sosial_arsip WHERE target_id = '${u2}'`)).rows;
  const [tV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_social_history WHERE target_id = '${u2}'`)).rows;
  assert.equal(tArsip.n, tV9.n, "baris menunjuk u2 tetap ada, jumlah sama di kedua sisi");
  console.log("ok · cascade paritas: topik & pengguna, kedua sisi bersih");
}

// 7. Paritas akhir + ledger.
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas akhir: ${nama}`);
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0127_v9_community_wadah_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0127 tercatat");
  console.log("ok · paritas akhir 4 tabel + ledger");
}

await db.close();
console.log("test-wadah-dual-write: PASS — Tahap A+B sisa klaster komunitas (4 tabel): view + cermin dua arah");
