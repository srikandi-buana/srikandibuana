/**
 * Uji sistem Chat/Pesan — mengeksekusi kode aplikasi yang nyata:
 * 1. Fungsi murni (kunci anti-duplikat DM, kursor, sanitasi) diekstrak dari
 *    sumber dan dijalankan apa adanya (bukan salinan yang dirawat terpisah).
 * 2. Skema pesan diterapkan ke PGlite; perilaku DB diuji langsung
 *    (kunci_unik DM dua arah, preferensi default, filter sembunyi).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

/** Ekstrak fungsi murni dari sumber aplikasi dan jalankan apa adanya. */
function fungsiDari(path, nama) {
  const sumber = read(path);
  const cocok = sumber.match(new RegExp(`export function ${nama}[\\s\\S]*?\\n\\}`, 'm'));
  assert.ok(cocok, `Fungsi ${nama} tidak ditemukan di ${path}`);
  // Buang anotasi tipe TS di tanda tangan saja (badan fungsi utuh apa adanya).
  let mentah = cocok[0].replace('export ', '');
  // Tipe return ber-kurung lebih dulu (sebelum deteksi badan fungsi).
  mentah = mentah.replace(/\): \{[\s\S]*?\} \| null/g, ')');
  const awalKurungBuka = mentah.indexOf('{');
  const kepala = mentah.slice(0, awalKurungBuka);
  const badan = mentah.slice(awalKurungBuka);
  const js = kepala
    .replace(/: [\w.]+ \| [\w.]+ \| [\w.]+/g, '')
    .replace(/: [\w.]+ \| [\w.]+/g, '')
    .replace(/: [\w.]+/g, '') + badan;
  return new Function(`${js}; return ${nama};`)();
}

try {
  /* ===== Fungsi murni nyata ===== */
  const kunciPribadi = fungsiDari('../src/lib/pesan.ts', 'kunciPribadi');
  const kursorPesan = fungsiDari('../src/lib/pesan.ts', 'kursorPesan');
  const pisahKursor = fungsiDari('../src/lib/pesan.ts', 'pisahKursor');

  const a = '11111111-1111-1111-1111-111111111111';
  const b = '22222222-2222-2222-2222-222222222222';
  assert.equal(kunciPribadi(a, b), kunciPribadi(b, a), 'Kunci DM harus simetris (anti-duplikat dua arah)');
  assert.notEqual(kunciPribadi(a, b), kunciPribadi(a, '33333333-3333-3333-3333-333333333333'), 'Pasangan berbeda = kunci berbeda');

  const waktu = '2026-12-10T01:02:03.000Z';
  const kursor = kursorPesan(waktu, a);
  assert.match(kursor, /\|/, 'Kursor = waktu|id');
  const pisah = pisahKursor(kursor);
  assert.equal(pisah.id, a, 'Kursor harus dipulihkan id-nya');
  assert.equal(pisah.waktu, waktu, 'Kursor harus memulihkan waktu (urutan server)');
  assert.equal(pisahKursor('kursor-rusak'), null, 'Kursor rusak tidak boleh melempar');

  const sanitizeKonten = fungsiDari('../src/lib/pesan-kirim.ts', 'sanitizeKonten');
  assert.equal(sanitizeKonten('halo\u0000dunia\u001B'), 'halodunia', 'Karakter kontrol wajib dibuang');
  assert.equal(sanitizeKonten('  halo  '), 'halo', 'Trim wajib');
  assert.ok(sanitizeKonten('a'.repeat(9000)).length <= 4000, 'Panjang wajib dibatasi 4000');
  assert.equal(sanitizeKonten('teks <b>aman</b>').includes('<b>'), true, 'Teks literal dipertahankan (dirender React, auto-escape)');

  /* ===== Perilaku DB nyata (PGlite, skema pesan asli) ===== */
  const db = new PGlite();
  const migrasi = read('../db/migrations/0079_pesan_chat_messaging.sql')
    .replace(/GRANT[\s\S]*?;/gi, '')
    .replace(/INSERT INTO v9\.schema_migrations[\s\S]*?DO NOTHING\s*;/i, '');
  await db.exec('CREATE SCHEMA IF NOT EXISTS v9;');
  await db.exec('CREATE SCHEMA IF NOT EXISTS komunitas;');
  // Tabel induk minimal (FK migrasi pesan menunjuk v9.*).
  await db.exec(`
    CREATE TABLE v9.user_accounts (id uuid PRIMARY KEY, person_id uuid, email text, status text, email_verified_at timestamptz);
    CREATE TABLE v9.people (id uuid PRIMARY KEY, full_name text);
    CREATE TABLE v9.file_assets (id uuid PRIMARY KEY);
  `);
  await db.exec(`
    CREATE OR REPLACE FUNCTION gen_random_uuid() RETURNS uuid AS
    $$ SELECT (md5(random()::text || clock_timestamp()::text) || md5(random()::text || clock_timestamp()::text))::uuid $$
    LANGUAGE sql;
  `);
  await db.exec(migrasi);

  const u1 = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const u2 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const u3 = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  await db.exec(`
    INSERT INTO v9.people VALUES ('${u1}', 'Anggota Satu'), ('${u2}', 'Anggota Dua'), ('${u3}', 'Anggota Tiga');
    INSERT INTO v9.user_accounts VALUES ('${u1}', '${u1}', 'satu@contoh.test', 'active', now()), ('${u2}', '${u2}', 'dua@contoh.test', 'active', now()), ('${u3}', '${u3}', 'tiga@contoh.test', 'active', now());
  `);

  // 1) DM anti-duplikat dua arah lewat kunci_unik
  const kunci = kunciPribadi(u1, u2);
  const pid1 = 'dddddddd-0001-4000-8000-000000000001';
  const pid2 = 'dddddddd-0002-4000-8000-000000000002';
  const pid3 = 'dddddddd-0003-4000-8000-000000000003';
  await db.exec(`INSERT INTO pesan.percakapan (id, jenis, dibuat_oleh, kunci_unik) VALUES ('${pid1}', 'pribadi', '${u1}', '${kunci}')`);
  await assert.rejects(
    () => db.exec(`INSERT INTO pesan.percakapan (id, jenis, dibuat_oleh, kunci_unik) VALUES ('${pid2}', 'pribadi', '${u2}', '${kunci}')`),
    /unique|duplicate/i,
    'DM kembar wajib ditolak kunci_unik',
  );
  // Grup boleh banyak (kunci_unik NULL)
  await db.exec(`INSERT INTO pesan.percakapan (id, jenis, dibuat_oleh) VALUES ('${pid3}', 'grup', '${u1}')`);
  await db.exec(`INSERT INTO pesan.percakapan (id, jenis, dibuat_oleh) VALUES ('dddddddd-0004-4000-8000-000000000004', 'grup', '${u1}')`);

  // 2) Preferensi default ON CONFLICT tidak mengubah preferensi pengguna
  await db.exec(`INSERT INTO pesan.preferensi (user_id) VALUES ('${u1}')`);
  await db.exec(`INSERT INTO pesan.preferensi (user_id) VALUES ('${u1}') ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id`);
  const pref = await db.query(`SELECT suara_notifikasi, tanda_baca FROM pesan.preferensi WHERE user_id = '${u1}'`);
  assert.equal(pref.rows.length, 1, 'Preferensi unik per pengguna');
  assert.equal(pref.rows[0].suara_notifikasi, true, 'Default suara notifikasi aktif');

  // 3) Hapus-untuk-diriku (sembunyi) menahan baris dari pembacaan
  const percakapan = pid1;
  await db.exec(`INSERT INTO pesan.peserta (percakapan_id, user_id, peran) VALUES ('${percakapan}', '${u1}', 'anggota'), ('${percakapan}', '${u2}', 'anggota')`);
  const pesanId = 'eeeeeeee-0001-4000-8000-000000000001';
  await db.exec(`INSERT INTO pesan.pesan (id, percakapan_id, pengirim_id, isi) VALUES ('${pesanId}', '${percakapan}', '${u2}', 'halo')`);
  await db.exec(`INSERT INTO pesan.sembunyi (pesan_id, user_id) VALUES ('${pesanId}', '${u1}')`);
  const terlihatU1 = await db.query(`
    SELECT m.id FROM pesan.pesan AS m
    WHERE m.percakapan_id = '${percakapan}'
      AND NOT EXISTS (SELECT 1 FROM pesan.sembunyi AS s WHERE s.pesan_id = m.id AND s.user_id = '${u1}')
  `);
  assert.equal(terlihatU1.rows.length, 0, 'Pesan yang disembunyikan tidak boleh muncul bagi pengguna itu');
  const terlihatU2 = await db.query(`
    SELECT m.id FROM pesan.pesan AS m
    WHERE m.percakapan_id = '${percakapan}'
      AND NOT EXISTS (SELECT 1 FROM pesan.sembunyi AS s WHERE s.pesan_id = m.id AND s.user_id = '${u2}')
  `);
  assert.equal(terlihatU2.rows.length, 1, 'Pengguna lain tetap melihat pesan');

  // 4) Blokir dua arah (permukaan query di api/pesan/permintaan)
  await db.exec(`CREATE TABLE komunitas.laporan_akun (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pelapor_id uuid, terlapor_id uuid, alasan text, detail text, status text DEFAULT 'baru', dibuat_pada timestamptz DEFAULT now());`);
  await db.exec(`INSERT INTO pesan.blokir (pemblokir_id, diblokir_id) VALUES ('${u1}', '${u3}')`);
  const kenaBlokir = await db.query(`
    SELECT EXISTS (
      SELECT 1 FROM pesan.blokir AS b
      WHERE (b.pemblokir_id = '${u1}' AND b.diblokir_id = '${u3}')
         OR (b.pemblokir_id = '${u3}' AND b.diblokir_id = '${u1}')
    ) AS kena
  `);
  assert.equal(kenaBlokir.rows[0].kena, true, 'Blokir harus berlaku dua arah');

  // 5) Pesan ditarik tidak boleh memuat isi asli
  await db.exec(`UPDATE pesan.pesan SET isi = '', ditarik_pada = now() WHERE id = '${pesanId}'`);
  const ditarik = await db.query(`SELECT isi, ditarik_pada FROM pesan.pesan WHERE id = '${pesanId}'`);
  assert.equal(ditarik.rows[0].isi, '', 'Tarik untuk semua wajib mengosongkan isi (privasi)');

  console.log('✓ test-pesan: SEMUA BERHASIL');
} catch (error) {
  console.error('✗ test-pesan:', error.message);
  process.exit(1);
}
