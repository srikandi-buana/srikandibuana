#!/usr/bin/env node
/**
 * test-pesan-dual-write — paritas Tahap A+B migrasi ADR-008 untuk batang
 * modul PESAN (migrasi 0128, 6 dari 14 tabel): percakapan → v9.messages_threads,
 * peserta → v9.messages_participants, pesan → v9.messages,
 * pembaca → v9.messages_reads, lampiran → v9.messages_attachments,
 * sembunyi → v9.messages_hidden.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill 6 tabel identik (checksum baris penuh; self-FK balas/teruskan
 *     terjaga lewat urut waktu).
 *  2. Kontrak DO NOTHING: idempotent-create percakapan (RETURNING kosong →
 *     fallback pemenang), multi-baris peserta skip-dup, telan unique_violation
 *     pada view percakapan/peserta/pembaca.
 *  3. Kontrak UPSERT (CTE UPDATE-then-INSERT): rejoin anggota (keluar_pada
 *     NULL + bergabung_pada disegarkan), tanda-baca (dibaca_pada dipertahankan
 *     lewat COALESCE), sinkron anggota grup (peran TIDAK ditimpa pada baris
 *     ada — sifat khas ON CONFLICT DO UPDATE dipertahankan).
 *  4. Pesan/lampiran/sembunyi: exception menggulung (sama dengan tabel mentah).
 *  5. Tulis langsung v9 → arsip; tulis langsung arsip → v9 (anti-loop).
 *  6. Cascade paritas: hapus percakapan → semua turunannya hilang; hapus
 *     pesan → pembaca/lampiran/sembunyi hilang, kedua sisi bersih.
 *  7. Paritas akhir + ledger 0128.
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
for (const f of ["0067_community_forum.sql", "0068_community_announcements_agenda.sql", "0069_community_forum_unification.sql", "0074_community_social_layer.sql", "0075_community_kabar_attachments.sql", "0077_user_follow.sql", "0078_user_profile_social.sql", "0079_pesan_chat_messaging.sql", "0080_pesan_interaksi_push.sql", "0084_riwayat_sosial.sql", "0108_pesan_grup_bidang.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
const buatUser = async (email) => (await db.query("INSERT INTO v9.user_accounts (email) VALUES ($1) RETURNING id", [email])).rows[0].id;
const u1 = await buatUser("u1@example.test");
const u2 = await buatUser("u2@example.test");
const u3 = await buatUser("u3@example.test");

for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
// Fixture di tabel legacy murni (0128 belum berjalan) — uji backfill.
const asset = "90000000-0000-4000-8000-000000000001";
const t1 = "90000000-0000-4000-8000-000000000011"; // pribadi u1-u2
const t2 = "90000000-0000-4000-8000-000000000012"; // grup bidang
const m1 = "90000000-0000-4000-8000-000000000021";
const m2 = "90000000-0000-4000-8000-000000000022"; // balas_ke m1
const m3 = "90000000-0000-4000-8000-000000000023"; // teruskan_dari m1
await db.exec(`
  INSERT INTO v9.file_assets (id, file_name) VALUES ('${asset}', 'lampiran.pdf');
  INSERT INTO pesan.percakapan (id, jenis, kunci_unik, dibuat_oleh) VALUES ('${t1}', 'pribadi', '${u1}:${u2}', '${u1}');
  INSERT INTO pesan.percakapan (id, jenis, judul, bidang, dibuat_oleh) VALUES ('${t2}', 'grup', 'Grup Pertanian', 'pertanian', '${u1}');
  INSERT INTO pesan.peserta (id, percakapan_id, user_id, peran) VALUES
    ('90000000-0000-4000-8000-000000000031', '${t1}', '${u1}', 'anggota'),
    ('90000000-0000-4000-8000-000000000032', '${t1}', '${u2}', 'anggota'),
    ('90000000-0000-4000-8000-000000000033', '${t2}', '${u1}', 'admin');
  INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, jenis, isi, dibuat_pada) VALUES
    ('${m1}', '${t1}', '${u1}', 'teks', 'halo', now() - interval '3 minutes');
  INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, jenis, isi, balas_ke_id, dibuat_pada) VALUES
    ('${m2}', '${t1}', '${u2}', 'teks', 'halo juga', '${m1}', now() - interval '2 minutes');
  INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, jenis, isi, teruskan_dari_id, teruskan_dari_nama, dibuat_pada) VALUES
    ('${m3}', '${t1}', '${u1}', 'teks', 'teruskan', '${m1}', 'U1', now() - interval '1 minute');
  INSERT INTO pesan.pembaca (pesan_id, user_id, dibaca_pada) VALUES
    ('${m1}', '${u2}', now() - interval '2 minutes'),
    ('${m2}', '${u1}', NULL);
  INSERT INTO pesan.lampiran (id, pesan_id, asset_id, nama_berkas, mime_type, ukuran)
    VALUES ('90000000-0000-4000-8000-000000000041', '${m1}', '${asset}', 'lampiran.pdf', 'application/pdf', 2048);
  INSERT INTO pesan.sembunyi (pesan_id, user_id) VALUES ('${m1}', '${u3}');
`);
await db.exec(read(`../db/migrations/0128_v9_messages_trunk_compat.sql`));

const K = {
  percakapan: {
    a: "id::text||'|'||jenis||'|'||COALESCE(judul,'')||'|'||COALESCE(foto_asset_id::text,'')||'|'||COALESCE(kunci_unik,'')||'|'||dibuat_oleh::text||'|'||dibuat_pada::text||'|'||diperbarui_pada::text||'|'||COALESCE(terakhir_pesan_pada::text,'')||'|'||COALESCE(bidang,'')",
    v: "id::text||'|'||kind||'|'||COALESCE(title,'')||'|'||COALESCE(photo_asset_id::text,'')||'|'||COALESCE(unique_key,'')||'|'||created_by::text||'|'||created_at::text||'|'||updated_at::text||'|'||COALESCE(last_message_at::text,'')||'|'||COALESCE(sector,'')",
    ta: "pesan.percakapan_arsip", tv: "v9.messages_threads",
  },
  peserta: {
    a: "id::text||'|'||percakapan_id::text||'|'||user_id::text||'|'||peran||'|'||bergabung_pada::text||'|'||COALESCE(keluar_pada::text,'')||'|'||COALESCE(terakhir_baca_pada::text,'')||'|'||COALESCE(arsip_pada::text,'')||'|'||COALESCE(bisu_pada::text,'')||'|'||aktif_pada::text||'|'||COALESCE(mengetik_pada::text,'')",
    v: "id::text||'|'||thread_id::text||'|'||user_id::text||'|'||role||'|'||joined_at::text||'|'||COALESCE(left_at::text,'')||'|'||COALESCE(last_read_at::text,'')||'|'||COALESCE(archived_at::text,'')||'|'||COALESCE(muted_at::text,'')||'|'||active_at::text||'|'||COALESCE(typing_at::text,'')",
    ta: "pesan.peserta_arsip", tv: "v9.messages_participants",
  },
  pesan: {
    a: "id::text||'|'||percakapan_id::text||'|'||pengirim_id::text||'|'||jenis||'|'||isi||'|'||COALESCE(balas_ke_id::text,'')||'|'||dibuat_pada::text||'|'||COALESCE(diubah_pada::text,'')||'|'||COALESCE(dihapus_pada::text,'')||'|'||COALESCE(ditarik_pada::text,'')||'|'||COALESCE(teruskan_dari_id::text,'')||'|'||COALESCE(teruskan_dari_nama,'')",
    v: "id::text||'|'||thread_id::text||'|'||sender_id::text||'|'||kind||'|'||content||'|'||COALESCE(reply_to_id::text,'')||'|'||created_at::text||'|'||COALESCE(edited_at::text,'')||'|'||COALESCE(deleted_at::text,'')||'|'||COALESCE(withdrawn_at::text,'')||'|'||COALESCE(forwarded_from_id::text,'')||'|'||COALESCE(forwarded_from_name,'')",
    ta: "pesan.pesan_arsip", tv: "v9.messages",
  },
  pembaca: {
    a: "pesan_id::text||'|'||user_id::text||'|'||terkirim_pada::text||'|'||COALESCE(dibaca_pada::text,'')",
    v: "message_id::text||'|'||user_id::text||'|'||delivered_at::text||'|'||COALESCE(read_at::text,'')",
    ta: "pesan.pembaca_arsip", tv: "v9.messages_reads",
  },
  lampiran: {
    a: "id::text||'|'||pesan_id::text||'|'||asset_id::text||'|'||nama_berkas||'|'||mime_type||'|'||ukuran::text",
    v: "id::text||'|'||message_id::text||'|'||asset_id::text||'|'||file_name||'|'||mime_type||'|'||size_bytes::text",
    ta: "pesan.lampiran_arsip", tv: "v9.messages_attachments",
  },
  sembunyi: {
    a: "pesan_id::text||'|'||user_id::text||'|'||dibuat_pada::text",
    v: "message_id::text||'|'||user_id::text||'|'||created_at::text",
    ta: "pesan.sembunyi_arsip", tv: "v9.messages_hidden",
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

// 1. Backfill identik 6 tabel (self-FK utuh).
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `backfill identik: ${nama}`);
  assert.equal(p.percakapan.a.n, 2); assert.equal(p.peserta.a.n, 3);
  assert.equal(p.pesan.a.n, 3); assert.equal(p.pembaca.a.n, 2);
  assert.equal(p.lampiran.a.n, 1); assert.equal(p.sembunyi.a.n, 1);
  const [balas] = (await db.query(`SELECT reply_to_id::text AS r, forwarded_from_id::text AS f FROM v9.messages WHERE id = '${m2}'`)).rows;
  assert.equal(balas.r, m1, "self-FK balas_ke utuh setelah backfill");
  const [teruskan] = (await db.query(`SELECT forwarded_from_id::text AS f FROM v9.messages WHERE id = '${m3}'`)).rows;
  assert.equal(teruskan.f, m1, "self-FK teruskan_dari utuh setelah backfill");
  console.log("ok · backfill identik 6 tabel + self-FK utuh");
}

// 2. Kontrak DO NOTHING: idempotent-create percakapan + telan duplikat.
{
  const rows = (await db.query(`
    INSERT INTO pesan.percakapan (jenis, kunci_unik, dibuat_oleh)
    SELECT 'pribadi', '${u1}:${u2}', '${u3}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.percakapan AS existing
      WHERE existing.kunci_unik = '${u1}:${u2}' AND existing.jenis = 'pribadi')
    RETURNING id
  `)).rows;
  assert.equal(rows.length, 0, "doibel kunci_unik pribadi = RETURNING kosong (pola pastikan percakapan)");
  const pemenang = (await db.query(`SELECT id::text AS id FROM pesan.percakapan WHERE kunci_unik = '${u1}:${u2}' AND jenis = 'pribadi'`)).rows;
  assert.equal(pemenang[0].id, t1, "fallback SELECT menemukan pemenang");
  const telan = await db.query(`INSERT INTO pesan.percakapan (jenis, kunci_unik, dibuat_oleh)
    VALUES ('pribadi', '${u1}:${u2}', '${u3}'::uuid) RETURNING id`).then((r) => r.rows, () => "ERR");
  assert.equal(telan.length, 0, "view menelan unique_violation (RETURNING kosong, tanpa error)");
  // Multi-baris peserta skip-dup (pola pastikanPercakapanAsisten).
  const multi = (await db.query(`
    INSERT INTO pesan.peserta (percakapan_id, user_id)
    SELECT v.percakapan_id, v.user_id FROM (
      SELECT '${t1}'::uuid AS percakapan_id, '${u1}'::uuid AS user_id
      UNION ALL
      SELECT '${t1}'::uuid, '${u3}'::uuid
    ) AS v
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = v.percakapan_id AND existing.user_id = v.user_id)
  `)).rows;
  const [jml] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_participants WHERE thread_id = '${t1}'`)).rows;
  assert.equal(jml.n, 3, "multi-baris: duplikat di-skip, anggota baru masuk");
  console.log("ok · kontrak DO NOTHING: idempotent-create + telan duplikat + multi-baris skip");
}

// 3. Kontrak UPSERT: rejoin anggota (CTE) + tanda-baca (COALESCE) + sinkron grup.
{
  await db.query(`UPDATE pesan.peserta SET keluar_pada = now() WHERE percakapan_id = '${t1}' AND user_id = '${u2}'`);
  const sebelum = (await db.query(`SELECT bergabung_pada FROM pesan.peserta WHERE percakapan_id = '${t1}' AND user_id = '${u2}'`)).rows[0];
  await db.query(`
    WITH updated AS (
      UPDATE pesan.peserta SET keluar_pada = NULL, bergabung_pada = now()
      WHERE percakapan_id = '${t1}'::uuid AND user_id = '${u2}'::uuid
      RETURNING 1
    )
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran, keluar_pada)
    SELECT '${t1}'::uuid, '${u2}'::uuid, 'anggota', NULL
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS existing
      WHERE existing.percakapan_id = '${t1}'::uuid AND existing.user_id = '${u2}'::uuid)
  `);
  const sesudah = (await db.query(`SELECT keluar_pada, bergabung_pada FROM pesan.peserta WHERE percakapan_id = '${t1}' AND user_id = '${u2}'`)).rows[0];
  assert.equal(sesudah.keluar_pada, null, "rejoin: keluar_pada direset");
  assert.ok(new Date(sesudah.bergabung_pada) > new Date(sebelum.bergabung_pada), "rejoin: bergabung_pada disegarkan");
  // Tanda-baca: dibaca_pada dipertahankan (COALESCE), baris baru masuk.
  const bacaLama = (await db.query(`SELECT dibaca_pada FROM pesan.pembaca WHERE pesan_id = '${m1}' AND user_id = '${u2}'`)).rows[0];
  await db.query(`
    UPDATE pesan.pembaca SET dibaca_pada = COALESCE(dibaca_pada, now())
    WHERE user_id = '${u2}'
      AND pesan_id IN (SELECT id FROM pesan.pesan WHERE percakapan_id = '${t1}' AND pengirim_id <> '${u2}')
  `);
  await db.query(`
    INSERT INTO pesan.pembaca (pesan_id, user_id, dibaca_pada)
    SELECT m.id, '${u2}'::uuid, now()
    FROM pesan.pesan AS m
    WHERE m.percakapan_id = '${t1}' AND m.pengirim_id <> '${u2}'
      AND NOT EXISTS (SELECT 1 FROM pesan.pembaca AS existing
        WHERE existing.pesan_id = m.id AND existing.user_id = '${u2}'::uuid)
  `);
  const bacaBaru = (await db.query(`SELECT dibaca_pada FROM pesan.pembaca WHERE pesan_id = '${m1}' AND user_id = '${u2}'`)).rows[0];
  assert.equal(new Date(bacaBaru.dibaca_pada).getTime(), new Date(bacaLama.dibaca_pada).getTime(), "tanda-baca: dibaca_pada lama dipertahankan (COALESCE)");
  const [jmBaca] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_reads WHERE user_id = '${u2}'`)).rows;
  assert.equal(jmBaca.n, 2, "tanda-baca: semua pesan lawan (m1, m3 — m2 milik u2 sendiri) punya receipt");
  // Sinkron anggota grup: peran TIDAK ditimpa pada baris ada (sifat DO UPDATE),
  // anggota baru masuk, non-anggota ditandai keluar (pernyataan kedua situs).
  await db.exec(`
    INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ('${u1}', 'anggota', 'kmt');
    INSERT INTO komunitas.anggota_komunitas (user_id, peran, sumber) VALUES ('${u3}', 'anggota', 'kmt');
    INSERT INTO pesan.peserta (id, percakapan_id, user_id, peran)
      VALUES ('90000000-0000-4000-8000-000000000034', '${t2}', '${u2}', 'anggota');
  `);
  await db.query(`UPDATE pesan.peserta SET peran = 'admin', keluar_pada = now() WHERE percakapan_id = '${t2}' AND user_id = '${u1}'`);
  await db.query(`
    WITH updated AS (
      UPDATE pesan.peserta AS p SET keluar_pada = NULL
      FROM komunitas.anggota_komunitas AS ak
      WHERE p.percakapan_id = '${t2}'::uuid AND p.user_id = ak.user_id
      RETURNING 1
    )
    INSERT INTO pesan.peserta (percakapan_id, user_id, peran)
    SELECT '${t2}'::uuid, ak.user_id, CASE WHEN ak.peran = 'pengelola' THEN 'admin' ELSE 'anggota' END
    FROM komunitas.anggota_komunitas AS ak
    WHERE NOT EXISTS (SELECT 1 FROM pesan.peserta AS p
      WHERE p.percakapan_id = '${t2}'::uuid AND p.user_id = ak.user_id)
  `);
  await db.query(`
    UPDATE pesan.peserta AS p SET keluar_pada = now()
    WHERE p.percakapan_id = '${t2}' AND p.keluar_pada IS NULL
      AND NOT EXISTS (SELECT 1 FROM komunitas.anggota_komunitas AS ak WHERE ak.user_id = p.user_id)
  `);
  const [u1row] = (await db.query(`SELECT peran, keluar_pada FROM pesan.peserta WHERE percakapan_id = '${t2}' AND user_id = '${u1}'`)).rows;
  assert.equal(u1row.peran, 'admin', "sinkron: peran baris ADA tidak ditimpa (quirk DO UPDATE dipertahankan)");
  assert.equal(u1row.keluar_pada, null, "sinkron: anggota aktif kembali");
  const [u3row] = (await db.query(`SELECT peran FROM pesan.peserta WHERE percakapan_id = '${t2}' AND user_id = '${u3}'`)).rows;
  assert.equal(u3row.peran, 'anggota', "sinkron: anggota baru masuk dengan peran terhitung");
  const [u2row] = (await db.query(`SELECT keluar_pada FROM pesan.peserta WHERE percakapan_id = '${t2}' AND user_id = '${u2}'`)).rows;
  assert.ok(u2row.keluar_pada !== null, "sinkron: non-anggota ditandai keluar");
  console.log("ok · kontrak UPSERT: rejoin, tanda-baca COALESCE, sinkron grup (peran tak ditimpa)");
}

// 4. Exception menggulung untuk sembunyi (sama dengan tabel mentah).
{
  const m = await db.query(`INSERT INTO pesan.sembunyi (pesan_id, user_id) VALUES ('${m1}', '${u3}')`).then(() => "", (e) => String(e.message));
  assert.ok(m.length > 0, "doibel sembunyi = exception menggulung (bukan ditelan)");
  console.log("ok · sembunyi: exception menggulung seperti tabel mentah");
}

// 5. Tulis langsung v9 → arsip; tulis langsung arsip → v9.
{
  await db.query(`INSERT INTO v9.messages (thread_id, sender_id, kind, content)
    VALUES ('${t1}'::uuid, '${u3}'::uuid, 'teks', 'dari v9')`);
  const [d1] = (await db.query(`SELECT count(*)::int AS n FROM pesan.pesan_arsip WHERE isi = 'dari v9'`)).rows;
  assert.equal(d1.n, 1, "tulis v9 → arsip");
  const u4 = await buatUser("u4@example.test");
  await db.query(`INSERT INTO pesan.peserta_arsip (id, percakapan_id, user_id)
    VALUES ('90000000-0000-4000-8000-000000000051', '${t1}'::uuid, '${u4}'::uuid)`);
  const [d2] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_participants WHERE id = '90000000-0000-4000-8000-000000000051'`)).rows;
  assert.equal(d2.n, 1, "tulis arsip → v9");
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah tulis langsung: ${nama}`);
  console.log("ok · tulis v9/arsip langsung: cermin dua arah, paritas terjaga");
}

// 6. Cascade paritas: hapus pesan → turunannya hilang; hapus percakapan → semua hilang.
{
  await db.query(`DELETE FROM pesan.pesan WHERE id = '${m1}'`);
  const [turunanArsip] = (await db.query(`SELECT
    (SELECT count(*)::int FROM pesan.pembaca_arsip WHERE pesan_id = '${m1}')
    + (SELECT count(*)::int FROM pesan.lampiran_arsip WHERE pesan_id = '${m1}')
    + (SELECT count(*)::int FROM pesan.sembunyi_arsip WHERE pesan_id = '${m1}') AS n`)).rows;
  const [turunanV9] = (await db.query(`SELECT
    (SELECT count(*)::int FROM v9.messages_reads WHERE message_id = '${m1}')
    + (SELECT count(*)::int FROM v9.messages_attachments WHERE message_id = '${m1}')
    + (SELECT count(*)::int FROM v9.messages_hidden WHERE message_id = '${m1}') AS n`)).rows;
  assert.equal(turunanArsip.n, 0, "turunan pesan terhapus (cascade) di arsip");
  assert.equal(turunanV9.n, 0, "turunan pesan terhapus (cascade) di v9");
  const [balasArsip] = (await db.query(`SELECT count(*)::int AS n FROM pesan.pesan_arsip WHERE balas_ke_id = '${m1}' AND isi <> 'teruskan'`)).rows;
  assert.equal(balasArsip.n, 0, "balasan m2 tetap ada dengan balas_ke NULL (SET NULL)");
  await db.query(`DELETE FROM pesan.percakapan WHERE id = '${t1}'`);
  const [semuaArsip] = (await db.query(`SELECT
    (SELECT count(*)::int FROM pesan.peserta_arsip WHERE percakapan_id = '${t1}')
    + (SELECT count(*)::int FROM pesan.pesan_arsip WHERE percakapan_id = '${t1}') AS n`)).rows;
  const [semuaV9] = (await db.query(`SELECT
    (SELECT count(*)::int FROM v9.messages_participants WHERE thread_id = '${t1}')
    + (SELECT count(*)::int FROM v9.messages WHERE thread_id = '${t1}') AS n`)).rows;
  assert.equal(semuaArsip.n, 0, "semua turunan percakapan terhapus (cascade) di arsip");
  assert.equal(semuaV9.n, 0, "semua turunan percakapan terhapus (cascade) di v9");
  console.log("ok · cascade paritas: pesan & percakapan, kedua sisi bersih");
}

// 7. Paritas akhir + ledger.
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas akhir: ${nama}`);
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0128_v9_messages_trunk_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0128 tercatat");
  console.log("ok · paritas akhir 6 tabel + ledger");
}

await db.close();
console.log("test-pesan-dual-write: PASS — Tahap A+B batang PESAN (6 tabel): view + cermin dua arah + kontrak DO NOTHING & UPSERT terjaga");
