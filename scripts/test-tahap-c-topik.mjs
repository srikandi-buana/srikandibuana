#!/usr/bin/env node
/**
 * test-tahap-c-topik — Tahap C klaster topik+balasan ADR-008 (kode menulis &
 * membaca v9 langsung). Invarian:
 *  1. Penjaga sumber: nol referensi `komunitas.topik`/`komunitas.balasan`
 *     tersisa di src/ (sisa sah: nama kunci advisory lock 'komunitas.topik:'
 *     dan arsip topik_arsip/balasan_arsip).
 *  2. Baca ekuivalen: view `komunitas.topik`/`komunitas.balasan` (jalur
 *     rollback) dan tabel v9 mengembalikan baris identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9.forum_topics/v9.forum_replies
 *     (RETURNING id utuh) → cermin `mirror_forum_{topic,reply}_to_legacy`
 *     mengisi arsip → view lama membacanya.
 *  4. Jalur rollback tetap hidup: tulis lewat view lama masih masuk v9+arsip
 *     (INSTEAD OF + from_legacy).
 *  5. Guard moderasi hidup di jalur v9: moderated_by ≠ author_id (penulis
 *     tidak boleh memoderasi kontennya sendiri) — ditolak trigger sebelum
 *     menyentuh data, untuk topik maupun balasan.
 *  6. RESTRICT kategori terjaga: kategori yang dipakai topik tidak bisa
 *     dihapus, di kedua dunia (langsung-v9 maupun lewat view).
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
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (/komunitas\.(topik|balasan)\b(?!_)/.test(line)
        && !line.includes("'komunitas.topik:'") && !line.includes("'komunitas.balasan:'")) {
        sisa.push(`${f}:${i + 1}`);
      }
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi komunitas.topik/balasan (Tahap C topik+balasan)");
  console.log("ok · penjaga sumber: nol komunitas.topik/balasan di src/");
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

// 2. Baca ekuivalen (view rollback ↔ tabel v9) — dengan fixture yang di-seed
//    lewat view lama (sekaligus membuktikan from_legacy masih hidup).
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ($1::uuid, $2::uuid, 'fixture-topik', 'Fixture Topik', 'isi fixture', 'diskusi')`, [kat, u1]);
  await db.query(`INSERT INTO komunitas.balasan (topik_id, penulis_id, isi) SELECT id, $1::uuid, 'isi balasan fixture' FROM komunitas.topik WHERE slug = 'fixture-topik'`, [u1]);
  const topikView = (await db.query(`SELECT id::text, kategori_id::text, penulis_id::text, slug, judul, isi, jenis, status, jumlah_dilihat, jumlah_balasan FROM komunitas.topik ORDER BY slug`)).rows;
  const topikV9 = (await db.query(`SELECT id::text, category_id::text AS kategori_id, author_id::text AS penulis_id, slug, title AS judul, content AS isi, kind AS jenis, status, view_count AS jumlah_dilihat, reply_count AS jumlah_balasan FROM v9.forum_topics ORDER BY slug`)).rows;
  assert.deepEqual(topikView, topikV9, "view topik ↔ v9.forum_topics identik");
  assert.ok(topikV9.length > 0, "topik tersemai (fixture 0069)");
  const balasanView = (await db.query(`SELECT id::text, topik_id::text, penulis_id::text, isi, status FROM komunitas.balasan ORDER BY dibuat_pada`)).rows;
  const balasanV9 = (await db.query(`SELECT id::text, topic_id::text AS topik_id, author_id::text AS penulis_id, content AS isi, status FROM v9.forum_replies ORDER BY created_at`)).rows;
  assert.deepEqual(balasanView, balasanV9, "view balasan ↔ v9.forum_replies identik");
  console.log(`ok · baca ekuivalen: ${topikV9.length} topik + ${balasanV9.length} balasan identik (view rollback ↔ v9)`);
}

// 3. Arah tulis Tahap C: v9 langsung (RETURNING id utuh) → arsip → view lama.
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  const t = (await db.query(`INSERT INTO v9.forum_topics (category_id, author_id, slug, title, content, kind) VALUES ($1, $2, 'tahap-c-topik', 'Tahap C Topik', 'Tulis langsung v9', 'diskusi') RETURNING id`, [kat, u1])).rows[0];
  assert.ok(t.id, "RETURNING id utuh pada INSERT v9 langsung");
  const [viaView] = (await db.query(`SELECT judul FROM komunitas.topik WHERE slug = 'tahap-c-topik'`)).rows;
  assert.equal(viaView.judul, "Tahap C Topik", "view lama membaca tulisan v9 langsung (rollback path)");
  const [viaArsip] = (await db.query(`SELECT judul FROM komunitas.topik_arsip WHERE slug = 'tahap-c-topik'`)).rows;
  assert.equal(viaArsip.judul, "Tahap C Topik", "mirror to_legacy mengisi arsip dari tulisan v9 langsung");
  const b = (await db.query(`INSERT INTO v9.forum_replies (topic_id, author_id, content) VALUES ($1, $2, 'Balasan Tahap C') RETURNING id`, [t.id, u1])).rows[0];
  assert.ok(b.id, "RETURNING id utuh pada INSERT balasan v9 langsung");
  const [bViaView] = (await db.query(`SELECT isi FROM komunitas.balasan WHERE id = $1::uuid`, [b.id])).rows;
  assert.equal(bViaView.isi, "Balasan Tahap C", "view balasan lama membaca tulisan v9 langsung");
  console.log("ok · tulis v9 langsung (RETURNING id utuh) → arsip → view lama membaca");
}

// 4. Jalur rollback: tulis lewat view lama tetap masuk v9 + arsip.
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ($1::uuid, $2::uuid, 'rollback-topik', 'Rollback Topik', 'Tulis lewat view', 'diskusi')`, [kat, u1]);
  const [diV9] = (await db.query(`SELECT title FROM v9.forum_topics WHERE slug = 'rollback-topik'`)).rows;
  assert.equal(diV9.title, "Rollback Topik", "tulis view lama masuk v9 (from_legacy)");
  const [diArsip] = (await db.query(`SELECT judul FROM komunitas.topik_arsip WHERE slug = 'rollback-topik'`)).rows;
  assert.equal(diArsip.judul, "Rollback Topik", "tulis view lama tercermin ke arsip");
  console.log("ok · jalur rollback hidup: tulis view lama → v9 + arsip");
}

// 5. Guard moderasi di jalur v9: penulis ≠ moderator.
{
  const topikId = (await db.query(`SELECT id FROM v9.forum_topics WHERE slug = 'tahap-c-topik'`)).rows[0].id;
  const authorId = (await db.query(`SELECT author_id FROM v9.forum_topics WHERE id = $1::uuid`, [topikId])).rows[0].author_id;
  await assert.rejects(
    () => db.query(`UPDATE v9.forum_topics SET moderation_note = 'swa', moderated_by = $2::uuid WHERE id = $1::uuid`, [topikId, authorId]),
    /moderasi|moderator|moderated/i,
    "guard menolak penulis memoderasi topiknya sendiri (jalur v9)",
  );
  const replyId = (await db.query(`SELECT id FROM v9.forum_replies WHERE topic_id = $1::uuid`, [topikId])).rows[0].id;
  await assert.rejects(
    () => db.query(`UPDATE v9.forum_replies SET moderation_note = 'swa', moderated_by = $2::uuid WHERE id = $1::uuid`, [replyId, authorId]),
    /moderasi|moderator|moderated/i,
    "guard menolak penulis memoderasi balasannya sendiri (jalur v9)",
  );
  const utuh = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_topics WHERE moderation_note IS NOT NULL AND moderated_by = author_id`)).rows[0].n;
  assert.equal(utuh, 0, "tidak ada baris swa-moderasi tersimpan");
  console.log("ok · guard moderasi (penulis ≠ moderator) hidup di jalur v9 untuk topik & balasan");
}

// 6. RESTRICT kategori terpakai.
{
  const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
  await assert.rejects(
    () => db.query(`DELETE FROM v9.forum_categories WHERE id = $1::uuid`, [kat]),
    /restrict|violates|foreign key/i,
    "RESTRICT menolak hapus kategori terpakai (langsung v9)",
  );
  await assert.rejects(
    () => db.query(`DELETE FROM komunitas.kategori WHERE id = $1::uuid`, [kat]),
    /restrict|violates|foreign key/i,
    "RESTRICT menolak hapus kategori terpakai (lewat view)",
  );
  const n = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_topics`)).rows[0].n;
  assert.ok(n > 0, "data topik utuh setelah percobaan hapus");
  console.log("ok · RESTRICT kategori terpakai terjaga di kedua dunia, data utuh");
}

// 7. Paritas arsip ↔ v9 + ledger.
{
  const paritasTopik = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_topics v FULL JOIN komunitas.topik_arsip a ON a.id = v.id WHERE v.id IS NULL OR a.id IS NULL`)).rows[0].n;
  assert.equal(paritasTopik, 0, "paritas topik_arsip ↔ v9.forum_topics");
  const paritasBalasan = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_replies v FULL JOIN komunitas.balasan_arsip a ON a.id = v.id WHERE v.id IS NULL OR a.id IS NULL`)).rows[0].n;
  assert.equal(paritasBalasan, 0, "paritas balasan_arsip ↔ v9.forum_replies");
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name LIKE '0124%'`)).rows[0].n;
  assert.ok(ledger > 0, "ledger mencatat migrasi 0124");
  console.log("ok · paritas arsip ↔ v9 + ledger");
}

console.log("PASS test-tahap-c-topik — Tahap C klaster topik+balasan: kode baca+tulis v9 langsung, jalur rollback hidup, guard moderasi & RESTRICT terjaga");
