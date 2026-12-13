import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const ui = read("../src/components/ui.tsx");
const apps = read("../src/config/apps.ts");
const shell = read("../src/components/app-shell.tsx");
const launcher = read("../src/app/app/(launcher)/page.tsx");
const studio = read("../src/app/studio/page.tsx");
const dashboard = read("../src/app/studio/dashboard/page.tsx");
const data = read("../src/app/studio/data/page.tsx");
const modules = read("../src/app/studio/modul/page.tsx");
const applications = read("../src/app/studio/aplikasi/page.tsx");
const organization = read("../src/app/studio/organisasi/page.tsx");
const workflow = read("../src/app/studio/workflow/page.tsx");
const release = read("../src/app/studio/rilis/page.tsx");
const website = read("../src/app/studio/website/page.tsx");
const theme = read("../src/app/studio/tema/page.tsx");
const portal = read("../src/app/portal/page.tsx");
const notifications = read("../src/app/app/(launcher)/notifikasi/notifikasi-client.tsx");
const fieldNav = read("../src/config/field-nav.ts");
const fieldSection = read("../src/components/field-section.tsx");
const cashBank = read("../src/app/app/(area)/keuangan/kas-bank/page.tsx");
const receivables = read("../src/app/app/(area)/keuangan/piutang-utang/page.tsx");
const accountingSettings = read("../src/app/app/(area)/keuangan/pengaturan/page.tsx");
const pos = read("../src/app/app/(area)/pos/page.tsx");

assert.match(ui, /export function ComingSoonBadge/);
assert.match(ui, /<LockKeyhole/);
assert.match(ui, /Segera Hadir/);
assert.match(ui, /fitur masih terkunci/);

assert.match(apps, /comingSoon\?: boolean/);
assert.match(apps, /key: "portal"[\s\S]*?comingSoon: true/);
assert.match(shell, /a\.comingSoon \?/);
assert.match(shell, /<LockKeyhole/);
assert.match(shell, /item\.comingSoon/);
assert.match(shell, /Segera Hadir/);
assert.match(launcher, /accessibleAppCount = accessibleApps\.filter\(\(app\) => !app\.comingSoon\)/);
assert.match(launcher, /app\.comingSoon \?/);
assert.match(launcher, /<ComingSoonBadge/);

for (const [name, source, marker] of [
  ["Dashboard Studio", dashboard, "Tata Letak Beranda"],
  ["Data Studio", data, "Pembuat Formulir"],
  ["Module Studio", modules, "Pengatur Fitur Bidang"],
  ["Application Studio", applications, "Template & Duplikasi"],
  ["Organization Studio", organization, "Editor tata kelola"],
  ["Workflow Studio", workflow, "Pembuat Alur Kerja"],
  ["Release Studio", release, "Persetujuan & Pengembalian Perubahan"],

]) {
  assert.match(source, /ComingSoonBadge/, name + " must show a coming-soon marker");
  assert.ok(source.includes(marker), name + " must identify the unfinished capability");
}
// Website Studio: halaman website kini aktif — badge "Segera Hadir" dihapus.
assert.ok(!/ComingSoonBadge label="Halaman Website"/.test(website), "Website Studio must no longer mark pages as coming soon");
assert.ok(website.includes("Halaman Website"), "Website Studio must keep the pages & history section");
assert.ok(website.includes('id="cms"'), "Website Studio must expose the pages section anchor");
assert.ok(!/comingSoon: "CMS halaman & revisi"/.test(studio), "Studio registry must no longer list pages as coming soon");
assert.ok(studio.includes("Halaman website dan riwayat perubahannya sudah tersedia"), "Studio registry must report pages as available");
assert.match(studio, /comingSoon: "Tata Letak Beranda"/);
assert.match(studio, /comingSoon: "Pengatur Alur Kerja"/);
assert.match(studio, /status: "Tema aktif"/);
assert.match(theme, /WorkspaceDensityEditor/);
assert.match(theme, /getWorkspaceDensity\(identity.organizationId\)/);
assert.doesNotMatch(theme, /ComingSoonBadge/);
assert.doesNotMatch(studio, /comingSoon: "Density per aplikasi"/);
assert.doesNotMatch(studio, /Editor preset dan penyimpanan tema belum aktif/);

assert.match(portal, /ComingSoonBadge/);
assert.match(portal, /Berbagi data eksternal belum dibuka/);
assert.match(portal, /if \(!siteSettings\.features\.externalPortal\) notFound\(\)/);
assert.match(portal, /Aturan berbagi data/);

assert.doesNotMatch(notifications, /ComingSoonBadge|Notifikasi operasional belum diaktifkan/);
assert.match(notifications, /NotificationReadButton/);
assert.match(notifications, /Notifikasi gagal dimuat/);

// Relasi dokumen bidang: kini aktif — badge "Segera Hadir" dihapus dan seksi
// dokumen memakai relasi izin eksplisit v9.field_document_links (bukan
// derivasi teks pemilik).
for (const marker of ["Pembuat Formulir"]) {
  assert.ok(fieldNav.includes(marker), "Field navigation must identify " + marker);
  assert.ok(fieldSection.includes(marker), "Field section must show " + marker);
}
// Anggaran formal & realisasi: kini aktif — badge "Segera Hadir" dihapus dan
// seksi anggaran menampilkan anggaran ditautkan + realisasi dari jurnal posted.
assert.ok(!/comingSoon: "Anggaran formal & realisasi"/.test(fieldNav), "Field navigation must no longer mark budgets as coming soon");
assert.ok(!/ComingSoonBadge label="Anggaran formal & realisasi"/.test(fieldSection), "Field section must no longer mark budgets as coming soon");
assert.ok(!/Belum merupakan anggaran organisasi/.test(fieldSection), "Field section must no longer deny that formal budgets exist");
assert.ok(fieldSection.includes("FieldBudgetSection"), "Field section must render the real budget section");
const fieldBudgets = read("../src/components/field-budget-section.tsx");
const fieldBudgetActions = read("../src/app/actions/field-budgets.ts");
assert.ok(fieldBudgets.includes("v9.field_budget_links"), "Budget relations must use the explicit link table");
assert.ok(fieldBudgets.includes("v9.field_budget_line_programs"), "Budget lines must map to field programs structurally");
assert.ok(fieldBudgets.includes("status = 'posted'"), "Realization must derive from posted journals only");
assert.match(fieldBudgetActions, /tautkanAnggaranBidang/);
assert.match(fieldBudgetActions, /lepasTautanAnggaranBidang/);
assert.match(fieldBudgetActions, /simpanPetaanBarisProgram/);
assert.ok(fieldBudgetActions.includes("field_budget_link.created"), "Budget linking must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_link.removed"), "Budget unlinking must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_line_program.mapped"), "Line mapping must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_line_program.unmapped"), "Line unmapping must write an audit event");
assert.ok(!/comingSoon: "Relasi dokumen bidang"/.test(fieldNav), "Field navigation must no longer mark document relations as coming soon");
assert.ok(!/ComingSoonBadge label="Relasi dokumen bidang"/.test(fieldSection), "Field section must no longer mark document relations as coming soon");
assert.ok(!/Relasi dokumen bidang belum tersedia/.test(fieldSection), "Field section must no longer show the empty document-relations state");
assert.ok(fieldSection.includes("FieldDocumentsSection"), "Field section must render the real document-relations section");
const fieldDocuments = read("../src/components/field-documents-section.tsx");
const fieldDocumentActions = read("../src/app/actions/field-documents.ts");
assert.ok(fieldDocuments.includes("v9.field_document_links"), "Document relations must use the explicit link table");
assert.ok(fieldDocuments.includes("Dokumen yang ditautkan"), "Document section must list explicitly linked documents");
assert.ok(fieldDocuments.includes("Dokumen dari kegiatan bidang ini"), "Document section must list documents sourced from field work");
assert.match(fieldDocumentActions, /tautkanDokumenBidang/);
assert.match(fieldDocumentActions, /lepasTautanDokumenBidang/);
assert.ok(fieldDocumentActions.includes("field_document_link.created"), "Linking must write an audit event");
assert.ok(fieldDocumentActions.includes("field_document_link.removed"), "Unlinking must write an audit event");
assert.match(shell, /Buka pusat notifikasi untuk memuat penugasan aktif/);

assert.match(cashBank, /ComingSoonBadge/);
assert.match(cashBank, /Rekonsiliasi bank/);
assert.match(cashBank, /belum mencocokkan mutasi rekening koran/);
assert.match(receivables, /ComingSoonBadge/);
assert.match(receivables, /Rincian Faktur/);
assert.match(receivables, /belum mencatat faktur/);
assert.match(accountingSettings, /ComingSoonBadge/);
for (const feature of [
  "Import mutasi bank",
  "Rincian Faktur",
  "Pengembalian dana",
  "Posting jurnal penjualan POS",
]) {
  assert.ok(accountingSettings.includes(feature), "Missing pending accounting marker: " + feature);
}
assert.match(accountingSettings, /FinancePeriodControls/);
assert.match(fieldSection, /FieldSettingsForm/);
assert.match(pos, /ComingSoonBadge/);
assert.match(pos, /Posting otomatis ke buku besar/);
assert.match(pos, /Kuitansi pembayaran terpisah dari jurnal penjualan/);

console.log("Coming Soon / locked feature indicators: PASS");
