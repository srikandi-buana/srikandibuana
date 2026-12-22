#!/usr/bin/env node
/**
 * test-social-dual-write — paritas Tahap A+B migrasi ADR-008 untuk lapisan
 * sosial (migrasi 0125): anggota_komunitas, ikuti_kategori, ikuti_pengguna,
 * favorit_profil, suka → v9.community_* / v9.forum_likes.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill 5 tabel identik (checksum baris penuh).
 *  2. Tulis lewat VIEW sinkron dua sisi; INSERT dobel = do-nothing (semantik
 *     ON CONFLICT DO NOTHING dipertahankan via WHERE NOT EXISTS + trigger).
 *  3. Tulis langsung v9 → arsip; tulis langsung arsip → v9 (anti-loop).
 *  4. Toggle suka (DELETE RETURNING lalu INSERT bila kosong) berperilaku sama.
 *  5. Cascade paritas: hapus topik → sukanya hilang di kedua sisi; hapus
 *     pengguna → ikutannya hilang di kedua sisi.
 *  6. Paritas akhir + ledger 0125.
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
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
for (const f of ["0067_community_forum.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql", "0077_user_follow.sql", "0078_user_profile_social.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const buatUser = async (email) => (await db.query("INSERT INTO v9.user_accounts (email) VALUES ($1) RETURNING id", [email])).rows[0].id;
const u1 = await buatUser("u1@example.test");
const u2 = await buatUser("u2@example.test");
const u3 = await buatUser("u3@example.test");
const kat = (await db.query(`SELECT id::text AS id FROM komunitas.kategori WHERE slug = 'budidaya-tanaman'`)).rows[0].id;

for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
// Fixture topik+balasan lewat view (dunia 0124), lalu fixture 5 tabel sosial
// di tabel legacy murni (0125 belum berjalan) — uji backfill.
const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi)
  VALUES ($1, $2, 'topik-sosial', 'Topik Sosial', '<p>x</p>') RETURNING id`, [kat, u1])).rows[0].id;
const balasan = (await db.query(`INSERT INTO komunitas.balasan (topik_id, penulis_id, isi)
  VALUES ($1, $2, '<p>b</p>') RETURNING id`, [topik, u1])).rows[0].id;
await db.exec(`
  INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ('${u1}', 'moderator', 'kmt');
  INSERT INTO komunitas.ikuti_kategori (user_id, kategori_id) VALUES ('${u1}', '${kat}');
  INSERT INTO komunitas.ikuti_pengguna (pengikut_id, diikuti_id) VALUES ('${u1}', '${u2}');
  INSERT INTO komunitas.favorit_profil (pemilik_id, target_id) VALUES ('${u1}', '${u2}');
  INSERT INTO komunitas.suka (id, topik_id, pengguna_id) VALUES ('60000000-0000-4000-8000-000000000001', '${topik}', '${u1}');
  INSERT INTO komunitas.suka (id, balasan_id, pengguna_id) VALUES ('60000000-0000-4000-8000-000000000002', '${balasan}', '${u2}');
`);
await db.exec(read(`../db/migrations/0125_v9_community_social_compat.sql`));

async function paritasTabel(tabelArsip, tabelV9, kolomArsip, kolomV9) {
  const [a] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT ${kolomArsip} AS baris FROM ${tabelArsip}) x`)).rows;
  const [v] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT ${kolomV9} AS baris FROM ${tabelV9}) x`)).rows;
  return { a, v };
}
const P = {
  anggota: () => paritasTabel("komunitas.anggota_komunitas_arsip", "v9.community_members",
    "user_id::text||'|'||peran||'|'||sumber||'|'||bergabung_pada::text", "user_id::text||'|'||role||'|'||source||'|'||joined_at::text"),
  ikutKat: () => paritasTabel("komunitas.ikuti_kategori_arsip", "v9.community_category_follows",
    "user_id::text||'|'||kategori_id::text||'|'||dibuat_pada::text", "user_id::text||'|'||category_id::text||'|'||created_at::text"),
  ikutUser: () => paritasTabel("komunitas.ikuti_pengguna_arsip", "v9.community_user_follows",
    "pengikut_id::text||'|'||diikuti_id::text||'|'||dibuat_pada::text", "follower_id::text||'|'||followed_id::text||'|'||created_at::text"),
  favorit: () => paritasTabel("komunitas.favorit_profil_arsip", "v9.community_profile_favorites",
    "pemilik_id::text||'|'||target_id::text||'|'||dibuat_pada::text", "owner_id::text||'|'||target_id::text||'|'||created_at::text"),
  suka: () => paritasTabel("komunitas.suka_arsip", "v9.forum_likes",
    "id::text||'|'||COALESCE(topik_id::text,'')||'|'||COALESCE(balasan_id::text,'')||'|'||pengguna_id::text||'|'||dibuat_pada::text",
    "id::text||'|'||COALESCE(topic_id::text,'')||'|'||COALESCE(reply_id::text,'')||'|'||user_id::text||'|'||created_at::text"),
};
async function paritasSemua() {
  const hasil = {};
  for (const [k, f] of Object.entries(P)) hasil[k] = await f();
  return hasil;
}

// 1. Backfill identik 5 tabel.
{
  const p = await paritasSemua();
  for (const [k, { a, v }] of Object.entries(p)) {
    assert.deepEqual(v, a, `backfill identik: ${k}`);
  }
  assert.equal(p.anggota.a.n, 1); assert.equal(p.suka.a.n, 2);
  console.log("ok · backfill identik 5 tabel (checksum baris penuh)");
}

// 2. Tulis via VIEW + do-nothing pada INSERT dobel.
await db.exec(`INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ('${u2}', 'pengelola', 'kmt')`);
await db.exec(`INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ('${u2}', 'pengelola', 'kmt')`);
{
  const n = (await db.query(`SELECT count(*)::int AS n FROM v9.community_members WHERE user_id = '${u2}'`)).rows[0].n;
  assert.equal(n, 1, "INSERT dobel = do-nothing (semantik ON CONFLICT dipertahankan)");
  const [diArsip] = (await db.query(`SELECT peran FROM komunitas.anggota_komunitas_arsip WHERE user_id = '${u2}'`)).rows;
  assert.equal(diArsip.peran, "pengelola", "insert view → arsip");
  console.log("ok · tulis view + INSERT dobel do-nothing di kedua dunia");
}

// 3. Tulis langsung v9 → arsip; tulis langsung arsip → v9.
await db.exec(`INSERT INTO v9.community_user_follows (follower_id, followed_id) VALUES ('${u3}', '${u1}')`);
{
  const [d] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.ikuti_pengguna_arsip WHERE pengikut_id = '${u3}' AND diikuti_id = '${u1}'`)).rows;
  assert.equal(d.n, 1, "tulis v9 → arsip");
}
await db.exec(`INSERT INTO komunitas.favorit_profil_arsip (pemilik_id, target_id) VALUES ('${u3}', '${u2}')`);
{
  const [d] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_profile_favorites WHERE owner_id = '${u3}' AND target_id = '${u2}'`)).rows;
  assert.equal(d.n, 1, "tulis arsip → v9");
  const p = await paritasSemua();
  for (const [k, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah tulis langsung: ${k}`);
  console.log("ok · tulis v9/arsip langsung: cermin dua arah, paritas terjaga");
}

// 4. Toggle suka (pola forum.ts): DELETE RETURNING, INSERT bila kosong.
{
  const dihapus = (await db.query(`DELETE FROM komunitas.suka WHERE topik_id = '${topik}' AND pengguna_id = '${u1}' RETURNING id`)).rows;
  assert.equal(dihapus.length, 1, "toggle: baris terhapus (unlike)");
  const inserted = (await db.query(`INSERT INTO komunitas.suka (topik_id, pengguna_id)
    SELECT '${topik}'::uuid, '${u1}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.topik_id = '${topik}'::uuid AND existing.pengguna_id = '${u1}'::uuid)
    RETURNING id`)).rows;
  assert.equal(inserted.length, 1, "toggle: insert kembali (like)");
  const ulang = (await db.query(`INSERT INTO komunitas.suka (topik_id, pengguna_id)
    SELECT '${topik}'::uuid, '${u1}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM komunitas.suka AS existing WHERE existing.topik_id = '${topik}'::uuid AND existing.pengguna_id = '${u1}'::uuid)
    RETURNING id`)).rows;
  assert.equal(ulang.length, 0, "INSERT kedua = skip tanpa error (RETURNING kosong)");
  const p = await P.suka();
  assert.deepEqual(p.v, p.a, "paritas suka setelah toggle");
  console.log("ok · toggle suka identik pola lama; duplikat skip tanpa error");
}

// 5. Cascade paritas: hapus topik → suka hilang di kedua sisi; hapus user → ikutannya hilang.
{
  await db.exec(`DELETE FROM komunitas.topik WHERE id = '${topik}'`);
  const [sukaArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.suka_arsip WHERE topik_id = '${topik}' OR balasan_id = '${balasan}'`)).rows;
  const [sukaV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_likes WHERE topic_id = '${topik}' OR reply_id = '${balasan}'`)).rows;
  assert.equal(sukaArsip.n, 0, "suka topik+balasan terhapus (cascade) di arsip");
  assert.equal(sukaV9.n, 0, "suka topik+balasan terhapus (cascade) di v9");
  await db.exec(`DELETE FROM v9.user_accounts WHERE id = '${u3}'`);
  const [fArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.ikuti_pengguna_arsip WHERE pengikut_id = '${u3}' OR diikuti_id = '${u3}'`)).rows;
  const [fV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.community_user_follows WHERE follower_id = '${u3}' OR followed_id = '${u3}'`)).rows;
  assert.equal(fArsip.n, 0, "ikutan user terhapus (cascade) di arsip");
  assert.equal(fV9.n, 0, "ikutan user terhapus (cascade) di v9");
  console.log("ok · cascade paritas: topik & pengguna, kedua sisi bersih");
}

// 6. Paritas akhir + ledger.
{
  const p = await paritasSemua();
  for (const [k, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas akhir: ${k}`);
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0125_v9_community_social_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0125 tercatat");
  console.log("ok · paritas akhir 5 tabel + ledger");
}

await db.close();
console.log("test-social-dual-write: PASS — Tahap A+B lapisan sosial (5 tabel): view + cermin dua arah + do-nothing semantics");
