/**
 * test-report-export.mjs — Ekspor spreadsheet XLSX/CSV (langkah 30).
 * Menguji src/lib/xlsx.ts (penulis XLSX minimal: ZIP STORED + SpreadsheetML)
 * dan src/lib/report-export.ts (CSV aman) terhadap parser ZIP independen
 * (struktur, CRC32 bitwise, konten XML) plus validasi proteksi formula CSV.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");

const xlsxLib = await import(moduleUrl(read("../src/lib/xlsx.ts")));
const exportLib = await import(moduleUrl(read("../src/lib/report-export.ts")));
const { buildXlsx, crc32 } = xlsxLib;
const { csvCell, buildCsv, exportFilename, exportHeaders } = exportLib;

/* ── 1. CRC32 (implementasi bitwise independen untuk validasi silang) ── */
function crc32Bitwise(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const sample = new TextEncoder().encode("uji crc32 penulis xlsx 12345");
assert.equal(crc32(sample), crc32Bitwise(sample), "crc32 tabel = crc32 bitwise");
assert.equal(crc32(new Uint8Array(0)), 0);
console.log("PASS 1/4 CRC32 konsisten dengan implementasi bitwise independen");

/* ── 2. ZIP: parser independen memeriksa struktur + isi ── */
function parseZip(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.notEqual(eocdOffset, -1, "tanda tangan EOCD wajib ada");
  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(eocdOffset + 4, true), 0, "disk tunggal");
  assert.equal(cdOffset + cdSize, eocdOffset, "direktori pusat menempel sebelum EOCD");

  const entries = new Map();
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i += 1) {
    assert.equal(view.getUint32(pos, true), 0x02014b50, "entri direktori pusat valid");
    const method = view.getUint16(pos + 10, true);
    const crc = view.getUint32(pos + 16, true);
    const size = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = new TextDecoder().decode(buffer.subarray(pos + 46, pos + 46 + nameLen));
    assert.equal(method, 0, "metode STORED");
    assert.equal(view.getUint32(localOffset, true), 0x04034b50, "header lokal valid");
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = buffer.subarray(dataStart, dataStart + size);
    assert.equal(data.length, size, `ukuran data ${name}`);
    assert.equal(crc32Bitwise(data), crc, `CRC32 entri ${name} valid`);
    assert.equal(view.getUint32(localOffset + 14, true), crc, `CRC header lokal = CRC direktori pusat (${name})`);
    entries.set(name, new TextDecoder().decode(data));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.equal(pos, cdOffset + cdSize, "seluruh direktori pusat terbaca");
  return entries;
}

const sheets = [
  {
    name: "Laba Rugi",
    rows: [
      ["Laporan Laba Rugi"],
      ["Periode", "2026-06-01 s.d. 2026-06-30"],
      [],
      ["Kode", "Nama Akun", "Jumlah"],
      ["4-1000", "Pendapatan & Penjualan <spesial>", 800000.5],
      ["", "Total", 800000.5],
      ["Uji formula", "=1+1", "@cmd", "-2+3", 0],
      ["Null", null, ""],
    ],
  },
  {
    name: "Neraca: tidak sah [?]",
    rows: [
      ["Aset", 1750000],
      ["Kewajiban", 150000],
    ],
  },
];

const file = new Uint8Array(buildXlsx(sheets));
const entries = parseZip(file);
assert.deepEqual(
  [...entries.keys()].sort(),
  [
    "[Content_Types].xml",
    "_rels/.rels",
    "xl/_rels/workbook.xml.rels",
    "xl/styles.xml",
    "xl/workbook.xml",
    "xl/worksheets/sheet1.xml",
    "xl/worksheets/sheet2.xml",
  ].sort(),
  "struktur paket XLSX lengkap",
);

const workbook = entries.get("xl/workbook.xml");
assert.match(workbook, /<sheet name="Laba Rugi" sheetId="1"/);
assert.match(workbook, /name="Neraca  tidak sah"/, "karakter ilegal nama lembar dibersihkan & dipotong ≤31");
assert.ok(!workbook.includes("[?]"), "karakter ilegal nama lembar hilang");
assert.match(entries.get("[Content_Types].xml"), /sheet2\.xml/);
assert.match(entries.get("xl\/_rels\/workbook.xml.rels"), /worksheets\/sheet1\.xml/);

const sheet1 = entries.get("xl/worksheets/sheet1.xml");
assert.match(sheet1, /<t xml:space="preserve">Pendapatan &amp; Penjualan &lt;spesial&gt;<\/t>/, "escape XML benar");
assert.match(sheet1, /<v>800000\.5<\/v>/, "angka menjadi angka");
assert.match(sheet1, /<t xml:space="preserve">=1\+1<\/t>/, "teks formula tetap teks literal (inlineStr)");
assert.match(sheet1, /<t xml:space="preserve">@cmd<\/t>/);
assert.ok(!sheet1.includes("<v>=1+1</v>"), "formula tidak pernah menjadi sel formula");
const sheet2 = entries.get("xl/worksheets/sheet2.xml");
assert.match(sheet2, /<t xml:space="preserve">Aset<\/t>/);
assert.match(sheet2, /<v>1750000<\/v>/);
console.log("PASS 2/4 XLSX: ZIP valid (CRC+struktur), lembar & sel sesuai, formula jadi teks literal");

/* ── 3. CSV: kutipan, BOM, CRLF, proteksi formula ── */
assert.equal(csvCell("aman"), '"aman"');
assert.equal(csvCell('kutip "ganda"'), '"kutip ""ganda"""');
assert.equal(csvCell(1234.5), "1234.5");
assert.equal(csvCell(null), '""');
assert.equal(csvCell("=SUM(A1:A9)"), '"\'=SUM(A1:A9)"', "formula diawali apostrof");
assert.equal(csvCell("+62812"), '"\'+62812"');
assert.equal(csvCell("-5"), '"\'-5"');
assert.equal(csvCell("@import"), '"\'@import"');
assert.equal(csvCell("  =1"), "\"'  =1\"", "spasi di depan formula tetap dijaga");

const csv = buildCsv([
  ["Nama", "Nilai"],
  ["=cmd|calc", 500],
]);
assert.ok(csv.startsWith("\uFEFF"), "diawali BOM");
assert.ok(csv.endsWith("\r\n"), "diakhiri CRLF");
assert.equal(csv.split("\r\n").length, 3);
assert.match(csv, /"'=cmd\|calc",500/);

assert.equal(exportFilename("Laporan Bulanan 2026-06 (final)!", "xlsx"), "Laporan-Bulanan-2026-06-final.xlsx");
assert.equal(exportFilename("///", "csv"), "laporan.csv");
const headers = exportHeaders("laporan.csv", "csv", 7);
assert.equal(headers["Content-Type"], "text/csv; charset=utf-8");
assert.match(headers["Content-Disposition"], /filename="laporan\.csv"/);
assert.equal(headers["X-Export-Row-Count"], "7");
const xlsxHeaders = exportHeaders("l.xlsx", "xlsx", 1);
assert.equal(xlsxHeaders["Content-Type"], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
console.log("PASS 3/4 CSV: kutipan RFC4180, BOM+CRLF, proteksi formula, nama berkas & header ekspor");

/* ── 4. Rute ekspor memakai lib & memuat parameter yang benar ── */
import { existsSync } from "node:fs";
for (const route of [
  "laporan-bulanan",
  "laporan",
  "neraca-saldo",
  "buku-besar",
]) {
  const path = `../src/app/app/(area)/keuangan/${route}/ekspor/route.ts`;
  assert.ok(existsSync(new URL(path, import.meta.url)), `rute ekspor ${route} wajib ada`);
  const source = read(path);
  assert.match(source, /buildXlsx/, `rute ${route} memakai penulis XLSX`);
  assert.match(source, /buildCsv/, `rute ${route} memakai pembangun CSV`);
  assert.match(source, /requireIdentity\("finance:read"\)/, `rute ${route} memerlukan identitas`);
  assert.match(source, /exportHeaders/, `rute ${route} memakai header ekspor bersama`);
}
console.log("PASS 4/4 empat rute ekspor lengkap (XLSX+CSV, autentikasi, header bersama)");
