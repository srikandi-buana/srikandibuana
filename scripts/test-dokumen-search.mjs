// test-dokumen-search — mandat Document Center T4 (§D §G; rancangan §7 T4 / DG9)
//
// Membuktikan TANPA server:
//   1. modul murni dokumen-filter: normalisasi kata kunci (aman, tanpa wildcard
//      SQL), pencocokan judul/nama/deskripsi/penerbit, group format per MIME +
//      label, tahun tersedia urut menurun, filter gabungan kelas+format+tahun+q,
//      validasi state dari URL (nilai tak dikenal → netral, bukan error);
//      filter TIDAK PERNAH menambah berkas di luar himpunan masukan (anti bocor §G);
//   2. kontrak sumber: pencarian/filter dijalankan SETELAH query berlingkup
//      (pagar organisasi+lingkup tak berubah); nav kelas tetap TANPA 'mitra'
//      (#D3/#E5 — jangan tampilkan yg tak dapat digunakan); listing menampilkan
//      format+tanggal+tahun+pemilik+penerbit; detail menampilkan info lengkap;
//      empty-state filter jujur ("berkas di luar lingkup Anda memang tidak
//      pernah ditampilkan"); tanpa tabel/kolom baru (T4 murni UI+query ada).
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
  let source = read(rel).replace(/^import "server-only";\s*$/m, "");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const target = path.join(cacheDir, `dokumen-t4-${path.basename(rel, ".ts")}.mjs`);
  writeFileSync(target, transpiled, "utf8");
  return import(pathToFileURL(target).href);
}

const f = await importTsModule("src/lib/dokumen-filter.ts");

// --- 1: perilaku modul murni ---
const files = [
  { file_name: "laporan-2025.pdf", title: "Laporan Tahunan 2025", description: "Laporan kegiatan organisasi", publisher_label: "Sekretariat", mime_type: "application/pdf", document_class: "publik", review_status: "terbit", created_at: "2025-06-01T00:00:00Z" },
  { file_name: "panduan.docx", title: null, description: "Panduan anggota baru", publisher_label: null, mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", document_class: "anggota", review_status: null, created_at: "2024-01-15T00:00:00Z" },
  { file_name: "keuangan.xlsx", title: "Rekap Keuangan", description: null, publisher_label: "Bendahara", mime_type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", document_class: "internal", review_status: null, created_at: "2025-11-20T00:00:00Z" },
  { file_name: "lama.pdf", title: null, description: null, publisher_label: null, mime_type: "application/pdf", document_class: null, review_status: null, created_at: "2023-03-03T00:00:00Z" },
  { file_name: "usulan.pdf", title: "Usulan Publik", description: "Menunggu review", publisher_label: null, mime_type: "application/pdf", document_class: "publik", review_status: "menunggu", created_at: "2025-12-01T00:00:00Z" },
];

assert.equal(f.normalizeSearchQuery("  LAPORAN  "), "laporan");
assert.equal(f.normalizeSearchQuery("x".repeat(300)).length, 100, "kata kunci dipotong 100 karakter");
assert.equal(f.normalizeSearchQuery(undefined), "");
assert.equal(f.matchesSearchQuery(files[0], "laporan tahunan"), true, "cocok judul (huruf kecil)");
assert.equal(f.matchesSearchQuery(files[0], "kegiatan"), true, "cocok deskripsi");
assert.equal(f.matchesSearchQuery(files[2], "bendahara"), true, "cocok penerbit");
assert.equal(f.matchesSearchQuery(files[1], "panduan.docx"), true, "cocok nama berkas");
assert.equal(f.matchesSearchQuery(files[1], "laporan"), false, "tak cocok → false");
assert.equal(f.matchesSearchQuery(files[3], ""), true, "kata kunci kosong = lolos semua");

assert.equal(f.formatKeyForMime("application/pdf"), "pdf");
assert.equal(f.formatKeyForMime("application/msword"), "word");
assert.equal(f.formatKeyForMime("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), "excel");
assert.equal(f.formatKeyForMime("application/vnd.oasis.opendocument.text"), "odf");
assert.equal(f.formatKeyForMime("text/csv"), "csv");
assert.equal(f.formatKeyForMime("application/zip"), "zip");
assert.equal(f.formatKeyForMime("image/png"), "lainnya");
assert.equal(f.mimeFormatLabel("application/pdf"), "PDF");
assert.equal(f.mimeFormatLabel("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "DOCX");
assert.equal(f.mimeFormatLabel("image/jpeg"), "Gambar");

assert.deepEqual(f.availableYears(files), ["2025", "2024", "2023"], "tahun unik urut menurun");

const dasar = { kelas: "", format: "", tahun: "", q: "" };
assert.equal(f.filterDocuments(files, dasar).length, 5, "tanpa filter = semua");
assert.deepEqual(f.filterDocuments(files, { ...dasar, q: "laporan" }).map((x) => x.file_name), ["laporan-2025.pdf"]);
assert.deepEqual(f.filterDocuments(files, { ...dasar, format: "pdf" }).length, 3);
assert.deepEqual(f.filterDocuments(files, { ...dasar, tahun: "2025" }).length, 3);
assert.deepEqual(f.filterDocuments(files, { ...dasar, kelas: "belum" }).map((x) => x.file_name), ["lama.pdf"]);
assert.deepEqual(f.filterDocuments(files, { ...dasar, kelas: "review" }).map((x) => x.file_name), ["usulan.pdf"]);
assert.deepEqual(f.filterDocuments(files, { ...dasar, kelas: "publik", tahun: "2025", q: "usulan" }).map((x) => x.file_name), ["usulan.pdf"], "filter gabungan");
// Anti-bocor §G: hasil filter SELALU subset masukan — tak pernah menambah.
const hasil = f.filterDocuments(files, { ...dasar, q: "a" });
assert.ok(hasil.every((x) => files.includes(x)), "hasil filter subset himpunan masukan");
assert.equal(f.filterDocuments(files, { ...dasar, q: "tidak-ada-yang-cocok" }).length, 0);

// Validasi state URL: nilai tak dikenal → netral.
assert.deepEqual(
  f.normalizeFilterState({ kelas: "mitra", format: "exe", tahun: "20xx", q: " AbC " }, { documentColumnsReady: true, reviewColumnsReady: true }),
  { kelas: "", format: "", tahun: "", q: "abc" },
  "kelas 'mitra' belum sah (#D3/#E5) → netral; nilai ngawur → netral");
assert.equal(f.normalizeFilterState({ kelas: "review" }, { documentColumnsReady: true, reviewColumnsReady: false }).kelas, "", "filter review netral bila kolom 0134 absen");

// Mode tampilan adalah preferensi URL yang tervalidasi, bukan state palsu.
assert.equal(f.normalizeDocumentView("grid"), "grid");
assert.equal(f.normalizeDocumentView("list"), "list");
assert.equal(f.normalizeDocumentView("grid "), "list", "nilai tak persis tidak mengaktifkan grid");
assert.equal(f.normalizeDocumentView(undefined), "list", "bawaan tetap daftar");

// --- 2: kontrak sumber ---
const page = read("src/app/app/(area)/berkas/page.tsx");
const guardIndex = page.indexOf("asset.organization_id = ${identity.organizationId}");
const filterIndex = page.indexOf("const files = filterDocuments(");
assert.ok(guardIndex > -1 && filterIndex > guardIndex, "filter dijalankan SETELAH query berlingkup (anti bocor §G)");
assert.ok(page.includes("Berkas di luar lingkup Anda memang tidak pernah ditampilkan"), "empty-state filter jujur soal lingkup");
assert.ok(!page.includes('key: "mitra"') && !page.includes('"Mitra"'), "nav TANPA kelas Mitra (#D3/#E5)");
assert.ok(page.includes("namaPengunggah"), "listing menampilkan pemilik/pengunggah");
assert.ok(page.includes("mimeFormatLabel(mimeType)"), "listing menampilkan format");
assert.ok(page.includes("Penerbit"), "listing menampilkan penerbit bila ada");
assert.ok(page.includes('name="q"'), "ada kotak pencarian (form GET — tanpa JS wajib)");
assert.ok(page.includes('queryLink({ tampilan: "grid" })') && page.includes('queryLink({ tampilan: "list" })'), "grid/list adalah tautan URL nyata");
assert.ok(page.includes('name="tampilan"'), "filter mempertahankan mode grid");
assert.ok(page.includes('queryLink({ kelas: "", format: "", tahun: "", q: "", tampilan })'), "reset filter mempertahankan mode tampilan");
assert.ok(page.includes("tampilanGrid ?"), "markup daftar dan kartu benar-benar berbeda");
assert.ok(!/CREATE TABLE|ALTER TABLE/i.test(page), "T4 tanpa tabel/kolom baru (§M)");
const detail = read("src/app/app/(area)/berkas/[id]/page.tsx");
assert.ok(detail.includes("mimeFormatLabel(file.mime_type)"), "detail menampilkan format");
assert.ok(detail.includes("Pengunggah:"), "detail menampilkan pengunggah");
assert.ok(detail.includes("Riwayat versi menyusul (T5)"), "detail jujur: versi belum ada (T5)");
assert.ok(detail.includes("if (!allowed) notFound();"), "guard akses tetap otoritatif untuk semua format");
assert.ok(detail.includes("const previewSupported ="), "kemampuan preview ditentukan dari MIME nyata");
assert.ok(detail.includes("Pratinjau inline tidak tersedia untuk format ini"), "format non-preview mendapat fallback jujur, bukan 404/palsu");
const lib = read("src/lib/dokumen-filter.ts");
assert.ok(!/from "@\/lib\/db"|getV9Sql/.test(lib), "modul filter MURNI — tanpa akses basis data");

console.log("OK test-dokumen-search: modul filter murni (q/format/tahun/kelas + validasi URL + subset anti-bocor) + kontrak UI (setelah lingkup, tanpa Mitra, listing/detail lengkap, jujur T5) — semua terbukti.");
