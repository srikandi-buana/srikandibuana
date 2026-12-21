#!/usr/bin/env node
/**
 * test-mobile-dual-read — paritas DUAL-READ Tahap A migrasi ADR-008
 * (V10 Fase 5, V10_MOBILE_MIGRATION.md §4), pilot 0122:
 * komunitas.kategori (legacy, sumber tulis) vs v9.forum_categories (target).
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill: baris legacy yang ada SEBELUM migrasi ikut terekam di v9
 *     (jumlah + checksum kolom identik).
 *  2. Cermin satu arah: INSERT/UPDATE/DELETE pada legacy langsung terbaca
 *     identik di v9 (tidak ada jendela data menyusut antar jalur baca).
 *  3. Setelah semua operasi: kedua jalur baca tetap identik.
 *  4. Ledger self-registration 0122 tercatat.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const db = new PGlite();

// Orang tua minimal (pola test-pesan): FK 0067 menunjuk v9.user_accounts;
// ledger dibutuhkan 0122; role v9_app untuk GRANT di dalam migrasi.
await db.exec(`
  CREATE SCHEMA IF NOT EXISTS v9;
  CREATE SCHEMA IF NOT EXISTS komunitas;
  CREATE ROLE v9_app;
  CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text);
  CREATE TABLE v9.community_interests (email text);
  CREATE TABLE v9.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL);
`);
await db.exec(read("../db/migrations/0067_community_forum.sql"));
// Baris legacy SEBELUM migrasi — uji backfill.
await db.exec(`
  INSERT INTO komunitas.kategori (id, slug, nama, deskripsi, ikon, urutan) VALUES
    ('10000000-0000-4000-8000-000000000001', 'umum', 'Umum', 'Diskusi umum', 'chat', 1),
    ('10000000-0000-4000-8000-000000000002', 'pertanian', 'Pertanian', NULL, NULL, 2);
`);
await db.exec(read("../db/migrations/0122_v9_forum_categories_compat.sql"));

async function paritas() {
  const [legacy] = (await db.query(`
    SELECT count(*)::int AS n, md5(string_agg(id::text || '|' || slug || '|' || nama, ',' ORDER BY id)) AS cek
    FROM komunitas.kategori
  `)).rows;
  const [v9] = (await db.query(`
    SELECT count(*)::int AS n, md5(string_agg(id::text || '|' || slug || '|' || name, ',' ORDER BY id)) AS cek
    FROM v9.forum_categories
  `)).rows;
  return { legacy, v9 };
}

// 1. Backfill: data pra-migrasi (5 semai 0067 + 2 uji = 7) identik di kedua jalur.
{
  const { legacy, v9 } = await paritas();
  assert.equal(legacy.n, 7, "tujuh baris legacy pra-migrasi (5 semai 0067 + 2 uji)");
  assert.deepEqual(v9, legacy, "backfill: v9 identik dengan legacy (jumlah + checksum)");
  console.log("ok · backfill identik (7 baris, checksum sama)");
}

// 2. Cermin INSERT.
await db.exec(`
  INSERT INTO komunitas.kategori (id, slug, nama, urutan)
  VALUES ('10000000-0000-4000-8000-000000000003', 'usaha', 'Unit Usaha', 3)
`);
{
  const [row] = (await db.query(`SELECT slug, name FROM v9.forum_categories WHERE id = '10000000-0000-4000-8000-000000000003'`)).rows;
  assert.deepEqual(row, { slug: "usaha", name: "Unit Usaha" });
  console.log("ok · cermin INSERT: baris baru legacy langsung ada di v9");
}

// 3. Cermin UPDATE.
await db.exec(`UPDATE komunitas.kategori SET nama = 'Usaha & Koperasi', urutan = 9 WHERE id = '10000000-0000-4000-8000-000000000003'`);
{
  const [row] = (await db.query(`SELECT name, sort_order FROM v9.forum_categories WHERE id = '10000000-0000-4000-8000-000000000003'`)).rows;
  assert.deepEqual(row, { name: "Usaha & Koperasi", sort_order: 9 });
  console.log("ok · cermin UPDATE: perubahan legacy terbaca identik di v9");
}

// 4. Cermin DELETE.
await db.exec(`DELETE FROM komunitas.kategori WHERE id = '10000000-0000-4000-8000-000000000001'`);
{
  const [row] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_categories WHERE id = '10000000-0000-4000-8000-000000000001'`)).rows;
  assert.equal(row.n, 0, "hapus legacy ikut terhapus di v9");
  console.log("ok · cermin DELETE: penghapusan legacy tercermin di v9");
}

// 5. Paritas akhir: kedua jalur baca tetap identik (7 + 1 insert − 1 delete = 7).
{
  const { legacy, v9 } = await paritas();
  assert.deepEqual(v9, legacy, "paritas akhir: data sama antara jalur legacy dan v9");
  assert.equal(legacy.n, 7);
  console.log("ok · paritas akhir: dual-read data sama (7 baris, checksum identik)");
}

// 6. Ledger self-registration.
{
  const [row] = (await db.query(`SELECT name, checksum FROM v9.schema_migrations WHERE name = '0122_v9_forum_categories_compat.sql'`)).rows;
  assert.ok(row, "0122 tercatat di ledger (self-registration)");
  assert.match(row.checksum, /^sha256:/);
  console.log("ok · ledger self-registration 0122 tercatat");
}

await db.close();
console.log("test-mobile-dual-read: PASS — Tahap A pilot (kategori): backfill + cermin satu arah + paritas dual-read");
