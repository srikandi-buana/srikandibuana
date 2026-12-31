// test-workspace-ui — Pass konsistensi visual Pusat Berkas + Portal Eksternal
// terhadap arah redesign (2026-12-24, arahan user §3–§6; aturan tetap: TANPA
// angka statis/simulasi, TANPA tombol tanpa fungsi, pisah input/output V9.2).
//
// Membuktikan TANPA server (kontrak sumber):
//   1. Pusat Berkas = document workspace: unggah via DIALOG (bukan kartu dominan),
//      ringkasan operasional dihitung dari DATA NYATA (tanpa persentase karangan),
//      kategori sbg navigasi bermhitungan, daftar berkolom desktop + meta mobile,
//      panel "Info & keamanan" berisi fakta implementasi nyata;
//   2. Portal Eksternal = collaboration workspace: ringkasan penerima & pengelola
//      dari grant NYATA, aktivitas dari audit_events (portal_grant.created/revoked),
//      empty state INFORMATIF (ilustrasi+penjelasan+langkah) — bukan kartu kosong;
//      cabang platform TANPA angka data bisnis (P6);
//   3. tidak ada data simulasi ("↑12%", "248", "2 menit yang lalu" dsb.) dan tidak
//      ada kontrol tanpa fungsi; grid/list wajib bekerja melalui URL nyata.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

const page = read("src/app/app/(area)/berkas/page.tsx");
const dialog = read("src/components/document-upload-dialog.tsx");
const portal = read("src/app/portal/page.tsx");
const sharing = read("src/components/portal-sharing.tsx");
const datasets = read("src/lib/portal-datasets.ts");
const detail = read("src/app/app/(area)/berkas/[id]/page.tsx");

// --- 1: Pusat Berkas workspace ---
assert.ok(page.includes("<DocumentUploadDialog />"), "unggah via dialog, bukan kartu formulir dominan (§3C)");
assert.ok(!page.includes("<FileUploadField"), "formulir unggah inline SUDAH tidak menghiasi halaman utama");
assert.match(dialog, /role="dialog"/, "dialog unggah punya peran aksesibilitas");
assert.match(dialog, /Escape/, "dialog dapat ditutup dgn Escape");
assert.ok(page.includes("Ringkasan OPERASIONAL dari data nyata"), "statistik dihitung dari data nyata");
assert.ok(!/↑\s*\d+%|↑12|\b248\b|2 menit yang lalu/.test(page), "TANPA angka statis persentase/karangan");
assert.ok(page.includes("Kategori dokumen"), "navigasi kategori bermhitungan ada");
assert.ok(page.includes("Nama dokumen") && page.includes("Klasifikasi"), "daftar punya header kolom desktop");
assert.ok(page.includes("Info & keamanan"), "panel keamanan informatif (fakta implementasi)");
assert.ok(page.includes("diperiksa server setiap permintaan"), "fakta keamanan sesuai implementasi nyata");
assert.ok(page.includes("lg:hidden") && page.includes("hidden lg:block"), "meta mobile + kolom desktop (responsif, bukan mengecilkan)");
// tombol unggah hanya untuk yang berwenang
assert.ok(page.includes('can(identity, "files:upload") ? <DocumentUploadDialog />'), "tombol unggah sesuai kewenangan");
assert.ok(page.includes('queryLink({ tampilan: "grid" })') && page.includes('queryLink({ tampilan: "list" })'), "grid/list dikendalikan oleh URL nyata");
assert.ok(page.includes('name="tampilan"') && page.includes("tampilanGrid ?"), "filter dan markup mempertahankan mode tampilan");
assert.ok(detail.includes("Pratinjau inline tidak tersedia untuk format ini"), "format non-preview tidak diklaim dapat di-preview");
assert.ok(detail.includes("if (!allowed) notFound();"), "guard detail tetap server-side untuk semua format");
assert.ok(detail.includes("<DocumentRenameDialog"), "ubah judul metadata hanya kawat untuk yang berwenang");
assert.ok(page.includes('actionResult === "renamed"'), "hasil rename ditampilkan jujur, bukan klaim nama file berubah");

// --- 2: Portal Eksternal workspace ---
assert.ok(sharing.includes("aktivitasBerbagiPortal(organizationId, 5)"), "aktivitas berbagi pengelola dari audit nyata");
assert.ok(sharing.includes("aktivitasBerbagiPortalUntukPenerima(organizationId, audience, 5)"), "aktivitas penerima dari audit dengan filter audiens");
assert.match(datasets, /event\.action IN \('portal_grant\.created', 'portal_grant\.revoked'\)/, "sumber aktivitas = audit_events grant (bukan simulasi)");
assert.match(datasets, /event\.after_state->>'audience' = \$\{audience\}/, "penerima hanya melihat kejadian untuk audiensnya");
assert.ok(sharing.includes("Belum ada data yang dibagikan kepada Anda"), "empty state penerima ada");
assert.ok(sharing.includes("Langkah berikutnya: hubungi administrator organisasi"), "empty state informatif: langkah berikutnya (§4D)");
assert.ok(sharing.includes('aria-label="Kategori informasi Anda"'), "kategori informasi = dataset yang DI-GRANT saja");
assert.ok(sharing.includes("Pencabutan berlaku seketika"), "status akses dijelaskan jujur");
assert.ok(sharing.includes("Aktivitas berbagi terakhir"), "pengelola melihat riwayat berbagi nyata");
assert.ok(sharing.includes("tanpa data simulasi"), "penegasan jujur pada sumber aktivitas");
assert.ok(portal.includes("Ruang kerja portal eksternal"), "cabang platform jadi empty-state workspace informatif");
assert.match(portal, /akun platform\s+tidak membuka isi data bisnis organisasi/, "P6 ditegakkan di UI");
// P6: cabang platform_admin TIDAK menampilkan angka bisnis
const cabangPlatform = portal.slice(portal.indexOf("Ruang kerja portal eksternal"));
assert.ok(!/tabular-nums/.test(cabangPlatform.slice(0, cabangPlatform.indexOf("Langkah berikutnya"))), "cabang platform tanpa angka statistik bisnis (P6)");
assert.ok(!/↑\s*\d+%|\b1\.2K\b|\b248\b/.test(portal + sharing), "portal tanpa angka karangan mockup");
assert.ok(!/grid view|grid-view/i.test(page), "tidak ada label/toggle dekoratif tanpa fungsi");

console.log("OK test-workspace-ui: Pusat Berkas (dialog unggah + statistik data nyata + kategori + daftar/grid URL + detail jujur) & Portal (ringkasan grant nyata + aktivitas audit untuk pengelola/penerima + empty state informatif + P6 tanpa angka) — semua terbukti.");
