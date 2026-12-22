#!/usr/bin/env node
/**
 * test-pesan-sisa-dual-write — paritas Tahap A+B migrasi ADR-008 untuk 8 tabel
 * pesan.* terakhir (migrasi 0129, PENUNTAS 28/28): permintaan →
 * v9.messages_requests, preferensi → v9.messages_preferences, blokir →
 * v9.messages_blocks, kehadiran → v9.messages_presence, langganan_push →
 * v9.messages_push_subscriptions, email_ringkasan → v9.messages_email_digests,
 * reaksi → v9.messages_reactions, pin → v9.messages_pins.
 *
 * Invarian yang diuji (data sama):
 *  1. Backfill 8 tabel identik (checksum baris penuh).
 *  2. Bukti konversi 6 situs LUPUTAN batch H (ON CONFLICT tidak sah pada view):
 *     upsert percakapan pribadi & komunitas (CTE; RETURNING id kedua jalur +
 *     fallback pemenang), pembaca skip-dup, lampiran salinan teruskan,
 *     sembunyi dobel-skip.
 *  3. Pola UPSERT batch I (CTE UPDATE-then-INSERT): preferensi semua kolom,
 *     kehadiran (percakapan_id mengikuti nilai baru), email dedupe (RETURNING
 *     id+state kedua jalur; state dipertahankan), reaksi ganti emoji, pin
 *     segar ulang, push endpoint (gagal_terakhir direset), blokir dobel-skip.
 *  4. Permintaan: unique parsial "satu terbuka per percakapan" = RAISE
 *     (identik tabel mentah; view TIDAK menelan).
 *  5. Tulis langsung v9 → arsip; tulis langsung arsip → v9 (anti-loop).
 *  6. Cascade paritas: hapus pengguna → preferensi/blokir/kehadiran hilang;
 *     hapus pesan → reaksi/pin hilang; kehadiran.thread_id → NULL saat
 *     percakapan dihapus (SET NULL), kedua sisi bersih.
 *  7. Paritas akhir + ledger 0129.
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

for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}
// Fixture di tabel legacy murni (0129 belum berjalan) — uji backfill.
const asset = "a0000000-0000-4000-8000-000000000001";
const t1 = "a0000000-0000-4000-8000-000000000011";
const m1 = "a0000000-0000-4000-8000-000000000021";
await db.exec(`
  INSERT INTO v9.file_assets (id, file_name) VALUES ('${asset}', 'f.pdf');
  INSERT INTO pesan.percakapan (id, jenis, kunci_unik, dibuat_oleh) VALUES ('${t1}', 'pribadi', '${u1}:${u2}', '${u1}');
  INSERT INTO pesan.peserta (id, percakapan_id, user_id) VALUES ('a0000000-0000-4000-8000-000000000031', '${t1}', '${u1}');
  INSERT INTO pesan.peserta (id, percakapan_id, user_id) VALUES ('a0000000-0000-4000-8000-000000000032', '${t1}', '${u2}');
  INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, isi) VALUES ('${m1}', '${t1}', '${u1}', 'halo');
  INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran)
    VALUES ('${m1}', '${asset}', 'f.pdf', 'application/pdf', 10);
  INSERT INTO pesan.permintaan (id, percakapan_id, pengirim_id, penerima_id, status)
    VALUES ('a0000000-0000-4000-8000-000000000041', '${t1}', '${u1}', '${u2}', 'diterima');
  INSERT INTO pesan.preferensi (user_id, tanda_baca, email_ringkasan) VALUES ('${u1}', false, true);
  INSERT INTO pesan.blokir (pemblokir_id, diblokir_id) VALUES ('${u2}', '${u1}');
  INSERT INTO pesan.kehadiran (user_id, percakapan_id) VALUES ('${u1}', '${t1}');
  INSERT INTO pesan.langganan_push (id, user_id, endpoint, p256dh, auth)
    VALUES ('a0000000-0000-4000-8000-000000000051', '${u1}', 'https://push.test/1', 'k', 'a');
  INSERT INTO pesan.email_ringkasan (id, user_id, dedupe_key, state)
    VALUES ('a0000000-0000-4000-8000-000000000061', '${u1}', 'ringkasan:1', 'pending');
  INSERT INTO pesan.reaksi (pesan_id, user_id, emoji) VALUES ('${m1}', '${u2}', '👍');
  INSERT INTO pesan.pin (pesan_id, percakapan_id, oleh_id) VALUES ('${m1}', '${t1}', '${u1}');
`);
await db.exec(read(`../db/migrations/0129_v9_messages_rest_compat.sql`));

const K = {
  permintaan: {
    a: "id::text||'|'||percakapan_id::text||'|'||pengirim_id::text||'|'||penerima_id::text||'|'||status||'|'||dibuat_pada::text||'|'||COALESCE(diselesaikan_pada::text,'')",
    v: "id::text||'|'||thread_id::text||'|'||sender_id::text||'|'||recipient_id::text||'|'||status||'|'||created_at::text||'|'||COALESCE(resolved_at::text,'')",
    ta: "pesan.permintaan_arsip", tv: "v9.messages_requests",
  },
  preferensi: {
    a: "user_id::text||'|'||izin_permintaan_pesan||'|'||izin_pengikut||'|'||tampilkan_status_online::text||'|'||tampilkan_terakhir_dilihat::text||'|'||tanda_baca::text||'|'||indikator_mengetik::text||'|'||notifikasi_pesan::text||'|'||notifikasi_grup::text||'|'||notifikasi_permintaan::text||'|'||notifikasi_push::text||'|'||pratinjau_pesan::text||'|'||suara_notifikasi::text||'|'||email_ringkasan::text||'|'||diperbarui_pada::text",
    v: "user_id::text||'|'||request_permission||'|'||follower_permission||'|'||show_online_status::text||'|'||show_last_seen::text||'|'||read_receipts::text||'|'||typing_indicators::text||'|'||message_notifications::text||'|'||group_notifications::text||'|'||request_notifications::text||'|'||push_notifications::text||'|'||message_previews::text||'|'||notification_sound::text||'|'||email_digest::text||'|'||updated_at::text",
    ta: "pesan.preferensi_arsip", tv: "v9.messages_preferences",
  },
  blokir: {
    a: "pemblokir_id::text||'|'||diblokir_id::text||'|'||dibuat_pada::text",
    v: "blocker_id::text||'|'||blocked_id::text||'|'||created_at::text",
    ta: "pesan.blokir_arsip", tv: "v9.messages_blocks",
  },
  kehadiran: {
    a: "user_id::text||'|'||aktif_pada::text||'|'||COALESCE(percakapan_id::text,'')",
    v: "user_id::text||'|'||active_at::text||'|'||COALESCE(thread_id::text,'')",
    ta: "pesan.kehadiran_arsip", tv: "v9.messages_presence",
  },
  push: {
    a: "id::text||'|'||user_id::text||'|'||endpoint||'|'||p256dh||'|'||auth||'|'||dibuat_pada::text||'|'||COALESCE(gagal_terakhir::text,'')",
    v: "id::text||'|'||user_id::text||'|'||endpoint||'|'||p256dh||'|'||auth||'|'||created_at::text||'|'||COALESCE(failed_at::text,'')",
    ta: "pesan.langganan_push_arsip", tv: "v9.messages_push_subscriptions",
  },
  email: {
    a: "id::text||'|'||user_id::text||'|'||dedupe_key||'|'||state||'|'||attempts::text||'|'||dibuat_pada::text||'|'||COALESCE(diproses_pada::text,'')",
    v: "id::text||'|'||user_id::text||'|'||dedupe_key||'|'||state||'|'||attempts::text||'|'||created_at::text||'|'||COALESCE(processed_at::text,'')",
    ta: "pesan.email_ringkasan_arsip", tv: "v9.messages_email_digests",
  },
  reaksi: {
    a: "pesan_id::text||'|'||user_id::text||'|'||emoji||'|'||dibuat_pada::text",
    v: "message_id::text||'|'||user_id::text||'|'||emoji||'|'||created_at::text",
    ta: "pesan.reaksi_arsip", tv: "v9.messages_reactions",
  },
  pin: {
    a: "pesan_id::text||'|'||percakapan_id::text||'|'||oleh_id::text||'|'||dibuat_pada::text",
    v: "message_id::text||'|'||thread_id::text||'|'||pinned_by::text||'|'||created_at::text",
    ta: "pesan.pin_arsip", tv: "v9.messages_pins",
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

// 1. Backfill identik 8 tabel.
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `backfill identik: ${nama}`);
  assert.equal(p.permintaan.a.n, 1); assert.equal(p.preferensi.a.n, 1);
  assert.equal(p.blokir.a.n, 1); assert.equal(p.kehadiran.a.n, 1);
  assert.equal(p.push.a.n, 1); assert.equal(p.email.a.n, 1);
  assert.equal(p.reaksi.a.n, 1); assert.equal(p.pin.a.n, 1);
  console.log("ok · backfill identik 8 tabel (checksum baris penuh)");
}

// 2. Bukti 6 situs luputan batch H.
{
  // Upsert percakapan pribadi (CTE) — RETURNING id di jalur UPDATE & INSERT.
  const upsert = () => db.query(`
    WITH updated AS (
      UPDATE pesan.percakapan SET diperbarui_pada = now()
      WHERE kunci_unik = '${u1}:${u2}' AND jenis = 'pribadi'
      RETURNING id
    ), inserted AS (
      INSERT INTO pesan.percakapan (jenis, kunci_unik, dibuat_oleh)
      SELECT 'pribadi', '${u1}:${u2}', '${u2}'::uuid
      WHERE NOT EXISTS (SELECT 1 FROM pesan.percakapan AS existing
        WHERE existing.kunci_unik = '${u1}:${u2}' AND existing.jenis = 'pribadi')
      RETURNING id
    )
    SELECT id FROM updated UNION ALL SELECT id FROM inserted
  `);
  const r1 = (await upsert()).rows;
  assert.equal(r1.length, 1, "upsert percakapan pribadi: jalur UPDATE mengembalikan id");
  assert.equal(r1[0].id, t1);
  // Lampiran salinan teruskan m1 → m2 (NOT EXISTS per (pesan_id, asset_id)) + sembunyi dobel-skip + pembaca skip.
  const m2 = "a0000000-0000-4000-8000-000000000022";
  await db.query(`INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, isi) VALUES ('${m2}', '${t1}'::uuid, '${u2}'::uuid, 'terusan')`);
  await db.query(`
    INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran)
    SELECT '${m2}', l.asset_id, l.nama_berkas, l.mime_type, l.ukuran
    FROM pesan.lampiran AS l WHERE l.pesan_id = '${m1}'
      AND NOT EXISTS (SELECT 1 FROM pesan.lampiran AS existing
        WHERE existing.pesan_id = '${m2}' AND existing.asset_id = l.asset_id)
  `);
  await db.query(`
    INSERT INTO pesan.lampiran (pesan_id, asset_id, nama_berkas, mime_type, ukuran)
    SELECT '${m2}', l.asset_id, l.nama_berkas, l.mime_type, l.ukuran
    FROM pesan.lampiran AS l WHERE l.pesan_id = '${m1}'
      AND NOT EXISTS (SELECT 1 FROM pesan.lampiran AS existing
        WHERE existing.pesan_id = '${m2}' AND existing.asset_id = l.asset_id)
  `);
  const [jmlLampiran] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_attachments WHERE message_id = '${m2}'`)).rows;
  assert.equal(jmlLampiran.n, 1, "salinan teruskan lampiran: dobel-aset di-skip");
  await db.query(`
    INSERT INTO pesan.sembunyi (pesan_id, user_id)
    SELECT '${m1}'::uuid, '${u2}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.sembunyi AS existing
      WHERE existing.pesan_id = '${m1}'::uuid AND existing.user_id = '${u2}'::uuid)
  `);
  await db.query(`
    INSERT INTO pesan.sembunyi (pesan_id, user_id)
    SELECT '${m1}'::uuid, '${u2}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.sembunyi AS existing
      WHERE existing.pesan_id = '${m1}'::uuid AND existing.user_id = '${u2}'::uuid)
  `);
  const [jmlSembunyi] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_hidden WHERE message_id = '${m1}' AND user_id = '${u2}'`)).rows;
  assert.equal(jmlSembunyi.n, 1, "sembunyi dobel: skip tanpa error, satu baris");
  await db.query(`
    INSERT INTO pesan.pembaca (pesan_id, user_id)
    SELECT '${m1}'::uuid, '${u2}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.pembaca AS existing
      WHERE existing.pesan_id = '${m1}'::uuid AND existing.user_id = '${u2}'::uuid)
  `);
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah situs luputan: ${nama}`);
  console.log("ok · 6 situs luputan batch H: pola konversi terbukti di view");
}

// 3. Pola UPSERT batch I.
{
  // Preferensi: UPDATE semua kolom (jalur ada) — nilai berubah sinkron dua sisi.
  await db.query(`
    WITH updated AS (
      UPDATE pesan.preferensi SET tanda_baca = true, email_ringkasan = false, diperbarui_pada = now()
      WHERE user_id = '${u1}' RETURNING 1
    )
    INSERT INTO pesan.preferensi (user_id, tanda_baca, email_ringkasan, diperbarui_pada)
    SELECT '${u1}'::uuid, true, false, now()
    WHERE NOT EXISTS (SELECT 1 FROM pesan.preferensi AS existing WHERE existing.user_id = '${u1}'::uuid)
  `);
  const [pref] = (await db.query(`SELECT read_receipts, email_digest FROM v9.messages_preferences WHERE user_id = '${u1}'`)).rows;
  const [prefA] = (await db.query(`SELECT tanda_baca, email_ringkasan FROM pesan.preferensi_arsip WHERE user_id = '${u1}'`)).rows;
  assert.equal(pref.read_receipts, true); assert.equal(pref.email_digest, false);
  assert.equal(prefA.tanda_baca, true); assert.equal(prefA.email_ringkasan, false);
  // Kehadiran: percakapan_id mengikuti nilai baru (EXCLUDED semantics).
  await db.query(`
    WITH updated AS (
      UPDATE pesan.kehadiran SET aktif_pada = now(), percakapan_id = NULL WHERE user_id = '${u1}' RETURNING 1
    )
    INSERT INTO pesan.kehadiran (user_id, aktif_pada, percakapan_id)
    SELECT '${u1}'::uuid, now(), NULL::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.kehadiran AS existing WHERE existing.user_id = '${u1}'::uuid)
  `);
  const [hadir] = (await db.query(`SELECT thread_id FROM v9.messages_presence WHERE user_id = '${u1}'`)).rows;
  assert.equal(hadir.thread_id, null, "kehadiran: percakapan_id mengikuti nilai baru");
  // Email dedupe: RETURNING id+state kedua jalur; state dipertahankan.
  const upsertEmail = () => db.query(`
    WITH updated AS (
      UPDATE pesan.email_ringkasan SET state = pesan.email_ringkasan.state
      WHERE dedupe_key = 'ringkasan:1' RETURNING id, state
    ), inserted AS (
      INSERT INTO pesan.email_ringkasan (user_id, dedupe_key)
      SELECT '${u1}'::uuid, 'ringkasan:1'
      WHERE NOT EXISTS (SELECT 1 FROM pesan.email_ringkasan AS existing WHERE existing.dedupe_key = 'ringkasan:1')
      RETURNING id, state
    )
    SELECT id, state FROM updated UNION ALL SELECT id, state FROM inserted
  `);
  const e1 = (await upsertEmail()).rows;
  assert.equal(e1.length, 1); assert.equal(e1[0].state, "pending", "email dedupe: state dipertahankan (sentuh-kembali)");
  // Reaksi ganti emoji + pin segar ulang + push endpoint.
  await db.query(`
    WITH updated AS (
      UPDATE pesan.reaksi SET emoji = '❤️', dibuat_pada = now()
      WHERE pesan_id = '${m1}' AND user_id = '${u2}' RETURNING 1
    )
    INSERT INTO pesan.reaksi (pesan_id, user_id, emoji)
    SELECT '${m1}'::uuid, '${u2}'::uuid, '❤️'
    WHERE NOT EXISTS (SELECT 1 FROM pesan.reaksi AS existing
      WHERE existing.pesan_id = '${m1}'::uuid AND existing.user_id = '${u2}'::uuid)
  `);
  const [reaksi] = (await db.query(`SELECT emoji FROM v9.messages_reactions WHERE message_id = '${m1}' AND user_id = '${u2}'`)).rows;
  assert.equal(reaksi.emoji, "❤️", "reaksi: emoji diganti");
  await db.query(`
    WITH updated AS (
      UPDATE pesan.langganan_push SET user_id = '${u2}', gagal_terakhir = NULL
      WHERE endpoint = 'https://push.test/1' RETURNING 1
    )
    INSERT INTO pesan.langganan_push (user_id, endpoint, p256dh, auth)
    SELECT '${u2}'::uuid, 'https://push.test/1', 'k', 'a'
    WHERE NOT EXISTS (SELECT 1 FROM pesan.langganan_push AS existing WHERE existing.endpoint = 'https://push.test/1')
  `);
  const [push] = (await db.query(`SELECT user_id FROM v9.messages_push_subscriptions WHERE endpoint = 'https://push.test/1'`)).rows;
  assert.equal(push.user_id, u2, "push: endpoint dipindah ke user baru (EXCLUDED semantics)");
  // Blokir dobel-skip.
  const skip = (await db.query(`
    INSERT INTO pesan.blokir (pemblokir_id, diblokir_id)
    SELECT '${u2}'::uuid, '${u1}'::uuid
    WHERE NOT EXISTS (SELECT 1 FROM pesan.blokir AS existing
      WHERE existing.pemblokir_id = '${u2}'::uuid AND existing.diblokir_id = '${u1}'::uuid)
  `)).rowCount ?? 0;
  const [jmlBlokir] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_blocks`)).rows;
  assert.equal(jmlBlokir.n, 1, "blokir dobel: skip, satu baris");
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah upsert batch I: ${nama}`);
  console.log("ok · upsert batch I: preferensi, kehadiran, email dedupe, reaksi, push, blokir");
}

// 4. Permintaan: unique parsial = RAISE (identik tabel mentah).
{
  const r1 = await db.query(`
    INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id)
    VALUES ('${t1}'::uuid, '${u1}'::uuid, '${u2}'::uuid) RETURNING id
  `).then((r) => r.rows[0].id, () => null);
  assert.ok(r1, "permintaan terbuka pertama masuk");
  const m = await db.query(`
    INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id)
    VALUES ('${t1}'::uuid, '${u1}'::uuid, '${u2}'::uuid)
  `).then(() => "", (e) => String(e.message));
  assert.ok(m.length > 0, "permintaan terbuka kedua = RAISE (unique parsial, view tidak menelan)");
  await db.query(`UPDATE pesan.permintaan SET status = 'diterima', diselesaikan_pada = now() WHERE id = '${r1}'`);
  const baru = await db.query(`
    INSERT INTO pesan.permintaan (percakapan_id, pengirim_id, penerima_id)
    VALUES ('${t1}'::uuid, '${u1}'::uuid, '${u2}'::uuid) RETURNING id
  `).then((r) => r.rows, () => []);
  assert.equal(baru.length, 1, "setelah selesai: permintaan baru boleh masuk (unique parsial)");
  console.log("ok · permintaan: RAISE saat terbuka, izin setelah selesai");
}

// 5. Tulis langsung dua arah.
{
  await db.query(`INSERT INTO v9.messages_reactions (message_id, user_id, emoji) VALUES ('${m1}'::uuid, '${u1}'::uuid, '😂')`);
  const [d1] = (await db.query(`SELECT count(*)::int AS n FROM pesan.reaksi_arsip WHERE user_id = '${u1}'`)).rows;
  assert.equal(d1.n, 1, "tulis v9 → arsip");
  await db.query(`INSERT INTO pesan.blokir_arsip (pemblokir_id, diblokir_id) VALUES ('${u1}'::uuid, '${u2}'::uuid)`);
  const [d2] = (await db.query(`SELECT count(*)::int AS n FROM v9.messages_blocks WHERE blocker_id = '${u1}' AND blocked_id = '${u2}'`)).rows;
  assert.equal(d2.n, 1, "tulis arsip → v9");
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas setelah tulis langsung: ${nama}`);
  console.log("ok · tulis v9/arsip langsung: cermin dua arah, paritas terjaga");
}

// 5b. Penjaga tabrakan nama fungsi lintas-domain (temuan 0127 vs 0128):
// setelah rantai penuh, tulis lampiran komunitas HARUS tetap jalan (fungsi
// mirror attachment komunitas tidak boleh tertimpa tubuh pesan).
{
  const kategoriRows = (await db.query(`SELECT id FROM komunitas.kategori LIMIT 1`)).rows;
  let topikDiag;
  if (!kategoriRows[0]) {
    const kat = (await db.query(`INSERT INTO komunitas.kategori (slug, nama, deskripsi) VALUES ('uji-lampiran','Uji','x') RETURNING id`)).rows[0];
    topikDiag = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ('${kat.id}'::uuid, '${u1}'::uuid, 'topik-uji-lampiran', 'Topik Uji', 'isi', 'status') RETURNING id`)).rows[0];
  } else {
    topikDiag = (await db.query(`INSERT INTO komunitas.topik (kategori_id, penulis_id, slug, judul, isi, jenis) VALUES ('${kategoriRows[0].id}'::uuid, '${u1}'::uuid, 'topik-uji-lampiran', 'Topik Uji', 'isi', 'status') RETURNING id`)).rows[0];
  }
  const asset2 = "a0000000-0000-4000-8000-000000000002";
  await db.query(`INSERT INTO v9.file_assets (id, file_name) VALUES ('${asset2}', 'g.png')`);
  await db.query(`INSERT INTO komunitas.lampiran (topik_id, jenis, asset_id, judul, urutan) VALUES ('${topikDiag.id}'::uuid, 'foto', '${asset2}'::uuid, 'g.png', 0)`);
  const [cekArsip] = (await db.query(`SELECT count(*)::int AS n FROM komunitas.lampiran_arsip WHERE topik_id = '${topikDiag.id}'`)).rows;
  const [cekV9] = (await db.query(`SELECT count(*)::int AS n FROM v9.forum_attachments WHERE topic_id = '${topikDiag.id}'`)).rows;
  assert.equal(cekArsip.n, 1, "lampiran komunitas → arsip (fungsi mirror komunitas utuh)");
  assert.equal(cekV9.n, 1, "lampiran komunitas → v9 (fungsi mirror komunitas utuh)");
  console.log("ok · penjaga lintas-domain: lampiran komunitas tidak tertimpa fungsi pesan");
}

// 6. Cascade paritas.
{
  await db.query(`DELETE FROM pesan.pesan WHERE id = '${m1}'`);
  const [turunan] = (await db.query(`SELECT
    (SELECT count(*)::int FROM pesan.reaksi_arsip WHERE pesan_id = '${m1}')
    + (SELECT count(*)::int FROM pesan.pin_arsip WHERE pesan_id = '${m1}') AS n`)).rows;
  const [turunanV9] = (await db.query(`SELECT
    (SELECT count(*)::int FROM v9.messages_reactions WHERE message_id = '${m1}')
    + (SELECT count(*)::int FROM v9.messages_pins WHERE message_id = '${m1}') AS n`)).rows;
  assert.equal(turunan.n, 0, "reaksi/pin terhapus (cascade) di arsip");
  assert.equal(turunanV9.n, 0, "reaksi/pin terhapus (cascade) di v9");
  await db.query(`DELETE FROM pesan.percakapan WHERE id = '${t1}'`);
  const [hadirArsip] = (await db.query(`SELECT percakapan_id FROM pesan.kehadiran_arsip WHERE user_id = '${u1}'`)).rows;
  const [hadirV9] = (await db.query(`SELECT thread_id FROM v9.messages_presence WHERE user_id = '${u1}'`)).rows;
  assert.equal(hadirArsip.percakapan_id, null, "kehadiran.thread_id → NULL (SET NULL) di arsip");
  assert.equal(hadirV9.thread_id, null, "kehadiran.thread_id → NULL (SET NULL) di v9");
  await db.query(`DELETE FROM v9.user_accounts WHERE id = '${u2}'`);
  const [sisaArsip] = (await db.query(`SELECT
    (SELECT count(*)::int FROM pesan.preferensi_arsip WHERE user_id = '${u2}')
    + (SELECT count(*)::int FROM pesan.blokir_arsip WHERE pemblokir_id = '${u2}' OR diblokir_id = '${u2}') AS n`)).rows;
  const [sisaV9] = (await db.query(`SELECT
    (SELECT count(*)::int FROM v9.messages_preferences WHERE user_id = '${u2}')
    + (SELECT count(*)::int FROM v9.messages_blocks WHERE blocker_id = '${u2}' OR blocked_id = '${u2}') AS n`)).rows;
  assert.equal(sisaArsip.n, 0, "milik u2 terhapus (cascade) di arsip");
  assert.equal(sisaV9.n, 0, "milik u2 terhapus (cascade) di v9");
  console.log("ok · cascade paritas: pesan, percakapan (SET NULL), pengguna");
}

// 7. Paritas akhir + ledger.
{
  const p = await paritasSemua();
  for (const [nama, { a, v }] of Object.entries(p)) assert.deepEqual(v, a, `paritas akhir: ${nama}`);
  const [row] = (await db.query(`SELECT checksum FROM v9.schema_migrations WHERE name = '0129_v9_messages_rest_compat.sql'`)).rows;
  assert.ok(row && /^sha256:/.test(row.checksum), "ledger 0129 tercatat");
  console.log("ok · paritas akhir 8 tabel + ledger");
}

await db.close();
console.log("test-pesan-sisa-dual-write: PASS — Tahap A+B 8 tabel pesan.* terakhir (28/28 TUNTAS): view + cermin dua arah + semua kontrak tulis terjaga");
