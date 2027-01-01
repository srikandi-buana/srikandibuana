// test-dokumen-klasifikasi — mandata Document Center T1
// (docs/v10/DOKUMEN_CENTER_RANCANGAN.md §4 §8 §9; DP #D1/#D3/#D5/#D8 disetujui
// user via "lanjut" 2026-12-24).
//
// Membuktikan TANPA server:
//   1. allowlist dokumen-saja Pusat Berkas; media & executable DITOLAK.
//      (T2, menyusul di branch lain: DOC/XLS/PPT/ODF/CSV/ZIP KINI DITERIMA karena
//      validator signature + validasi struktur ZIP sudah ada — #D5=A terealisasi.
//      Kontrak diperbarui SENGAJA; yang tetap ditolak = media & executable.)
//   2. kelas yang dapat dipilih T1 = publik/anggota/internal — 'mitra' TIDAK
//      dapat dipilih sebelum ruang kerja mitra ditetapkan (#D3/#E5);
//   3. migrasi 0133 aditif + NULLable + idempoten + self-registration + TANPA
//      backfill massal (baris lama tetap "belum terklasifikasi", #D1);
//   4. kontrak sumber: server memvalidasi konteks dokumen + kelas (bukan hanya
//      accept klien), halaman /app/berkas punya filter kelas + badge jujur +
//      kompatibilitas pra-migrasi, allowlist GLOBAL tidak berubah (layanan
//      bersama chat/profil/citra tetap butuh gambar/video — #D8/§H).
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

// --- 1+2: perilaku modul — transpile TS murni + stub kecil untuk alias @/lib/db
// dan "server-only" (penjaga build Next; fungsi yang diuji di sini murni, tak
// menyentuh basis data). Tanpa esbuild (tidak terpasang di repo ini). ---
async function importTsModule(rel) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const cacheDir = path.join(root, ".cache");
  mkdirSync(cacheDir, { recursive: true });
  const dbStub = path.join(cacheDir, "db-stub-dokumen-kls.mjs");
  writeFileSync(
    dbStub,
    "export function getV9Sql(){throw new Error('db-stub: tak dipakai unit uji ini');}\nexport function rowsFromResult(){return [];}\n",
    "utf8",
  );
  let source = read(rel);
  source = source.replace(/^import "server-only";\s*$/m, "");
  source = source.replace(/from "@\/lib\/db"/g, `from ${JSON.stringify(pathToFileURL(dbStub).href)}`);
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const target = path.join(cacheDir, `dokumen-kls-${path.basename(rel, ".ts")}.mjs`);
  writeFileSync(target, transpiled, "utf8");
  return import(pathToFileURL(target).href);
}

function fakeFile(type, size = 1024) {
  return { type, size, name: "berkas" };
}

const cloudinary = await importTsModule("src/lib/cloudinary-files.ts");
const docs = await importTsModule("src/lib/dokumen-center.ts");

// 1) Allowlist dokumen-saja — T1 menerima 4 tipe awal; T2 MENAMBAH DOC/XLS/PPT/ODF/CSV/ZIP
//    bersamaan dengan hadirnya validatornya (jangan diterima sebelum validator ada, #D5).
const accepted = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
  "text/csv",
  "application/zip",
];
for (const mime of accepted) {
  assert.equal(cloudinary.isAllowedDocumentCenterFile(fakeFile(mime)), true, `dokumen harus diterima: ${mime}`);
}
const rejected = [
  "image/jpeg", "image/png", "image/webp", "image/gif", // media = Galeri, bukan Pusat Dokumen
  "video/mp4", "video/quicktime",
  "application/x-msdownload", // executable
  "application/x-sh",
];
for (const mime of rejected) {
  assert.equal(cloudinary.isAllowedDocumentCenterFile(fakeFile(mime)), false, `harus ditolak di Pusat Dokumen: ${mime}`);
}
assert.equal(cloudinary.isAllowedDocumentCenterFile(fakeFile("application/pdf", 0)), false, "dokumen kosong ditolak");
assert.equal(cloudinary.isAllowedDocumentCenterFile(fakeFile("application/pdf", 4 * 1024 * 1024)), false, ">3 MiB ditolak");

// Allowlist GLOBAL TIDAK berubah — layanan bersama (chat/profil/citra) tetap butuh media.
for (const mime of ["image/jpeg", "image/png", "video/mp4", "application/pdf"]) {
  assert.equal(cloudinary.isAllowedFile(fakeFile(mime)), true, `allowlist global harus tetap menerima: ${mime}`);
}

// 2) Kelas T1: dapat dipilih = publik/anggota/internal; mitra ditunda (#D3/#E5).
assert.deepEqual([...docs.DOCUMENT_CENTER_SELECTABLE_CLASSES].sort(), ["anggota", "internal", "publik"]);
assert.equal(docs.normalizeDocumentClass("mitra"), null, "'mitra' belum dapat dipilih sebelum ruang kerja mitra ada (#D3)");
assert.equal(docs.normalizeDocumentClass("publik"), "publik");
assert.equal(docs.normalizeDocumentClass("internal"), "internal");
assert.equal(docs.normalizeDocumentClass("anggota"), "anggota");
assert.equal(docs.normalizeDocumentClass("acak"), null, "kelas tak dikenal → null (server menolak 400)");
assert.equal(docs.normalizeDocumentClass(""), null);
assert.equal(docs.documentClassLabel(null), "Belum terklasifikasi");
assert.ok(docs.documentClassLabel("publik").includes("menunggu alur persetujuan"), "label publik harus jujur: menunggu persetujuan (T3)");
assert.ok(docs.documentClassLabel("internal").includes("Arsip Internal"));

// --- 3: migrasi 0133 ---
const migrationPath = "db/migrations/0133_document_center_classification.sql";
assert.ok(existsSync(path.join(root, migrationPath)), "migrasi 0133 harus ada");
const migration = read(migrationPath);
assert.match(migration, /ADD COLUMN IF NOT EXISTS document_class text/, "kolom document_class aditif");
assert.match(migration, /CHECK \(document_class IS NULL OR document_class IN \('publik', 'anggota', 'mitra', 'internal'\)\)/, "CHECK 4 nilai + NULL sah");
assert.match(migration, /ADD COLUMN IF NOT EXISTS title text/, "kolom title aditif");
assert.match(migration, /ADD COLUMN IF NOT EXISTS description text/, "kolom description aditif");
assert.match(migration, /ADD COLUMN IF NOT EXISTS publisher_label text/, "kolom publisher_label aditif (kerangka T5)");
assert.match(migration, /ADD COLUMN IF NOT EXISTS document_date date/, "kolom document_date aditif (kerangka T5)");
assert.match(migration, /ON CONFLICT \(name\) DO NOTHING/, "self-registration idempoten");
assert.ok(!/DROP\s+(TABLE|COLUMN)/i.test(migration), "tanpa DROP (ADR-008)");
assert.ok(!/UPDATE\s+v9\.file_assets\s+SET\s+document_class/i.test(migration), "TANPA backfill massal — NULL = belum terklasifikasi (#D1)");

// --- 4: kontrak sumber ---
const route = read("src/app/api/files/route.ts");
assert.match(route, /const documentCenterContext = String\(form\.get\("context"\) \?\? ""\) === "dokumen"/, "server membaca konteks dokumen");
assert.match(route, /if \(documentCenterContext\) \{[\s\S]*?isAllowedDocumentCenterFile\(submitted\)/, "penegakan dokumen-saja di SERVER, bukan hanya accept klien");
assert.ok(route.includes("Gambar dan video dikelola melalui Galeri / Media Center."), "pesan penolakan media harus jujur");
assert.match(route, /Klasifikasi dokumen tidak dikenal/, "kelas tak dikenal DITOLAK 400, bukan didiamkan");
assert.match(route, /fileAssetsHasDocumentCenterColumns/, "kompatibilitas pra-migrasi 0133 (probe kolom)");
assert.match(route, /'document_center_columns', 'migrasi-0133-belum-diterapkan'/, "fallback jujur tercatat di audit");
assert.match(route, /'document_class', \$\{documentClass\}::text/, "kelas masuk audit event unggahan");

const page = read("src/app/app/(area)/berkas/page.tsx");
assert.match(page, /documentClassLabel\(file\.document_class\)/, "badge klasifikasi di daftar");
assert.ok(page.includes("Belum terklasifikasi"), "item NULL diberi badge 'Belum terklasifikasi' (#D1)");
assert.ok(page.includes("Klasifikasi dokumen aktif setelah migrasi 0133 diterapkan"), "mode kompatibilitas pra-migrasi tampil jujur");
assert.match(page, /allowlist|path traversal|ZIP bomb/, "halaman menyebutkan validasi arsip secara jujur");
assert.ok(page.includes("<DocumentUploadDialog />"), "halaman merender dialog unggah"); // formulir pindah ke dialog (redesign §3C), fungsi tetap
assert.match(read("src/components/document-upload-dialog.tsx"), /documentCenter/, "form unggah (dialog) memakai mode dokumen");
assert.ok(!/accept="\.pdf,\.jpg/.test(page), "accept lama yang mencampur media SUDAH diganti");
assert.match(page, /asset\.uploaded_by = \$\{identity\.userId\}[\s\S]*?can\(identity, "files:manage"\)/, "filter kelas TIDAK mengubah klausul lingkup akses");
// SETIAP query berkas (3 cabang daftar: 0133+0134 / 0133-saja / mode lama; +1 query
// nama pengunggah T4) WAJIB memuat pagar organisasi+lingkup yang SAMA.
const scopeGuards = page.split("asset.organization_id = ${identity.organizationId}").length - 1;
assert.equal(scopeGuards, 4, "SEMUA query (3 cabang daftar + 1 nama pengunggah) wajib berpagar organisasi yang sama");

const field = read("src/components/file-upload-field.tsx");
assert.match(field, /documentCenter\?: boolean/, "props opsional — pemakai lama (sekretariat/studio) tak berubah");
assert.match(field, /form\.set\("context", "dokumen"\)/, "klien mengirim konteks dokumen");
assert.ok(field.includes("Kelas Mitra menyusul setelah ruang kerja mitra ditetapkan."), "penundaan Mitra dinyatakan jujur di UI");

const detail = read("src/app/app/(area)/berkas/[id]/page.tsx");
assert.match(detail, /documentClassLabel\(file\.document_class\)/, "detail menampilkan kelas");
assert.match(detail, /fileAssetsHasDocumentCenterColumns/, "detail kompatibel pra-migrasi");

console.log("OK test-dokumen-klasifikasi: allowlist dokumen-saja + kelas T1 (tanpa mitra) + migrasi 0133 aditif tanpa backfill + penegakan server + kompatibilitas pra-migrasi — semua terbukti.");
