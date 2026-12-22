#!/usr/bin/env node
/**
 * test-forum-dual-write — paritas Tahap A+B migrasi ADR-008 untuk inti forum
 * (migrasi 0124: komunitas.topik → v9.forum_topics, komunitas.balasan →
 * v9.forum_replies) dengan pola pilot kategori: arsip rename TANPA DROP +
 * view kunci kolom lama + cermin DUA ARAH ber-guard.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill: baris legacy pra-migrasi identik di v9 (checksum baris penuh).
 *  2. Tulis lewat VIEW (INSERT dengan RETURNING id utuh, UPDATE ekspresi
 *     `jumlah_dilihat + 1`, DELETE) → v9 + arsip mengikuti.
 *  3. Tulis langsung v9 (Tahap C) → arsip mengikuti; tulis langsung arsip
 *     (skrip lama) → v9 mengikuti; tanpa rekursi/baris ganda.
 *  4. Penjaga moderasi 0069 TETAP HIDUP di jalur baru: moderator = penulis
 *     ditolak (via view maupun v9 langsung).
 *  5. Cascade paritas: hapus topik via view → topik + balasannya hilang di
 *     KEDUA sisi.
 *  6. Paritas akhir + ledger 0124.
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
for (const f of ["0067_community_forum.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}

// Fixture pra-migrasi (tabel legacy murni) — uji backfill.
const buatUser = async (email) => (await db.query(
  "INSERT INTO v9.user_accounts (email) VALUES ($1) RETURNING id",
  [email],
)).rows[0].id;
const penulis = await buatUser("penulis@example.test");
const moderator = await buatUser("moderator@example.test");
const kat = (await db.query(`SELECT id::text AS id FROM komunitas.kategori WHERE slug = 'budidaya-tanaman'`)).rows[0].id;
await db.exec(`
  INSERT INTO komunitas.topik (id, kategori_id, penulis_id, slug, judul, isi, jumlah_dilihat, jumlah_balasan, jenis)
  VALUES ('50000000-0000-4000-8000-000000000001', '${kat}', '${penulis}', 'topik-lama', 'Topik Lama', '<p>isi lama</p>', 3, 1, 'status');
  INSERT INTO komunitas.balasan (id, topik_id, penulis_id, isi)
  VALUES ('50000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', '${penulis}', '<p>balasan lama</p>');
`);
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}

const C_TOP = (t) => `md5(string_agg(id::text||'|'||kategori_id::text||'|'||penulis_id::text||'|'||slug||'|'||judul||'|'||isi||'|'||jumlah_dilihat||'|'||jumlah_balasan||'|'||status||'|'||dibuat_pada::text||'|'||diperbarui_pada::text||'|'||jenis||'|'||COALESCE(catatan_moderasi,'')||'|'||COALESCE(dimoderasi_oleh::text,''), ',' ORDER BY id))`;
const C_TOP_V9 = C_TOP("v").replace(/kategori_id/g, "category_id").replace(/penulis_id/g, "author_id").replace(/judul/g, "title").replace(/isi/g, "content").replace(/jumlah_dilihat/g, "view_count").replace(/jumlah_balasan/g, "reply_count").replace(/dibuat_pada/g, "created_at").replace(/diperbarui_pada/g, "updated_at").replace(/jenis/g, "kind").replace(/catatan_moderasi/g, "moderation_note").replace(/dimoderasi_oleh/g, "moderated_by");
const C_BAL = `md5(string_agg(id::text||'|'||topik_id::text||'|'||penulis_id::text||'|'||isi||'|'||status||'|'||dibuat_pada::text||'|'||COALESCE(catatan_moderasi,'')||'|'||COALESCE(dimoderasi_oleh::text,'')||'|'||COALESCE(diubah_pada::text,''), ',' ORDER BY id))`;
const C_BAL_V9 = C_BAL.replace(/topik_id/g, "topic_id").replace(/penulis_id/g, "author_id").replace(/isi/g, "content").replace(/dibuat_pada/g, "created_at").replace(/catatan_moderasi/g, "moderation_note").replace(/dimoderasi_oleh/g, "moderated_by").replace(/diubah_pada/g, "edited_at");

async function paritas() {
  const [topArsip] = (await db.query(`SELECT count(*)::int AS n, ${C_TOP("a")} AS cek FROM komunitas.topik_arsip a`)).rows;
  const [topV9] = (await db.query(`SELECT count(*)::int AS n, ${C_TOP_V9} AS cek FROM v9.forum_topics v`)).rows;
  const [balArsip] = (await db.query(`SELECT count(*)::int AS n, ${C_BAL} AS cek FROM komunitas.balasan_arsip`)).rows;
  const [balV9] = (await db.query(`SELECT count(*)::int AS n, ${C_BAL_V9} AS cek FROM v9.forum_replies v`)).rows;
  return { topArsip, topV9, balArsip, balV9 };
}

// 1. Backfill identik.
{
  const p = await paritas();
  assert.equal(p.topArsip.n, 1); assert.equal(p.balArsip.n, 1);
  assert.deepEqual(p.topV9, p.topArsip, "backfill topik identik (checksum baris penuh)");
  assert.deepEqual(p.balV9, p.balArsip, "backfill balasan identik");
  console.log("ok · backfill identik (topik + balasan, checksum baris penuh)");
}

// 2. Tulis via VIEW: INSERT dengan RETURNING id utuh.
const idBaru = (await db.query(`
  INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis)
  VALUES ($1, $2, 'topik-baru', 'Topik Baru', '<p>isi baru</p>', 'diskusi') RETURNING id
`, [kat, penulis])).rows[0].id;
assert.match(String(idBaru), /^[0-9a-f-]{36}$/, "RETURNING id lewat view utuh (bukan NULL)");
{
  const [diArsip] = (await db.query(`SELECT judul, jenis FROM komunitas.topik_arsip WHERE id = $1`, [idBaru])).rows;
  assert.deepEqual(diArsip, { judul: "Topik Baru", jenis: "diskusi" }, "insert view → arsip");
  console.log("ok · tulis view INSERT topik: RETURNING id utuh, v9 + arsip sinkron");
}

// 3. Tulis via VIEW: UPDATE ekspresi counter + INSERT balasan.
await db.exec(`UPDATE komunitas.topik SET jumlah_dilihat = jumlah_dilihat + 1, diperbarui_pada = now() WHERE id = '${idBaru}'`);
{
  const [diV9] = (await db.query(`SELECT view_count FROM v9.forum_topics WHERE id = $1`, [idBaru])).rows;
  assert.equal(diV9.view_count, 1, "ekspresi jumlah_dilihat + 1 terbawa ke v9");
}
const idBal = (await db.query(`
  INSERT INTO komunitas.balasan (topik_id, penulis_id, isi) VALUES ($1, $2, '<p>balasan baru</p>') RETURNING id
`, [idBaru, penulis])).rows[0].id;
assert.match(String(idBal), /^[0-9a-f-]{36}$/);
await db.exec(`UPDATE komunitas.topik SET jumlah_balasan = jumlah_balasan + 1 WHERE id = '${idBaru}'`);
{
  const [diArsip] = (await db.query(`SELECT jumlah_balasan FROM komunitas.topik_arsip WHERE id = $1`, [idBaru])).rows;
  assert.equal(diArsip.jumlah_balasan, 1, "counter balasan sinkron ke arsip");
  console.log("ok · tulis view UPDATE ekspresi + balasan: semua sinkron");
}

// 4. Tulis langsung v9 (Tahap C) + tulis langsung arsip (skrip lama), anti-loop.
await db.exec(`INSERT INTO v9.forum_topics (id, category_id, author_id, slug, title, content)
  VALUES ('50000000-0000-4000-8000-000000000003', '${kat}', '${penulis}', 'topik-v9', 'Langsung V9', '<p>x</p>')`);
{
  const [diArsip] = (await db.query(`SELECT judul FROM komunitas.topik_arsip WHERE id = '50000000-0000-4000-8000-000000000003'`)).rows;
  assert.equal(diArsip.judul, "Langsung V9", "tulis v9 → arsip");
}
await db.exec(`INSERT INTO komunitas.balasan_arsip (id, topik_id, penulis_id, isi)
  VALUES ('50000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000003', '${penulis}', '<p>via arsip</p>')`);
{
  const [diV9] = (await db.query(`SELECT content FROM v9.forum_replies WHERE id = '50000000-0000-4000-8000-000000000004'`)).rows;
  assert.equal(diV9.content, "<p>via arsip</p>", "tulis arsip → v9");
  const p = await paritas();
  assert.equal(p.topV9.n, p.topArsip.n, "jumlah topik stabil");
  assert.equal(p.balV9.n, p.balArsip.n, "jumlah balasan stabil");
  console.log("ok · tulis v9/arsip langsung: cermin dua arah tanpa rekursi/ganda");
}

// 5. Penjaga moderasi tetap hidup: moderator = penulis ditolak.
{
  let gagalView = false;
  try {
    await db.exec(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, dimoderasi_oleh)
      VALUES ('${kat}', '${moderator}', 'mod-sendiri', 'Judul', '<p>x</p>', '${moderator}')`);
  } catch { gagalView = true; }
  assert.ok(gagalView, "moderasi diri sendiri ditolak via view");
  let gagalV9 = false;
  try {
    await db.exec(`INSERT INTO v9.forum_replies (topic_id, author_id, content, moderated_by)
      VALUES ('50000000-0000-4000-8000-000000000003', '${moderator}', '<p>x</p>', '${moderator}')`);
  } catch { gagalV9 = true; }
  assert.ok(gagalV9, "moderasi diri sendiri ditolak langsung di v9");
  const p = await paritas();
  assert.equal(p.topV9.n, p.topArsip.n, "gagal guard tidak menyisakan baris");
  console.log("ok · penjaga moderasi 0069 hidup di jalur view dan v9");
}

// 6. Cascade paritas: hapus topik via view → topik + balasan hilang di kedua sisi.
await db.exec(`DELETE FROM komunitas.topik WHERE id = '${idBaru}'`);
{
  const [sisaTop] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_topics WHERE id = $1`, [idBaru])).rows;
  const [sisaBalV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_replies WHERE id = $1`, [idBal])).rows;
  const [sisaBalArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.balasan_arsip WHERE id = $1`, [idBal])).rows;
  assert.equal(sisaTop.n, 0, "topik terhapus di v9");
  assert.equal(sisaBalV9.n, 0, "balasan terhapus (cascade) di v9");
  assert.equal(sisaBalArsip.n, 0, "balasan terhapus (cascade) di arsip");
  console.log("ok · cascade paritas: hapus topik menghapus balasan di kedua sisi");
}

// 7. Paritas akhir + ledger.
{
  const p = await paritas();
  assert.deepEqual(p.topV9, p.topArsip, "paritas akhir topik");
  assert.deepEqual(p.balV9, p.balArsip, "paritas akhir balasan");
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0124_v9_forum_topics_replies_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0124 tercatat");
  console.log(`ok · paritas akhir + ledger (${p.topV9.n} topik, ${p.balV9.n} balasan di semua jalur)`);
}

await db.close();
console.log("test-forum-dual-write: PASS — Tahap A+B inti forum (topik+balasan): view + cermin dua arah + guard moderasi");
