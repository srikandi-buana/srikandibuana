/**
 * test-arsip-schema-lama.mjs — uji migrasi 0132 (V10 §5 langkah 5, Opsi A).
 *
 * Rantai uji = sama dengan Tahap C (bootstrap + 0067–0108 + 0122–0130) lalu
 * 0131 + 0132. Cek:
 *  1. Self-registration ledger 0132.
 *  2. Skema terarsip: arsip_v8_* ada, komunitas/pesan hilang.
 *  3. Data utuh: hitungan *_arsip == backup_pra_0132.hitungan == semai pra-arsip.
 *  4. Mesin berhenti: 0 pemicu mirror_ + 0 pemicu _view_write; guard komunitas_* tetap;
 *     0 fungsi mesin v9.mirror_ / _view_write (DDL tersimpan di backup_pra_0132.objek).
 *  5. Arsip terbaca (view via nama baru) dan TIDAK dapat ditulis (read-only).
 *  6. Referensi lama = error terkendali (komunitas.* / pesan.* tidak ada).
 *  7. v9 mandiri pasca-arsip: tulis v9 tidak mengubah arsip (frozen) + rollback.
 *  8. Idempoten: run ulang 0132 tanpa error; ledger tetap 1.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const db = new PGlite();

// Skema + migrasi (rantaian sama dengan Tahap C) + 0131 + 0132.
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
const u1 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u1@arsip.test') RETURNING id")).rows[0].id;
const u2 = (await db.query("INSERT INTO v9.user_accounts (email) VALUES ('u2@arsip.test') RETURNING id")).rows[0].id;
for (const f of ["0122_v9_forum_categories_compat.sql", "0123_v9_forum_categories_tahap_b.sql", "0124_v9_forum_topics_replies_compat.sql", "0125_v9_community_social_compat.sql", "0126_v9_reports_compat.sql", "0127_v9_community_wadah_compat.sql", "0128_v9_messages_trunk_compat.sql", "0129_v9_messages_rest_compat.sql", "0130_fix_preferensi_view_write.sql", "0131_fix_v9_app_grants_compat.sql"]) {
  await db.exec(read(`../db/migrations/${f}`));
}

// Semai pra-arsip: lewat v9 langsung (mirror mengisi arsip) + lewat view lama.
const kat = (await db.query(`INSERT INTO v9.forum_categories (name, slug) VALUES ('Kategori Arsip','kategori-arsip') RETURNING id`)).rows[0].id;
const t = (await db.query(`INSERT INTO pesan.percakapan (dibuat_oleh, jenis, kunci_unik) VALUES ($1::uuid, 'pribadi', 'pribadi:u1:u2') RETURNING id`, [u1])).rows[0].id;
const m = (await db.query(`INSERT INTO pesan.pesan (percakapan_id, pengirim_id, jenis, isi) VALUES ($1::uuid, $2::uuid, 'teks', 'Halo arsip') RETURNING id`, [t, u1])).rows[0].id;
await db.query(`INSERT INTO pesan.preferensi (user_id, notifikasi_push) VALUES ($1::uuid, false)`, [u1]);
const hitungPra = {};
for (const [skema, tabel] of [["komunitas", "kategori_arsip"], ["pesan", "percakapan_arsip"], ["pesan", "pesan_arsip"], ["pesan", "preferensi_arsip"]]) {
  hitungPra[`${skema}.${tabel}`] = (await db.query(`SELECT count(*)::int AS n FROM ${skema}.${tabel}`)).rows[0].n;
}
assert.equal(hitungPra["pesan.pesan_arsip"], 1, "semai pra-arsip masuk arsip via mirror");

// ── EKSEKUSI 0132 ──
const sql0132 = read("../db/migrations/0132_arsip_skema_lama_tanpa_drop.sql");
await db.exec(sql0132);

// 1. Self-registration.
{
  const rows = (await db.query("SELECT checksum FROM v9.schema_migrations WHERE name = '0132_arsip_skema_lama_tanpa_drop.sql'")).rows;
  assert.equal(rows.length, 1, "0132 terdaftar tepat satu entri");
  assert.equal(rows[0].checksum, "sha256:arsip-skema-lama-tanpa-drop");
  console.log("ok · 1/8 self-registration ledger 0132");
}

// 2. Skema terarsip.
{
  const ada = (await db.query("SELECT nspname FROM pg_namespace WHERE nspname IN ('arsip_v8_komunitas','arsip_v8_pesan','komunitas','pesan') ORDER BY 1")).rows.map((r) => r.nspname);
  assert.deepEqual(ada, ["arsip_v8_komunitas", "arsip_v8_pesan"], "skema legacy rename menjadi arsip_v8_*");
  console.log("ok · 2/8 arsip_v8_komunitas + arsip_v8_pesan ada; komunitas/pesan hilang");
}

// 3. Data utuh (arsip == backup == semai pra-arsip).
{
  for (const [kunci, n] of Object.entries(hitungPra)) {
    const [skema, tabel] = kunci.split(".");
    const arsip = (await db.query(`SELECT count(*)::int AS n FROM arsip_v8_${skema}.${tabel}`)).rows[0].n;
    const backup = (await db.query(`SELECT jumlah FROM backup_pra_0132.hitungan WHERE skema=$1 AND tabel=$2`, [skema, tabel])).rows[0]?.jumlah;
    assert.equal(arsip, n, `arsip ${kunci} utuh`);
    assert.equal(Number(backup), n, `backup_pra_0132.hitungan ${kunci} cocok`);
  }
  const katalog = (await db.query("SELECT jenis, count(*)::int AS n FROM backup_pra_0132.objek GROUP BY jenis ORDER BY jenis")).rows;
  const peta = Object.fromEntries(katalog.map((r) => [r.jenis, r.n]));
  assert.equal(peta.view, 28, "katalog DDL: 28 view");
  assert.equal(peta.pemicu, 88, "katalog DDL: 88 pemicu (28 view_write + 28 mirror_to + 28 mirror_from + 4 guard)");
  assert.equal(peta.fungsi, 84, "katalog DDL: 84 fungsi mesin");
  console.log("ok · 3/8 data utuh (arsip == backup == semai) + katalog DDL lengkap 28/88/84");
}

// 4. Mesin berhenti; guard tetap; kunci hanya-baca aktif.
{
  const sisaMirror = (await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgname LIKE 'mirror\\_%'")).rows[0].n;
  const sisaViewWrite = (await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgname LIKE '%\\_view\\_write'")).rows[0].n;
  assert.equal(sisaMirror, 0, "nol pemicu mirror_*");
  assert.equal(sisaViewWrite, 0, "nol pemicu *_view_write");
  const guard = (await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgname LIKE 'komunitas\\_%\\_guard'")).rows[0].n;
  assert.equal(guard, 4, "4 pemicu guard komunitas_* dipertahankan");
  const kunci = (await db.query("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgname = 'arsip_hanya_baca'")).rows[0].n;
  assert.equal(kunci, 28, "28 pemicu arsip_hanya_baca terpasang di semua view arsip");
  const fnMesin = (await db.query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='v9' AND (p.proname LIKE 'mirror\\_%' OR p.proname LIKE '%\\_view\\_write')")).rows[0].n;
  assert.equal(fnMesin, 0, "nol fungsi mesin tersisa di v9");
  const fnKunci = (await db.query("SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'arsip_hanya_baca'")).rows[0].n;
  assert.equal(fnKunci, 1, "fungsi generik v9.arsip_hanya_baca ada");
  console.log("ok · 4/8 mesin kompat berhenti (0 mirror, 0 view_write, 0 fungsi mesin); 28 kunci hanya-baca + 4 guard");
}

// 5. Arsip terbaca, menolak tulis secara terbuka.
{
  const baris = (await db.query("SELECT nama FROM arsip_v8_komunitas.kategori WHERE id = $1", [kat])).rows;
  assert.equal(baris[0].nama, "Kategori Arsip", "view arsip terbaca via nama baru");
  await assert.rejects(
    db.query("INSERT INTO arsip_v8_komunitas.kategori (nama, slug) VALUES ('x','x')"),
    /hanya-baca/i,
    "tulis view arsip ditolak terbuka (hanya-baca)",
  );
  console.log("ok · 5/8 arsip terbaca; tulis view arsip ditolak terbuka (hanya-baca)");
}

// 6. Referensi lama = error terkendali.
{
  await assert.rejects(db.query("SELECT 1 FROM komunitas.kategori"), /does not exist/i, "komunitas.kategori hilang");
  await assert.rejects(db.query("SELECT 1 FROM pesan.pesan"), /does not exist/i, "pesan.pesan hilang");
  console.log("ok · 6/8 referensi lama = error terkendali");
}

// 7. v9 mandiri pasca-arsip (frozen) + rollback.
{
  const arsipSebelum = (await db.query("SELECT count(*)::int AS n FROM arsip_v8_komunitas.kategori_arsip")).rows[0].n;
  const baru = (await db.query("INSERT INTO v9.forum_categories (name, slug) VALUES ('Pasca Arsip','pasca-arsip') RETURNING id")).rows[0].id;
  const arsipSesudah = (await db.query("SELECT count(*)::int AS n FROM arsip_v8_komunitas.kategori_arsip")).rows[0].n;
  assert.equal(arsipSesudah, arsipSebelum, "arsip frozen — tulis v9 tidak mengubah arsip");
  await db.query("DELETE FROM v9.forum_categories WHERE id = $1", [baru]);
  console.log("ok · 7/8 v9 mandiri pasca-arsip (frozen) + rollback tulis");
}

// 8. Idempoten.
{
  await db.exec(sql0132);
  const n = (await db.query("SELECT count(*)::int AS n FROM v9.schema_migrations WHERE name = '0132_arsip_skema_lama_tanpa_drop.sql'")).rows[0].n;
  assert.equal(n, 1, "run ulang: ledger tetap 1");
  const masih = (await db.query("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname IN ('arsip_v8_komunitas','arsip_v8_pesan')")).rows[0].n;
  assert.equal(masih, 2, "run ulang: arsip utuh");
  console.log("ok · 8/8 idempoten (run ulang tanpa efek)");
}

console.log("PASS · test-arsip-schema-lama");
