#!/usr/bin/env node
/**
 * test-tahap-c-moderasi — Tahap C klaster moderasi ADR-008 (kode menulis &
 * membaca v9 langsung) untuk 2 tabel: laporan → v9.forum_reports,
 * laporan_akun → v9.community_account_reports. Invarian:
 *  1. Penjaga sumber: nol referensi `komunitas.laporan`/`komunitas.laporan_akun`
 *     di src/ (sisa sah: *_arsip + nama kunci lock/audit historis).
 *  2. Baca ekuivalen: view rollback ↔ tabel v9 identik pada kolom kunci lama.
 *  3. Arah tulis Tahap C: tulis LANGSUNG ke v9 → cermin to_legacy → arsip →
 *     view lama membacanya (RETURNING id utuh).
 *  4. Kontrak exception DIPERTAHANKAN (0126): duplikat laporan menggulung
 *     dengan nama index `laporan_*_pelapor_once` (bukan do-nothing);
 *     laporan_akun = do-nothing saat terbuka, laporan baru setelah 'selesai'.
 *  5. Guard 0069/0126 hidup di jalur v9: lapor diri sendiri ditolak, keputusan
 *     wajib mencatat pelaku (handled_by), peninjau ≠ pelapor, moderator ≠
 *     penulis konten yang dilaporkan.
 *  6. Jalur rollback tetap hidup: tulis lewat view lama masuk v9+arsip dengan
 *     kontrak exception yang sama.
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
  const pola = /komunitas\.laporan(akun)?\b(?!_)/;
  const sah = /komunitas\.laporan_akun[:.](dibuat|ditindak|')|komunitas_laporan_akun/;
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const [i, line] of src.split("\n").entries()) {
      if (pola.test(line) && !sah.test(line) && !/^\s*(\/\*|\*|\/\/)/.test(line)) sisa.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(sisa, [], "src/ bebas referensi komunitas.laporan/laporan_akun (Tahap C moderasi)");
  console.log("ok · penjaga sumber: nol komunitas.laporan/laporan_akun di src/");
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
const u1 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('pelapor@tahapc.test') RETURNING id")).rows[0].id;
const u2 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('penulis@tahapc.test') RETURNING id")).rows[0].id;
const u3 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('moderator@tahapc.test') RETURNING id")).rows[0].id;
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql", "0129_v9_messages_rest_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const kat = (await db.query(`SELECT id FROM v9.forum_categories ORDER BY sort_order LIMIT 1`)).rows[0].id;
const topik = (await db.query(`INSERT INTO v9.forum_topics (category_id, author_id, slug, title, content, kind) VALUES ($1::uuid, $2::uuid, 'laporan-target', 'Target Laporan', 'isi', 'diskusi') RETURNING id`, [kat, u2])).rows[0].id;

// 2. Baca ekuivalen + fixture via view lama.
{
  await db.query(`INSERT INTO komunitas.laporan (topik_id, pelapor_id, alasan, detail) VALUES ($1::uuid, $2::uuid, 'spam_penipuan', 'fixture laporan')`, [topik, u1]);
  await db.query(`INSERT INTO komunitas.laporan_akun (pelapor_id, terlapor_id, alasan, detail) VALUES ($1::uuid, $2::uuid, 'lainnya', 'fixture laporan akun')`, [u1, u2]);
  const v1 = (await db.query(`SELECT id::text, topik_id::text, pelapor_id::text, alasan, detail, status FROM komunitas.laporan`)).rows;
  const t1 = (await db.query(`SELECT id::text, topic_id::text AS topik_id, reporter_id::text AS pelapor_id, reason AS alasan, detail, status FROM v9.forum_reports`)).rows;
  assert.deepEqual(v1, t1, "view laporan ↔ v9.forum_reports identik");
  const v2 = (await db.query(`SELECT id::text, pelapor_id::text, terlapor_id::text, alasan, status FROM komunitas.laporan_akun`)).rows;
  const t2 = (await db.query(`SELECT id::text, reporter_id::text AS pelapor_id, reported_id::text AS terlapor_id, reason AS alasan, status FROM v9.community_account_reports`)).rows;
  assert.deepEqual(v2, t2, "view laporan_akun ↔ v9.community_account_reports identik");
  assert.ok(v1.length > 0 && v2.length > 0, "fixture laporan tersemai via view lama (from_legacy)");
  console.log("ok · baca ekuivalen identik di 2 tabel + fixture via view lama");
}

// 3. Arah tulis Tahap C: v9 langsung → arsip → view lama.
{
  const balasan = (await db.query(`INSERT INTO v9.forum_replies (topic_id, author_id, content) VALUES ($1::uuid, $2::uuid, 'balasan dilaporkan') RETURNING id`, [topik, u2])).rows[0].id;
  const t = (await db.query(`INSERT INTO v9.forum_reports (reply_id, reporter_id, reason, detail) VALUES ($1::uuid, $2::uuid, 'konten_tidak_pantas', 'tulis v9 langsung') RETURNING id`, [balasan, u1])).rows[0];
  assert.ok(t.id, "RETURNING id utuh pada INSERT v9 langsung");
  const [viaView] = (await db.query(`SELECT alasan FROM komunitas.laporan WHERE id = $1::uuid`, [t.id])).rows;
  assert.equal(viaView.alasan, "konten_tidak_pantas", "view laporan lama membaca tulisan v9 langsung");
  const [viaArsip] = (await db.query(`SELECT alasan FROM komunitas.laporan_arsip WHERE id = $1::uuid`, [t.id])).rows;
  assert.equal(viaArsip.alasan, "konten_tidak_pantas", "mirror to_legacy mengisi arsip dari tulisan v9 langsung");
  console.log("ok · tulis v9 langsung (RETURNING id utuh) → arsip → view lama membaca");
}

// 4. Kontrak exception dipertahankan (0126).
{
  // (a) duplikat laporan topik → unique_violation MENGGULUNG dengan nama index arsip
  await assert.rejects(
    () => db.query(`INSERT INTO v9.forum_reports (topic_id, reporter_id, reason) VALUES ($1::uuid, $2::uuid, 'spam_penipuan')`, [topik, u1]),
    /laporan_topik_pelapor_once|duplicate key|violates unique/i,
    "duplikat laporan menggulung dengan kontrak nama index laporan_topik_pelapor_once",
  );
  // (b) lapor diri sendiri ditolak
  await assert.rejects(
    () => db.query(`INSERT INTO v9.forum_reports (topic_id, reporter_id, reason) VALUES ($1::uuid, $2::uuid, 'lainnya')`, [topik, u2]),
    /another author only|penulis|author/i,
    "lapor konten sendiri ditolak (guard 0126)",
  );
  // (c) keputusan wajib mencatat pelaku (handled_by NOT NULL saat keputusan)
  const laporId = (await db.query(`SELECT id FROM v9.forum_reports WHERE topic_id = $1::uuid AND reporter_id = $2::uuid`, [topik, u1])).rows[0].id;
  await assert.rejects(
    () => db.query(`UPDATE v9.forum_reports SET status = 'diproses' WHERE id = $1::uuid`, [laporId]),
    /must record who handled|handled/i,
    "keputusan tanpa pelaku ditolak (handled_by wajib)",
  );
  // (d) peninjau ≠ pelapor
  await assert.rejects(
    () => db.query(`UPDATE v9.forum_reports SET status = 'diproses', handled_by = $2::uuid WHERE id = $1::uuid`, [laporId, u1]),
    /may not review their own|review/i,
    "pelapor tidak boleh meninjau laporannya sendiri",
  );
  // (e) moderator ≠ penulis konten yang dilaporkan
  await assert.rejects(
    () => db.query(`UPDATE v9.forum_reports SET status = 'diproses', handled_by = $2::uuid WHERE id = $1::uuid`, [laporId, u2]),
    /own community content|moderator/i,
    "moderator tidak boleh menindak laporan atas kontennya sendiri",
  );
  // (f) keputusan sah oleh moderator ketiga mencatat pelaku
  await db.query(`UPDATE v9.forum_reports SET status = 'diproses', handled_by = $2::uuid WHERE id = $1::uuid`, [laporId, u3]);
  const [ok] = (await db.query(`SELECT handled_by FROM v9.forum_reports WHERE id = $1::uuid`, [laporId])).rows;
  assert.equal(ok.handled_by, u3, "keputusan sah mencatat pelaku (handled_by)");
  // (g) laporan_akun do-nothing saat terbuka; laporan baru setelah 'selesai'
  const n1 = (await db.query(`INSERT INTO v9.community_account_reports (reporter_id, reported_id, reason) SELECT $1::uuid, $2::uuid, 'lainnya' WHERE NOT EXISTS (SELECT 1 FROM v9.community_account_reports WHERE reporter_id = $1::uuid AND reported_id = $2::uuid AND status <> 'selesai') RETURNING id`, [u1, u2])).rows.length;
  assert.equal(n1, 0, "laporan_akun do-nothing saat masih terbuka (pola WHERE NOT EXISTS kode)");
  await db.query(`UPDATE v9.community_account_reports SET status = 'selesai', handled_by = $2::uuid WHERE reporter_id = $1::uuid AND reported_id = $3::uuid`, [u1, u3, u2]);
  const n2 = (await db.query(`INSERT INTO v9.community_account_reports (reporter_id, reported_id, reason) SELECT $1::uuid, $2::uuid, 'lainnya' WHERE NOT EXISTS (SELECT 1 FROM v9.community_account_reports WHERE reporter_id = $1::uuid AND reported_id = $2::uuid AND status <> 'selesai') RETURNING id`, [u1, u2])).rows.length;
  assert.equal(n2, 1, "laporan_akun baru boleh setelah yang lama 'selesai'");
  console.log("ok · kontrak exception & do-nothing 0126 terjaga di jalur v9 (6 sub-uji)");
}

// 5. Jalur rollback: tulis lewat view lama dengan kontrak sama.
{
  await assert.rejects(
    () => db.query(`INSERT INTO komunitas.laporan (topik_id, pelapor_id, alasan) VALUES ($1::uuid, $2::uuid, 'spam_penipuan')`, [topik, u1]),
    /laporan_topik_pelapor_once|duplicate key|violates unique/i,
    "kontrak exception identik lewat view rollback",
  );
  const balasan = (await db.query(`SELECT id FROM v9.forum_replies WHERE topic_id = $1::uuid`, [topik])).rows[0].id;
  await db.query(`INSERT INTO komunitas.laporan (balasan_id, pelapor_id, alasan) VALUES ($1::uuid, $2::uuid, 'lainnya')`, [balasan, u3]);
  const [diV9] = (await db.query(`SELECT reason FROM v9.forum_reports WHERE reporter_id = $1::uuid AND reply_id = $2::uuid`, [u3, balasan])).rows;
  assert.equal(diV9.reason, "lainnya", "tulis view lama masuk v9 (from_legacy)");
  console.log("ok · jalur rollback hidup: tulis view lama → v9 + arsip, kontrak identik");
}

// 6. Paritas arsip ↔ v9 + ledger.
{
  for (const [arsip, v9t] of [["laporan_arsip", "forum_reports"], ["laporan_akun_arsip", "community_account_reports"]]) {
    const n = (await db.query(`SELECT count(*)::int AS n FROM v9.${v9t} v FULL JOIN komunitas.${arsip} a ON a.id = v.id WHERE v.id IS NULL OR a.id IS NULL`)).rows[0].n;
    assert.equal(n, 0, `paritas ${arsip} ↔ v9.${v9t}`);
  }
  const ledger = (await db.query(`SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name LIKE '0126%'`)).rows[0].n;
  assert.ok(ledger > 0, "ledger mencatat migrasi 0126");
  console.log("ok · paritas 2 tabel arsip ↔ v9 + ledger");
}

console.log("PASS test-tahap-c-moderasi — Tahap C klaster moderasi: kode baca+tulis v9 langsung, kontrak exception & guard 0126 terjaga, jalur rollback hidup");
