#!/usr/bin/env node
/**
 * test-mobile-dual-write — paritas DUAL-WRITE Tahap B migrasi ADR-008
 * (pilot kategori, migrasi 0123): alih baca via VIEW `komunitas.kategori`
 * (kunci kolom lama) di atas v9.forum_categories + cermin DUA ARAH.
 *
 * Invarian yang diuji (data sama):
 *  1. Setelah Tahap B: isi v9 = isi kategori_arsip = isi view (jumlah + checksum).
 *  2. Tulis lewat VIEW (INSERT/UPDATE/DELETE) → v9 + arsip mengikuti.
 *  3. Tulis langsung ke v9 (jalur Tahap C) → arsip mengikuti.
 *  4. Tulis langsung ke arsip (skrip lama) → v9 mengikuti (guard anti-lingkaran
 *     terbukti: operasi selesai tanpa rekursi, jumlah baris stabil).
 *  5. RESTRICT terjaga: kategori yang dirujuk topik TIDAK bisa dihapus
 *     (kesalahan diteruskan, kedua sisi tetap utuh).
 *  6. Ledger self-registration 0123 tercatat.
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
  CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
  CREATE TABLE v9.community_interests (email text);
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
await db.exec(read("../db/migrations/0067_community_forum.sql"));
await db.exec(`
  INSERT INTO komunitas.kategori (id, slug, nama, deskripsi, ikon, urutan) VALUES
    ('10000000-0000-4000-8000-000000000001', 'umum', 'Umum', 'Diskusi umum', 'chat', 1),
    ('10000000-0000-4000-8000-000000000002', 'pertanian', 'Pertanian', NULL, NULL, 2);
`);
await db.exec(read("../db/migrations/0122_v9_forum_categories_compat.sql"));
await db.exec(read("../db/migrations/0123_v9_forum_categories_tahap_b.sql"));

async function paritas() {
  const [arsip] = (await db.query(`
    SELECT count(*)::int AS n, md5(string_agg(id::text || '|' || slug || '|' || nama, ',' ORDER BY id)) AS cek
    FROM komunitas.kategori_arsip
  `)).rows;
  const [v9] = (await db.query(`
    SELECT count(*)::int AS n, md5(string_agg(id::text || '|' || slug || '|' || name, ',' ORDER BY id)) AS cek
    FROM v9.forum_categories
  `)).rows;
  const [view] = (await db.query(`
    SELECT count(*)::int AS n, md5(string_agg(id::text || '|' || slug || '|' || nama, ',' ORDER BY id)) AS cek
    FROM komunitas.kategori
  `)).rows;
  return { arsip, v9, view };
}

// 1. Paritas awal: v9 = arsip = view.
{
  const { arsip, v9, view } = await paritas();
  assert.equal(arsip.n, 7, "7 baris (5 semai 0067 + 2 uji)");
  assert.deepEqual(v9, arsip, "v9 identik dengan arsip");
  assert.deepEqual(view, v9, "view membaca v9 dengan kunci kolom lama");
  console.log("ok · paritas awal: v9 = kategori_arsip = view (7 baris)");
}

// 2. Tulis lewat VIEW — INSERT.
await db.exec(`INSERT INTO komunitas.kategori (slug, nama, urutan) VALUES ('kuliner', 'Kuliner', 6)`);
{
  const [diV9] = (await db.query(`SELECT name, sort_order FROM v9.forum_categories WHERE slug = 'kuliner'`)).rows;
  assert.deepEqual(diV9, { name: "Kuliner", sort_order: 6 }, "insert view → v9");
  const [diArsip] = (await db.query(`SELECT nama, urutan FROM komunitas.kategori_arsip WHERE slug = 'kuliner'`)).rows;
  assert.deepEqual(diArsip, { nama: "Kuliner", urutan: 6 }, "insert view → arsip (cermin v9→arsip)");
  console.log("ok · tulis view INSERT: v9 + arsip mengikuti");
}

// 3. Tulis lewat VIEW — UPDATE + DELETE.
await db.exec(`UPDATE komunitas.kategori SET nama = 'Kuliner & Jajanan', urutan = 8 WHERE slug = 'kuliner'`);
{
  const [diV9] = (await db.query(`SELECT name, sort_order FROM v9.forum_categories WHERE slug = 'kuliner'`)).rows;
  assert.deepEqual(diV9, { name: "Kuliner & Jajanan", sort_order: 8 }, "update view → v9");
  const [diArsip] = (await db.query(`SELECT nama, urutan FROM komunitas.kategori_arsip WHERE slug = 'kuliner'`)).rows;
  assert.deepEqual(diArsip, { nama: "Kuliner & Jajanan", urutan: 8 }, "update view → arsip");
  console.log("ok · tulis view UPDATE: v9 + arsip mengikuti");
}

// 4. Tulis langsung ke v9 (jalur Tahap C) → arsip mengikuti.
await db.exec(`INSERT INTO v9.forum_categories (id, slug, name, sort_order) VALUES ('30000000-0000-4000-8000-000000000009', 'perikanan', 'Perikanan', 9)`);
await db.exec(`UPDATE v9.forum_categories SET name = 'Perikanan & Tambak' WHERE id = '30000000-0000-4000-8000-000000000009'`);
{
  const [diArsip] = (await db.query(`SELECT nama FROM komunitas.kategori_arsip WHERE id = '30000000-0000-4000-8000-000000000009'`)).rows;
  assert.equal(diArsip.nama, "Perikanan & Tambak", "tulis v9 → arsip (cermin dua arah)");
  console.log("ok · tulis v9 langsung: arsip mengikuti (siap Tahap C)");
}

// 5. Tulis langsung ke arsip (skrip lama) → v9 mengikuti; guard anti-lingkaran.
await db.exec(`INSERT INTO komunitas.kategori_arsip (id, slug, nama) VALUES ('30000000-0000-4000-8000-000000000010', 'peternakan', 'Peternakan')`);
{
  const [diV9] = (await db.query(`SELECT name FROM v9.forum_categories WHERE id = '30000000-0000-4000-8000-000000000010'`)).rows;
  assert.equal(diV9.name, "Peternakan", "tulis arsip → v9");
  const n = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_categories`)).rows[0].n;
  const nArsip = (await db.query(`SELECT count(*)::int AS n FROM komunitas.kategori_arsip`)).rows[0].n;
  assert.equal(n, nArsip, "guard anti-lingkaran: jumlah stabil, tanpa baris ganda");
  console.log("ok · tulis arsip langsung: v9 mengikuti, tanpa rekursi/ganda");
}

// 6. DELETE lewat view → terhapus di kedua sisi.
await db.exec(`DELETE FROM komunitas.kategori WHERE slug = 'kuliner'`);
{
  const [sisa] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_categories WHERE slug = 'kuliner'`)).rows;
  const [sisaArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.kategori_arsip WHERE slug = 'kuliner'`)).rows;
  assert.equal(sisa.n, 0, "hapus view → v9");
  assert.equal(sisaArsip.n, 0, "hapus view → arsip");
  console.log("ok · tulis view DELETE: terhapus di v9 + arsip");
}

// 7. RESTRICT terjaga: kategori yang dirujuk topik tidak bisa dihapus.
{
  const penulis = (await db.query(`INSERT INTO v9.user_accounts (email) VALUES ('penulis@example.test') RETURNING id`)).rows[0].id;
  await db.exec(`INSERT INTO komunitas.topik (id, kategori_id, penulis_id, slug, judul, isi)
    VALUES ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '${penulis}', 'topik-uji', 'Judul Uji', 'Isi uji')`);
  let gagal = false;
  try {
    await db.exec(`DELETE FROM komunitas.kategori WHERE id = '10000000-0000-4000-8000-000000000002'`);
  } catch { gagal = true; }
  assert.ok(gagal, "menghapus kategori yang dipakai topik harus GAGAL");
  const [masih] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_categories WHERE id = '10000000-0000-4000-8000-000000000002'`)).rows;
  const [masihArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.kategori_arsip WHERE id = '10000000-0000-4000-8000-000000000002'`)).rows;
  assert.equal(masih.n, 1, "v9 tetap utuh setelah percobaan hapus gagal");
  assert.equal(masihArsip.n, 1, "arsip tetap utuh setelah percobaan hapus gagal");
  console.log("ok · RESTRICT terjaga: hapus kategori terpakai gagal, data utuh");
}

// 8. Paritas akhir + ledger.
{
  const { arsip, v9, view } = await paritas();
  assert.deepEqual(v9, arsip, "paritas akhir v9 = arsip");
  assert.deepEqual(view, v9, "paritas akhir view = v9");
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0123_v9_forum_categories_tahap_b.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0123 tercatat");
  console.log(`ok · paritas akhir + ledger (data sama: ${v9.n} baris di semua jalur baca)`);
}

await db.close();
console.log("test-mobile-dual-write: PASS — Tahap B pilot (kategori): view baca + cermin dua arah + RESTRICT");
