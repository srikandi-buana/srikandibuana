#!/usr/bin/env node
/**
 * test-tahap-c-sosial — Tahap C klaster sosial ADR-008 (kode menulis & membaca
 * v9 langsung) untuk 5 tabel: anggota_komunitas, ikuti_kategori, ikuti_pengguna,
 * favorit_profil, suka. Invarian:
 *  1. Penjaga sumber: nol referensi 5 tabel legacy di src/ (sisa sah: *_arsip).
 *  2. Baca ekuivalen: view rollback ↔ tabel v9 identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9 (forum_likes, community_*)
 *     → cermin to_legacy mengisi arsip → view lama membacanya.
 *  4. Jalur rollback tetap hidup: tulis lewat view lama masih masuk v9+arsip.
 *  5. Semantik do-nothing terjaga di jalur v9: ikuti dua kali = satu baris
 *     (pola WHERE NOT EXISTS kode, bukan ON CONFLICT).
 *  6. RESTRICT/cascade terjaga: hapus topik menghapus sukanya (cascade),
 *     data pembanding utuh.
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
  const pola = /komunitas\.(suka|ikuti_kategori|ikuti_pengguna|favorit_profil|anggota_komunitas)\b(?!_)/;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (pola.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi 5 tabel komunitas sosial (Tahap C sosial)");
  console.log("ok · penjaga sumber: nol komunitas.{suka,ikuti_*,favorit_profil,anggota_komunitas} di src/");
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
const u2 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u2@tahapc.test') RETURNING id")).rows[0].id;
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql", "0129_v9_messages_rest_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}

// 2. Baca ekuivalen (view rollback ↔ tabel v9) — fixture via view lama.
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ($1::uuid, 'anggota', 'kmt'), ($2::uuid, 'moderator', 'kmt')`, [u1, u2]);
  await db.query(`INSERT INTO komunitas.ikuti_kategori (user_id, kategori_id) VALUES ($1::uuid, $2::uuid)`, [u1, kat]);
  await db.query(`INSERT INTO komunitas.ikuti_pengguna (pengikut_id, diikuti_id) VALUES ($1::uuid, $2::uuid)`, [u1, u2]);
  await db.query(`INSERT INTO komunitas.favorit_profil (pemilik_id, target_id) VALUES ($1::uuid, $2::uuid)`, [u1, u2]);
  const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ($1::uuid, $2::uuid, 'fixture-sosial', 'Fixture Sosial', 'isi', 'diskusi') RETURNING id`, [kat, u1])).rows[0].id;
  await db.query(`INSERT INTO komunitas.suka (topik_id, pengguna_id) VALUES ($1::uuid, $2::uuid)`, [topik, u2]);
  const cek = async (viewSql, v9Sql, label) => {
    const v = (await db.query(viewSql)).rows;
    const t = (await db.query(v9Sql)).rows;
    assert.deepEqual(v, t, `${label} view ↔ v9 identik`);
    return t.length;
  };
  const n = 0
    + await cek(`SELECT user_id::text, peran, sumber FROM komunitas.anggota_komunitas ORDER BY user_id`,
        `SELECT user_id::text, role AS peran, source AS sumber FROM v9.community_members ORDER BY user_id`, "anggota_komunitas")
    + await cek(`SELECT user_id::text, kategori_id::text FROM komunitas.ikuti_kategori`,
        `SELECT user_id::text, category_id::text AS kategori_id FROM v9.community_category_follows`, "ikuti_kategori")
    + await cek(`SELECT pengikut_id::text, diikuti_id::text FROM komunitas.ikuti_pengguna`,
        `SELECT follower_id::text AS pengikut_id, followed_id::text AS diikuti_id FROM v9.community_user_follows`, "ikuti_pengguna")
    + await cek(`SELECT pemilik_id::text, target_id::text FROM komunitas.favorit_profil`,
        `SELECT owner_id::text AS pemilik_id, target_id::text FROM v9.community_profile_favorites`, "favorit_profil")
    + await cek(`SELECT topik_id::text, pengguna_id::text FROM komunitas.suka`,
        `SELECT topic_id::text AS topik_id, user_id::text AS pengguna_id FROM v9.forum_likes`, "suka");
  assert.ok(n >= 6, "fixture sosial tersemai lewat view lama (from_legacy)");
  console.log(`ok · baca ekuivalen: ${n} baris identik di 5 tabel (view rollback ↔ v9)`);
}

// 3. Arah tulis Tahap C: v9 langsung → arsip → view lama.
{
  const topik = (await db.query(`SELECT id FROM v9.forum_topics WHERE slug = 'fixture-sosial'`)).rows[0].id;
  await db.query(`INSERT INTO v9.forum_likes (topic_id, user_id) VALUES ($1::uuid, $2::uuid)`, [topik, u1]);
  const [viaView] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.suka WHERE topik_id = $1::uuid`, [topik])).rows;
  assert.equal(viaView.n, 2, "view suka lama membaca tulisan v9 langsung");
  const [viaArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.suka_arsip WHERE topik_id = $1::uuid`, [topik])).rows;
  assert.equal(viaArsip.n, 2, "mirror to_legacy mengisi arsip suka dari tulisan v9 langsung");
  await db.query(`INSERT INTO v9.community_user_follows (follower_id, followed_id) VALUES ($1::uuid, $2::uuid)`, [u2, u1]);
  const [fView] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.ikuti_pengguna WHERE pengikut_id = $1::uuid`, [u2])).rows;
  assert.equal(fView.n, 1, "view ikuti_pengguna lama membaca tulisan v9 langsung");
  console.log("ok · tulis v9 langsung → arsip → view lama membaca (suka + ikuti)");
}

// 4. Jalur rollback: tulis lewat view lama tetap masuk v9 + arsip.
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  const u3 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u3@tahapc.test') RETURNING id")).rows[0].id;
  await db.query(`INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ($1::uuid, 'anggota', 'kmt')`, [u3]);
  const [diV9] = (await db.query(`SELECT role FROM v9.community_members WHERE user_id = $1::uuid`, [u3])).rows;
  assert.equal(diV9.role, "anggota", "tulis view lama masuk v9 (from_legacy)");
  await db.query(`INSERT INTO komunitas.ikuti_kategori (user_id, kategori_id) VALUES ($1::uuid, $2::uuid)`, [u3, kat]);
  const [diArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.ikuti_kategori_arsip WHERE user_id = $1::uuid`, [u3])).rows;
  assert.equal(diArsip.n, 1, "tulis view lama tercermin ke arsip");
  console.log("ok · jalur rollback hidup: tulis view lama → v9 + arsip");
}

// 5. Semantik do-nothing di jalur v9 (pola WHERE NOT EXISTS kode).
{
  const topik = (await db.query(`SELECT id FROM v9.forum_topics WHERE slug = 'fixture-sosial'`)).rows[0].id;
  const u2 = (await db.query(`SELECT id FROM v9.user_accounts WHERE email = 'u2@tahapc.test'`)).rows[0].id;
  const before = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_likes WHERE topic_id = $1::uuid AND user_id = $2::uuid`, [topik, u2])).rows[0].n;
  await db.query(`INSERT INTO v9.forum_likes (topic_id, user_id) SELECT $1::uuid, $2::uuid WHERE NOT EXISTS (SELECT 1 FROM v9.forum_likes WHERE topic_id = $1::uuid AND user_id = $2::uuid)`, [topik, u2]);
  const after = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_likes WHERE topic_id = $1::uuid AND user_id = $2::uuid`, [topik, u2])).rows[0].n;
  assert.equal(after, before, "ikuti/suka dobel tetap satu baris (WHERE NOT EXISTS do-nothing)");
  console.log("ok · semantik do-nothing terjaga di jalur v9");
}

// 6. Cascade: hapus topik menghapus sukanya; data pembanding utuh.
{
  const topik = (await db.query(`SELECT id FROM v9.forum_topics WHERE slug = 'fixture-sosial'`)).rows[0].id;
  await db.query(`DELETE FROM v9.forum_topics WHERE id = $1::uuid`, [topik]);
  const sisaSuka = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_likes WHERE topic_id = $1::uuid`, [topik])).rows[0].n;
  assert.equal(sisaSuka, 0, "cascade hapus topik → suka di jalur v9");
  const sisaView = (await db.query(`SELECT count(*)::int AS n FROM komunitas.suka`)).rows[0].n;
  assert.equal(sisaView, 0, "view lama ikut bersih (cermin dua arah)");
  const ikutiUtuh = (await db.query(`SELECT count(*)::int AS n FROM v9.community_user_follows`)).rows[0].n;
  assert.ok(ikutiUtuh > 0, "data ikuti utuh setelah cascade");
  console.log("ok · cascade hapus topik → suka bersih di kedua dunia, data lain utuh");
}

// 7. Paritas arsip ↔ v9 + ledger.
{
  for (const [arsip, v9t, on, vkey, akey] of [
    ["anggota_komunitas_arsip", "community_members", "a.user_id = v.user_id", "v.user_id", "a.user_id"],
    ["ikuti_kategori_arsip", "community_category_follows", "a.user_id = v.user_id AND a.kategori_id = v.category_id", "v.user_id", "a.user_id"],
    ["ikuti_pengguna_arsip", "community_user_follows", "a.pengikut_id = v.follower_id AND a.diikuti_id = v.followed_id", "v.follower_id", "a.pengikut_id"],
    ["favorit_profil_arsip", "community_profile_favorites", "a.pemilik_id = v.owner_id AND a.target_id = v.target_id", "v.owner_id", "a.pemilik_id"],
    ["suka_arsip", "forum_likes", "a.id = v.id", "v.id", "a.id"],
  ]) {
    const n = (await db.query(`SELECT count(*)::int AS n FROM v9.${v9t} v FULL JOIN komunitas.${arsip} a ON ${on} WHERE ${vkey} IS NULL OR ${akey} IS NULL`)).rows[0].n;
    assert.equal(n, 0, `paritas ${arsip} ↔ v9.${v9t}`);
  }
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name LIKE '0125%'`)).rows[0].n;
  assert.ok(ledger > 0, "ledger mencatat migrasi 0125");
  console.log("ok · paritas 5 tabel arsip ↔ v9 + ledger");
}

console.log("PASS test-tahap-c-sosial — Tahap C klaster sosial: kode baca+tulis v9 langsung, jalur rollback hidup, do-nothing & cascade terjaga");
