import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const compiled = ts.transpileModule(read('../src/lib/secretariat-import.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { parseSecretariatImport, validateImportUpload, IMPORT_MAX_FILE_BYTES } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

// ── 1. Parser: surat undangan (bentuk nyata ekstraksi PDF) ──
const undangan = `KELOMPOK WANITA TANI (KWT)
SRIKANDI BUANA
Desa Ngadimulyo, Kecamatan Kedu, Kabupaten
Temanggung, Jawa Tengah, Indonesia
Temanggung, 24 November 2026
Nomor : 006/KWT-SB/XI/2026
Sifat : Biasa
Lampiran : -
Hal : Undangan Sosialisasi Penguatan Organisasi Kelompok
Kepada Yth.
Fasilitator Rainforest Alliance
di Tempat
Dengan hormat,
Sehubungan dengan upaya penguatan kelembagaan serta tertib administrasi dan legalitas
Kelompok Wanita Tani (KWT) "Srikandi Buana" Desa Ngadimulyo, kami bermaksud mengadakan
sosialisasi penguatan organisasi kelompok.
Hari, tanggal : Jum’at, 27 November 2026
Waktu : 13.00 WIB - Selesai
Tempat : Gedung Balai Dusun Gintung Ngadimulyo
Agenda : 1. Penguatan struktur organisasi dan administrasi kelompok.
2. Pembahasan proses pengurusan legalitas kelompok lanjutan.
3. Diskusi program kerja ke depan.
4. Sarasehan: Motivasi Bersama Mitra Rainforest Alliance / Care Peduli
Mengingat pentingnya acara tersebut bagi perkembangan kelompok kami, besar harapan kami agar
Bapak berkenan hadir dan memberikan motivasi serta masukan kepada para anggota.
Demikian surat ini kami sampaikan.
Ketua,
KWT Srikandi Buana
Novi Ema Saputri
Sekretaris,
KWT Srikandi Buana
Ida Mulyani`;

const dSurat = parseSecretariatImport(undangan);
assert.equal(dSurat.kind, 'surat-keluar', 'surat undangan dikenali');
assert.equal(dSurat.number, '006/KWT-SB/XI/2026');
assert.equal(dSurat.letterDate, '2026-11-24');
assert.equal(dSurat.meetingDate, '2026-11-27');
assert.equal(dSurat.subject, 'Undangan Sosialisasi Penguatan Organisasi Kelompok');
assert.equal(dSurat.counterpart, 'Fasilitator Rainforest Alliance');
assert.equal(dSurat.timeLabel, '13.00 WIB - Selesai');
assert.equal(dSurat.location, 'Gedung Balai Dusun Gintung Ngadimulyo');
assert.match(dSurat.meetingDescription, /^1\. Penguatan struktur/);
assert.match(dSurat.meetingDescription, /\n4\. Sarasehan/);
assert.equal(dSurat.meetingDescription.split('\n').length, 4, 'empat butir agenda terbaca');
assert.equal(dSurat.missing.length, 0, 'tidak ada isian hilang pada surat lengkap');

// ── 2. Parser: materi pertemuan ──
const materi = `KELOMPOK WANITA TANI (KWT)
SRIKANDI BUANA
Halaman 1
MATERI PERTEMUAN DAN PENDAMPINGAN
Penguatan Organisasi dan Legalitas Kelompok
Jum’at, 27 November 2026 · 13.00 WIB – selesai · Gedung Balai Dusun Gintung Ngadimulyo
1. Tujuan Pertemuan
Pertemuan ini diadakan agar seluruh anggota bersama-sama:
2. Penguatan Struktur Organisasi dan Administrasi Kelompok
2.1 Struktur dan tugas pengurus
3. Pembahasan Proses Pengurusan Legalitas Kelompok Lanjutan
3.1 Mengapa legalitas penting
4. Diskusi Program Kerja ke Depan
5. Motivasi Bersama Mitra (Rainforest Alliance dan Care Peduli)
6. Kesimpulan dan Tindak Lanjut`;

const dMateri = parseSecretariatImport(materi);
assert.equal(dMateri.kind, 'materi-rapat', 'materi pertemuan dikenali');
assert.equal(dMateri.meetingDate, '2026-11-27');
assert.equal(dMateri.meetingTitle, 'Penguatan Organisasi dan Legalitas Kelompok');
assert.match(dMateri.documentTitle, /^Materi Pertemuan dan Pendampingan/);
assert.match(dMateri.meetingDescription, /1\. Tujuan Pertemuan/);
assert.match(dMateri.meetingDescription, /6\. Kesimpulan dan Tindak Lanjut/);
assert.equal(dMateri.missing.length, 0);

// ── 3. Parser: kualifikasi jujur ──
const kabur = parseSecretariatImport('Sebuah dokumen tanpa format yang dikenal sama sekali.');
assert.equal(kabur.kind, 'tidak-dikenal', 'format tak dikenal tidak dipaksakan');
assert.ok(kabur.notes.join(' ').includes('Periksa kembali'), 'catatan kualifikasi selalu hadir');
const suratKosong = parseSecretariatImport('Nomor : 001/X/2026\nHal : Undangan rapat\nKepada Yth.\nBapak Kepala Desa');
assert.deepEqual(suratKosong.missing, ['Tanggal surat'], 'isian hilang dilaporkan apa adanya');

// ── 4. Validasi berkas ──
assert.equal(validateImportUpload({ fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10 }), null);
assert.ok(validateImportUpload({ fileName: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 10 }));
assert.ok(validateImportUpload({ fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: IMPORT_MAX_FILE_BYTES + 1 }));
assert.ok(validateImportUpload({ fileName: '', mimeType: 'application/pdf', sizeBytes: 10 }));

// ── 5. SQL aksi impor dijalankan nyata di PGlite ──
const org = '10000000-0000-4000-8000-000000000001';
const actor = '20000000-0000-4000-8000-000000000001';
const db = new PGlite();
function query(path, context, fn) {
  let source = read(path);
  if (fn) source = source.slice(source.indexOf(`export async function ${fn}(`));
  const match = source.match(/await sql`([\s\S]*?)`/);
  assert.ok(match, `template SQL ditemukan untuk ${fn}`);
  const params = [];
  const text = match[1].replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), `konteks tersedia untuk ${key}`);
    params.push(context[key]);
    return `$${params.length}`;
  });
  return db.query(text, params);
}

const fileBytes = Buffer.from('%PDF-1.4 isi berkas impor uji', 'utf8');
const sha256 = createHash('sha256').update(fileBytes).digest('hex');
const base = {
  'identity.organizationId': org,
  'identity.userId': actor,
  'identity.name': 'Administrator Srikandi Buana',
  'upload.fileName': 'undangan-uji.pdf',
  'upload.mimeType': 'application/pdf',
  'upload.bytes': fileBytes,
  number: '006/KWT-SB/XI/2026',
  subject: 'Undangan Sosialisasi Penguatan Organisasi Kelompok',
  counterpart: 'Fasilitator Rainforest Alliance',
  letterDate: '2026-11-24',
  assignee: 'Sekretaris',
  meetingTitle: 'Sosialisasi Penguatan Organisasi Kelompok',
  meetingDate: '2026-11-27',
  timeLabel: '13.00 WIB - Selesai',
  location: 'Gedung Balai Dusun Gintung Ngadimulyo',
  meetingDescription: '1. Penguatan struktur organisasi\n2. Pembahasan legalitas',
  meetingType: 'anggota',
  documentTitle: 'Surat Undangan Sosialisasi Penguatan Organisasi Kelompok',
  documentDescription: 'Arsip PDF dari surat.',
};

try {
  await db.exec(`CREATE ROLE v9_app;
    CREATE SCHEMA v9;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY, timezone text, status text);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.people(id uuid PRIMARY KEY);
    CREATE TABLE v9.memberships(id uuid PRIMARY KEY);
    CREATE TABLE v9.organization_units(id uuid, organization_id uuid, unit_key text, PRIMARY KEY (id, organization_id));
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY, organization_id uuid, actor_user_id uuid, action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb);`);
  await db.query("INSERT INTO v9.organizations VALUES ($1,'Asia/Jakarta','active')", [org]);
  await db.query('INSERT INTO v9.user_accounts VALUES ($1)', [actor]);
  await db.exec(read('../db/migrations/0005_secretariat_letters.sql'));
  await db.exec(read('../db/migrations/0006_secretariat_meetings_minutes_attendance.sql'));
  await db.exec(read('../db/migrations/0008_secretariat_document_register_and_files.sql'));
  await db.exec(read('../db/migrations/0041_secretariat_document_source_links.sql'));
  await db.exec(read('../db/migrations/0043_shared_cloudinary_file_service.sql'));

  // Impor surat + rapat terkait + arsip dalam satu pendaftaran.
  assert.equal((await query('../src/app/actions/secretariat-import.ts', base, 'registerImportedLetterWithFile')).rows.length, 1);
  const letter = (await db.query("SELECT * FROM v9.secretariat_letters WHERE number = '006/KWT-SB/XI/2026'")).rows[0];
  assert.equal(letter.direction, 'keluar');
  assert.equal(letter.letter_date.toISOString().slice(0, 10), '2026-11-24');
  assert.equal(letter.status, 'baru', 'status bawaan pendaftaran, bukan klaim selesai');
  const meeting = (await db.query('SELECT * FROM v9.secretariat_meetings')).rows[0];
  assert.equal(meeting.meeting_date.toISOString().slice(0, 10), '2026-11-27');
  assert.equal(meeting.status, 'scheduled');
  assert.equal(meeting.location, 'Gedung Balai Dusun Gintung Ngadimulyo');
  const minutes = (await db.query('SELECT * FROM v9.secretariat_minutes WHERE meeting_id = $1', [meeting.id])).rows[0];
  assert.equal(minutes.status, 'draft', 'draf notulen otomatis tersedia');
  const doc = (await db.query("SELECT * FROM v9.secretariat_documents WHERE category = 'Surat'")).rows[0];
  assert.equal(doc.source_letter_id, letter.id, 'dokumen tertaut ke sumber surat');
  assert.equal(doc.source_meeting_id, null);
  assert.equal(doc.status, 'draft');
  const file = (await db.query('SELECT * FROM v9.secretariat_document_files WHERE document_id = $1', [doc.id])).rows[0];
  assert.equal(file.size_bytes, fileBytes.length);
  assert.equal(file.sha256, sha256);
  const roundtrip = (await db.query('SELECT encode(file_data, \'escape\') AS isi FROM v9.secretariat_document_files WHERE id = $1', [file.id])).rows[0];
  assert.equal(roundtrip.isi, fileBytes.toString('latin1'), 'bytea berkas utuh');
  const audits = (await db.query('SELECT action FROM v9.audit_events ORDER BY id')).rows.map((r) => r.action).sort();
  assert.deepEqual(audits, [
    'secretariat_document.registered',
    'secretariat_letter.registered',
    'secretariat_meeting.created',
  ], 'jejak audit lengkap');

  // Surat tanpa rincian acara tidak membuat rapat.
  assert.equal((await query('../src/app/actions/secretariat-import.ts', {
    ...base, number: '007/KWT-SB/XI/2026', meetingTitle: '', meetingDate: '', meetingDescription: '',
  }, 'registerImportedLetterWithFile')).rows.length, 1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.secretariat_meetings')).rows[0].n, 1, 'rapat hanya dibuat bila diminta');

  // Nomor kembar ditolak indeks unik.
  await assert.rejects(
    query('../src/app/actions/secretariat-import.ts', base, 'registerImportedLetterWithFile'),
    /unique/i,
    'duplikat nomor surat ditolak',
  );

  // Impor bahan pertemuan: rapat + arsip bertaut sumber rapat.
  assert.equal((await query('../src/app/actions/secretariat-import.ts', {
    ...base,
    meetingTitle: 'Penguatan Organisasi dan Legalitas Kelompok',
    meetingDate: '2026-11-27',
    meetingType: 'anggota',
    documentTitle: 'Materi Pertemuan dan Pendampingan Penguatan Organisasi dan Legalitas Kelompok',
    'upload.fileName': 'materi-uji.pdf',
  }, 'registerImportedMeetingWithFile')).rows.length, 1);
  const materiDoc = (await db.query("SELECT * FROM v9.secretariat_documents WHERE category = 'Publikasi'")).rows[0];
  assert.ok(materiDoc.source_meeting_id, 'dokumen bahan tertaut ke sumber rapat');
  assert.equal(materiDoc.source_letter_id, null);
  const meetings = (await db.query('SELECT count(*)::int AS n FROM v9.secretariat_meetings')).rows[0].n;
  assert.equal(meetings, 2, 'impor bahan menambah satu rapat');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.secretariat_document_files")).rows[0].n, 3, 'setiap pendaftaran menyimpan satu berkas arsip');

  process.stdout.write('test-secretariat-import: PASS\n');
} finally {
  await db.close();
}
