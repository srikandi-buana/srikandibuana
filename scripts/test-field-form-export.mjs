/**
 * test-field-form-export.mjs — ekspor dinamis jawaban formulir (CSV).
 *
 * Membuktikan penyusunan kolom gabungan lintas versi skema (label dari versi
 * terbaru), format nilai per tipe isian, pelepasan karakter khusus CSV, dan
 * label versi skema pada setiap baris — tanpa menebak data yang tidak ada.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');

const { formExportColumns, buildFormExportCsv } = await import(moduleUrl(read('../src/lib/field-form-export.ts')));

/* ── 1. kolom gabungan lintas versi, label dari versi terbaru ────────── */
const versi = [
  {
    version_no: 1,
    schema_fields: [
      { key: 'nama', label: 'Nama', type: 'text', required: true, options: [] },
      { key: 'jumlah', label: 'Jumlah lama', type: 'number', required: false, options: [] },
    ],
  },
  {
    version_no: 2,
    schema_fields: [
      { key: 'nama', label: 'Nama lengkap', type: 'text', required: true, options: [] },
      { key: 'status', label: 'Status', type: 'pilihan', required: true, options: ['Aktif', 'Cuti'] },
    ],
  },
];
const kolom = formExportColumns(versi);
assert.deepEqual(kolom.map((k) => k.key), ['nama', 'jumlah', 'status'], 'gabungan kunci lintas versi, urut versi');
assert.equal(kolom[0].label, 'Nama lengkap', 'label diambil dari versi terbaru yang mendefinisikannya');
assert.equal(kolom[1].label, 'Jumlah lama', 'kunci hanya ada di versi lama tetap tampil dengan labelnya');
console.log('ok · kolom gabungan lintas versi skema');

/* ── 2. format nilai per tipe + label versi per baris ────────────────── */
const csv = buildFormExportCsv(
  [...kolom, { key: 'centang', label: 'Setuju', type: 'centang' }],
  [
    {
      version_no: 1,
      respondent_name: 'Siti Aminah',
      created_at: '2026-12-13 09:30',
      answers: { nama: 'Siti', jumlah: 12, centang: true },
    },
    {
      version_no: 2,
      respondent_name: null,
      created_at: '2026-12-13 10:00',
      answers: { nama: 'Budi "B"', status: 'Aktif', centang: false, kunci_asing: 'abaikan' },
    },
  ],
);
const baris = csv.split('\r\n');
assert.ok(csv.startsWith('\uFEFF'), 'CSV diawali BOM untuk lembar kerja');
assert.equal(baris[0], '\uFEFF"waktu","responden","versi_skema","Nama lengkap","Jumlah lama","Status","Setuju"');
assert.equal(baris[1], '"2026-12-13 09:30","Siti Aminah","Versi 1","Siti","12","","Ya"');
assert.equal(baris[2], '"2026-12-13 10:00","","Versi 2","Budi ""B""","","Aktif","Tidak"');
assert.ok(!csv.includes('kunci_asing'), 'kunci di luar skema tidak ikut terekspor');
assert.ok(!csv.includes('undefined'), 'nilai kosong tidak pernah tertulis sebagai undefined');
console.log('ok · format nilai, pelepasan tanda kutip, label versi per baris');

/* ── 3. jawaban versi lama tetap terbaca pada kolom yang sama ────────── */
const barisPertama = baris[1];
assert.ok(barisPertama.includes('"12"'), 'jawaban versi 1 (jumlah) tetap terekspor di kolom gabungan');
console.log('ok · jawaban versi lama terbaca di kolom gabungan');

/* ── 4. tanpa jawaban → hanya baris kepala ──────────────────────────── */
const csvKosong = buildFormExportCsv(kolom, []);
assert.equal(csvKosong.split('\r\n').filter(Boolean).length, 1, 'hanya baris kepala');
console.log('ok · ekspor kosong = kepala saja');

console.log('test-field-form-export: PASS (4 blok)');
