// test-dokumen-t2 — mandata Document Center T2 (rancangan §7; #D2=C, #D5=A, §C)
//
// Membuktikan TANPA server:
//   1. validateZipArchive (parser mandiri tanpa dependensi): menolak path
//      traversal, path absolut, byte NUL, executable, arsip bersarang, entri
//      terenkripsi, ZIP bomb (rasio & total), arsip kosong, struktur rusak,
//      entri berlebih, ZIP64; menerima ZIP wajar; syarat entri mimetype ODF;
//   2. verifyFileSignature T2: OLE2 (DOC/XLS/PPT), ZIP/ODF magic, CSV UTF-8
//      tanpa NUL — dan menolak palsunya;
//   3. allowlist dokumen menerima tipe baru TETAPI allowlist GLOBAL tidak
//      berubah (zip/doc lawas/csv tetap ditolak layanan bersama);
//   4. kontrak sumber: route memvalidasi setiap kontainer ZIP di konteks dokumen,
//      deteksi duplikat sha256 HANYA pada berkas yang terlihat pengunggah +
//      allow_duplicate sadar + 409 jujur; tanpa migrasi baru (duplikat memakai
//      kolom sha256 yang sudah ada).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

async function importTsModule(rel) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const cacheDir = path.join(root, ".cache");
  mkdirSync(cacheDir, { recursive: true });
  const dbStub = path.join(cacheDir, "db-stub-dokumen-t2.mjs");
  writeFileSync(dbStub, "export function getV9Sql(){throw new Error('db-stub');}\nexport function rowsFromResult(){return [];}\n", "utf8");
  let source = read(rel);
  source = source.replace(/^import "server-only";\s*$/m, "");
  source = source.replace(/from "@\/lib\/db"/g, `from ${JSON.stringify(pathToFileURL(dbStub).href)}`);
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const target = path.join(cacheDir, `dokumen-t2-${path.basename(rel, ".ts")}.mjs`);
  writeFileSync(target, transpiled, "utf8");
  return import(pathToFileURL(target).href);
}

const { validateZipArchive, ZIP_LIMITS } = await importTsModule("src/lib/zip-validation.ts");
const cloudinary = await importTsModule("src/lib/cloudinary-files.ts");

// --- Pembuat ZIP manual (metode simpan/STORED; CRC tidak diperiksa validator) ---
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const data = entry.data ?? Buffer.alloc(0);
    const flags = entry.flags ?? 0;
    const method = entry.method ?? 0;
    const declaredUncompressed = entry.declaredUncompressed ?? data.length;
    const declaredCompressed = entry.declaredCompressed ?? data.length;
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(0, 14); // CRC (tidak diperiksa)
    local.writeUInt32LE(declaredCompressed, 18);
    local.writeUInt32LE(declaredUncompressed, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(0, 16); // CRC
    central.writeUInt32LE(declaredCompressed, 20);
    central.writeUInt32LE(declaredUncompressed, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, centralBuf, eocd]));
}

// --- 1: validateZipArchive ---
const okZip = makeZip([{ name: "dokumen.txt", data: Buffer.from("isi dokumen") }]);
assert.equal(validateZipArchive(okZip).ok, true, "ZIP wajar harus lolos");
assert.deepEqual(validateZipArchive(okZip).entries.map((e) => e.name), ["dokumen.txt"]);

const tolak = (bytes, needle, label) => {
  const verdict = validateZipArchive(bytes);
  assert.equal(verdict.ok, false, label + " harus ditolak");
  assert.ok(verdict.reason.includes(needle), `${label}: alasan harus memuat "${needle}", aktual: ${verdict.reason}`);
};
tolak(makeZip([{ name: "../jahat.txt", data: Buffer.from("x") }]), "traversal", "path traversal ../");
tolak(makeZip([{ name: "a/../../jahat.txt", data: Buffer.from("x") }]), "traversal", "traversal bersarang");
tolak(makeZip([{ name: "/etc/passwd", data: Buffer.from("x") }]), "path absolut", "path absolut POSIX");
tolak(makeZip([{ name: "C:\\ Windows\\x.txt", data: Buffer.from("x") }]), "path absolut", "path absolut drive");
tolak(makeZip([{ name: "rahasia\u0000.txt", data: Buffer.from("x") }]), "NUL", "byte NUL di nama");
tolak(makeZip([{ name: "virus.exe", data: Buffer.from("MZ") }]), "executable", "executable .exe");
tolak(makeZip([{ name: "skrip.PS1", data: Buffer.from("x") }]), "executable", "executable .PS1 (case-insensitive)");
tolak(makeZip([{ name: "dalam.zip", data: Buffer.from("x") }]), "bersarang", "arsip bersarang .zip");
tolak(makeZip([{ name: "dalam.7z", data: Buffer.from("x") }]), "bersarang", "arsip bersarang .7z");
tolak(makeZip([{ name: "x.txt", data: Buffer.from("x"), flags: 0x1 }]), "terenkripsi", "entri terenkripsi");
tolak(makeZip([{ name: "x.txt", data: Buffer.from("x"), method: 12 }]), "kompresi", "metode kompresi tak didukung");
tolak(makeZip([]), "kosong", "arsip kosong");
tolak(new Uint8Array(Buffer.from("bukan zip sama sekali, hanya teks biasa yang panjang")), "tanda tangan", "bukan ZIP");
const rusak = Buffer.from(okZip); rusak[rusak.length - 20] ^= 0xff;
tolak(new Uint8Array(rusak), "rusak", "EOCD dirusak");
const banyakEntri = makeZip(Array.from({ length: ZIP_LIMITS.maxEntries + 1 }, (_, i) => ({ name: `f${i}.txt`, data: Buffer.from("x") })));
tolak(banyakEntri, "terlalu banyak entri", "entri berlebih");
tolak(makeZip([{ name: "bom.txt", data: Buffer.from("x"), declaredCompressed: 1024, declaredUncompressed: 10 * 1024 * 1024 }]), "ZIP bomb", "rasio kompresi (ZIP bomb)");
tolak(makeZip([
  { name: "a.bin", data: Buffer.from("x"), declaredUncompressed: 40 * 1024 * 1024, declaredCompressed: 40 * 1024 * 1024 },
  { name: "b.bin", data: Buffer.from("x"), declaredUncompressed: 40 * 1024 * 1024, declaredCompressed: 40 * 1024 * 1024 },
]), "ekstrak", "total ekstrak berlebih");
// ZIP64: EOCD dengan 0xFFFF pada totalEntries.
const zip64 = Buffer.from(okZip); zip64.writeUInt16LE(0xffff, zip64.length - 12);
tolak(new Uint8Array(zip64), "ZIP64", "ZIP64 ditolak jujur");
// ODF: wajib entri mimetype.
const odfOk = makeZip([
  { name: "mimetype", data: Buffer.from("application/vnd.oasis.opendocument.text") },
  { name: "content.xml", data: Buffer.from("<x/>") },
]);
assert.equal(validateZipArchive(odfOk, { requireOdfMimetype: true }).ok, true, "ODF dgn entri mimetype lolos");
{
  const verdict = validateZipArchive(makeZip([{ name: "content.xml", data: Buffer.from("<x/>") }]), { requireOdfMimetype: true });
  assert.equal(verdict.ok, false, "ODF tanpa mimetype harus ditolak");
  assert.ok(verdict.reason.includes("mimetype"));
}

// --- 2: verifyFileSignature T2 ---
const ole2 = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from("sisa dokumen")]);
const fakeFile = (type, bytes) => ({ type, size: bytes.length, name: "x", arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
for (const mime of ["application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint"]) {
  await cloudinary.verifyFileSignature(fakeFile(mime, ole2)); // tidak throw = lolos
  await assert.rejects(() => cloudinary.verifyFileSignature(fakeFile(mime, Buffer.from("bukan ole2"))), /tidak cocok/, `${mime} palsu harus ditolak`);
}
await cloudinary.verifyFileSignature(fakeFile("application/zip", Buffer.from(okZip)));
await cloudinary.verifyFileSignature(fakeFile("application/vnd.oasis.opendocument.text", Buffer.from(odfOk)));
await assert.rejects(() => cloudinary.verifyFileSignature(fakeFile("application/zip", Buffer.from("bukan zip"))), /tidak cocok/);
await cloudinary.verifyFileSignature(fakeFile("text/csv", Buffer.from("nama;nilai\na;1\n", "utf8")));
await assert.rejects(() => cloudinary.verifyFileSignature(fakeFile("text/csv", Buffer.from([0x61, 0x00, 0x62]))), /tidak cocok/, "CSV dgn NUL ditolak");
await assert.rejects(() => cloudinary.verifyFileSignature(fakeFile("text/csv", Buffer.from([0xff, 0xfe, 0xfd]))), /tidak cocok/, "CSV bukan UTF-8 ditolak");

// --- 3: allowlist baru vs global ---
for (const mime of ["application/zip", "application/msword", "text/csv", "application/vnd.oasis.opendocument.text"]) {
  assert.equal(cloudinary.isAllowedDocumentCenterFile({ type: mime, size: 10, name: "x" }), true, `dokumen menerima ${mime}`);
  assert.equal(cloudinary.isAllowedFile({ type: mime, size: 10, name: "x" }), false, `GLOBAL tetap menolak ${mime} (layanan bersama tak berubah)`);
}

// --- 4: kontrak sumber route & UI ---
const route = read("src/app/api/files/route.ts");
assert.match(route, /if \(documentCenterContext && ZIP_CONTAINER_MIMES\.has\(submitted\.type\)\)/, "setiap kontainer ZIP divalidasi di konteks dokumen");
assert.match(route, /validateZipArchive\(bytes, \{ requireOdfMimetype: isOdfMime\(submitted\.type\) \}\)/, "validasi struktur dijalankan atas BYTE, bukan ekstensi");
assert.ok(route.includes("Validasi struktur ≠ antivirus; malware scan tidak tersedia (#D2=C, jujur)."), "batas jujur tercatat di kode");
assert.match(route, /form\.get\("allow_duplicate"\) \?\? ""\) !== "true"/, "duplikat boleh disengaja secara sadar");
assert.match(route, /asset\.sha256 = \$\{contentSha256\}/, "deteksi duplikat memakai sha256");
assert.match(route, /asset\.uploaded_by = \$\{identity\.userId\}[\s\S]*?asset\.scope_kind = 'organization'[\s\S]*?asset\.scope_kind = 'field'/, "duplikat HANYA dicari di lingkup yang terlihat pengunggah (anti bocor, §G)");
assert.match(route, /409,\s*\)/, "duplikat ditolak 409 dgn pesan jujur");
assert.ok(route.includes("'zip_validated', ${zipValidated}::boolean, 'sha256', ${contentSha256}::text"), "audit mencatat validasi arsip + sha256");
assert.ok(!/CREATE TABLE/i.test(route), "tanpa tabel baru (§M)");
const page = read("src/app/app/(area)/berkas/page.tsx");
const dialog = read("src/components/document-upload-dialog.tsx"); // formulir unggah pindah ke dialog (redesign §3C)
assert.ok(page.includes("<DocumentUploadDialog />"), "halaman merender dialog unggah");
assert.ok(dialog.includes('accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.odt,.ods,.odp,.zip"'), "accept UI memuat tipe dokumen baru");
assert.ok(dialog.includes("validasi struktur, bukan antivirus"), "UI jujur: validasi struktur ≠ antivirus");
assert.ok(dialog.includes("terdeteksi sebagai duplikat"), "UI menyebut deteksi duplikat");
assert.ok(!page.includes("menyusul setelah validasi signature tersedia"), "teks 'menyusul (T2)' sudah diganti karena T2 hadir");

console.log("OK test-dokumen-t2: validasi ZIP (traversal/absolut/NUL/executable/bersarang/enkripsi/bomb/kosong/rusak/berlebih/ZIP64/ODF) + signature OLE2/ZIP/CSV + allowlist baru tanpa mengubah global + duplikat terbukti.");
