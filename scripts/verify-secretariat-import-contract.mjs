import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const exists = path => existsSync(new URL(path, import.meta.url));

assert.ok(exists('../src/app/app/(area)/sekretariat/impor/page.tsx'), 'halaman impor tersedia');
assert.ok(exists('../src/app/app/(area)/sekretariat/impor/import-client.tsx'), 'klien impor tersedia');

const actions = read('../src/app/actions/secretariat-import.ts');
assert.ok(actions.includes('"use server"'), 'aksi impor berjalan di server');
assert.ok(actions.includes('requireIdentity("secretariat:read")'), 'analisis memerlukan sesi sah');
assert.ok(actions.includes('requireIdentity("secretariat:letters:write")'), 'pendaftaran surat dijaga izin surat');
assert.ok(actions.includes('requireIdentity("secretariat:meetings:write")'), 'pendaftaran rapat dijaga izin rapat');
assert.ok(actions.includes('IMPORT_MAX_FILE_BYTES'), 'batas ukuran berkas ditegakkan');
assert.ok(actions.includes('validateImportUpload'), 'validasi berkas dipakai sebelum mengurai');
assert.ok(actions.includes('secretariat_letter.registered') && actions.includes('secretariat_meeting.created') && actions.includes('secretariat_document.registered'), 'jejak audit mengikuti aksi aplikasi');
assert.ok(actions.includes('source_letter_id') && actions.includes('source_meeting_id'), 'dokumen tertaut sumber surat/rapat');
assert.ok(actions.includes('octet_length') && actions.includes('encode(sha256'), 'ukuran dan checksum dihitung dari bytes sebenarnya');
assert.ok(!/DROP\s+TABLE|DELETE\s+FROM/i.test(actions), 'aksi impor tidak menghapus data');

const lib = read('../src/lib/secretariat-import.ts');
assert.ok(lib.includes('"surat-keluar"') && lib.includes('"materi-rapat"') && lib.includes('"tidak-dikenal"'), 'tiga jenis impor didefinisikan');
assert.ok(lib.includes('Periksa kembali seluruh isian sebelum mendaftarkan'), 'kualifikasi jujur selalu ditampilkan');
assert.ok(lib.includes('missing.push'), 'isian yang tidak terbaca dilaporkan, bukan dikarang');
assert.ok(lib.includes('application/pdf'), 'hanya PDF yang diterima');

const page = read('../src/app/app/(area)/sekretariat/impor/page.tsx');
assert.ok(page.includes('Impor dokumen') && page.includes('Periksa kembali'), 'halaman menjelaskan sifat draf');
const client = read('../src/app/app/(area)/sekretariat/impor/import-client.tsx');
assert.ok(client.includes('accept="application/pdf"'), 'pemilih berkas membatasi PDF');
assert.ok(client.includes('Kualifikasi'), 'kualifikasi tampil bagi operator');
assert.ok(client.includes('registerImportedLetterWithFile') && client.includes('registerImportedMeetingWithFile'), 'kedua jalur pendaftaran terpakai');

const apps = read('../src/config/apps.ts');
assert.ok(apps.includes('{ label: "Impor Dokumen", href: "/app/sekretariat/impor" }'), 'tautan impor hadir di navigasi sekretariat');

process.stdout.write('verify-secretariat-import-contract: PASS\n');
