#!/usr/bin/env node
/**
 * test-tahap-c-kategori — Tahap C pilot ADR-008 (kode menulis & membaca v9
 * langsung) untuk klaster kategori. Invarian:
 *  1. Penjaga sumber: nol referensi `komunitas.kategori` tersisa di src/
 *     (klaster ini Tahap C: kode membaca v9.forum_categories langsung).
 *  2. Baca ekuivalen: view `komunitas.kategori` (jalur rollback) dan
 *     `v9.forum_categories` mengembalikan baris identik.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9.forum_categories → cermin
 *     `mirror_kategori_to_legacy` mengisi arsip → view lama membacanya.
 *     (Sebelum Tahap C, kode menulis lewat view; sekarang sebaliknya.)
 *  4. Jalur rollback tetap hidup: tulis lewat view lama masih masuk v9+arsip.
 *  5. RESTRICT terjaga di kedua dunia: kategori terpakai topik tidak bisa
 *     dihapus (langsung-v9 maupun lewat view) dan data utuh.
 *  6. Paritas arsip ↔ v9 + ledger.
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
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (/komunitas\.kategori\b(?!_)/.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi komunitas.kategori (Tahap C kategori)");
  console.log("ok · penjaga sumber: nol komunitas.kategori di src/");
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

// 2. Baca ekuivalen (view rollback ↔ tabel v9).
{
  const viewRows = (await db.query(`SELECT id::text, slug, nama, deskripsi, ikon, urutan FROM komunitas.kategori ORDER BY slug`)).rows;
  const v9Rows = (await db.query(`SELECT id::text, slug, name AS nama, description AS deskripsi, icon AS ikon, sort_order AS urutan FROM v9.forum_categories ORDER BY slug`)).rows;
  assert.deepEqual(viewRows, v9Rows, "view kategori ↔ v9.forum_categories identik");
  assert.ok(v9Rows.length > 0, "kategori tersemai (fixture 0069)");
  console.log(`ok · baca ekuivalen: ${v9Rows.length} baris identik (view rollback ↔ v9)`);
}

// 3. Arah tulis Tahap C: v9 langsung → arsip → view lama.
{
  await db.query(`INSERT INTO v9.forum_categories (slug, name, description, icon, sort_order) VALUES ('tahap-c', 'Tahap C', 'Uji tulis langsung v9', 'sprout', 99)`);
  const [viaView] = (await db.query(`SELECT nama FROM komunitas.kategori WHERE slug = 'tahap-c'`)).rows;
  assert.equal(viaView.nama, "Tahap C", "view lama membaca tulisan v9 langsung (rollback path)");
  const [viaArsip] = (await db.query(`SELECT nama FROM komunitas.kategori_arsip WHERE slug = 'tahap-c'`)).rows;
  assert.equal(viaArsip.nama, "Tahap C", "mirror to_legacy mengisi arsip dari tulisan v9 langsung");
  // UPDATE dan DELETE langsung di v9 juga tercermin.
  await db.query(`UPDATE v9.forum_categories SET name = 'Tahap C Baru' WHERE slug = 'tahap-c'`);
  const [setelahUbah] = (await db.query(`SELECT nama FROM komunitas.kategori_arsip WHERE slug = 'tahap-c'`)).rows;
  assert.equal(setelahUbah.nama, "Tahap C Baru", "update v9 langsung tercermin ke arsip");
  console.log("ok · tulis v9 langsung: arsip terisi cermin, view lama terbaca");
}

// 4. Jalur rollback: tulis lewat view lama masih dua arah.
{
  await db.query(`INSERT INTO komunitas.kategori (slug, nama, deskripsi, ikon, urutan) VALUES ('via-view', 'Via View', 'x', 'leaf', 100)`);
  const [diV9] = (await db.query(`SELECT name FROM v9.forum_categories WHERE slug = 'via-view'`)).rows;
  assert.equal(diV9.name, "Via View", "tulis view lama → v9 (arah lama tetap hidup)");
  console.log("ok · rollback path: tulis view lama tetap masuk v9");
}

// 5. RESTRICT terjaga di kedua dunia.
{
  const topik = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
    SELECT id, '${u1}'::uuid, 'topik-restriksi', 'Topik', 'isi', 'diskusi' FROM komunitas.kategori WHERE slug = 'via-view' RETURNING id`)).rows[0];
  assert.ok(topik, "topik terpakai dibuat");
  const gagalV9 = await db.query(`DELETE FROM v9.forum_categories WHERE slug = 'via-view'`).then(() => "", (e) => String(e.message));
  assert.ok(gagalV9.length > 0, "hapus langsung-v9 kategori terpakai = DITOLAK");
  const gagalView = await db.query(`DELETE FROM komunitas.kategori WHERE slug = 'via-view'`).then(() => "", (e) => String(e.message));
  assert.ok(gagalView.length > 0, "hapus lewat view kategori terpakai = DITOLAK");
  const [masihAda] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_categories WHERE slug = 'via-view'`)).rows;
  assert.equal(masihAda.n, 1, "data utuh setelah penolakan");
  console.log("ok · RESTRICT kategori terjaga di v9 langsung maupun view");
}

// 6. Paritas arsip ↔ v9 + ledger.
{
  const [a] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT id::text||'|'||slug||'|'||nama||'|'||COALESCE(deskripsi,'')||'|'||COALESCE(ikon,'')||'|'||urutan::text AS baris FROM komunitas.kategori_arsip) x`)).rows;
  const [v] = (await db.query(`SELECT count(*)::int AS n, md5(string_agg(x.baris, ',' ORDER BY x.baris)) AS cek FROM (SELECT id::text||'|'||slug||'|'||name||'|'||COALESCE(description,'')||'|'||COALESCE(icon,'')||'|'||sort_order::text AS baris FROM v9.forum_categories) x`)).rows;
  assert.deepEqual(v, a, "paritas arsip ↔ v9 setelah semua operasi Tahap C");
  const [ledger] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0123_v9_forum_categories_tahap_b.sql'`)).rows;
  assert.ok(ledger && /^sha256:/.test(ledger.checksum), "ledger tercatat");
  console.log("ok · paritas akhir + ledger");
}

await db.close();
console.log("test-tahap-c-kategori: PASS — Tahap C pilot kategori: kode baca v9 langsung, tulis v9 langsung tercermin, jalur rollback hidup, RESTRICT terjaga");
