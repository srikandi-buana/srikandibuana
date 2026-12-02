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
assert.match(shell, /candidate\.comingSoon/);
assert.match(shell, /a\.comingSoon \?/);
assert.match(shell, /<LockKeyhole/);
assert.match(shell, /item\.comingSoon/);
assert.match(shell, /Segera Hadir/);
assert.match(launcher, /accessibleAppCount = accessibleApps\.filter\(\(app\) => !app\.comingSoon\)/);
assert.match(launcher, /app\.comingSoon \?/);
assert.match(launcher, /<ComingSoonBadge/);

for (const [name, source, marker] of [
  ["Dashboard Studio", dashboard, "Tata Letak Kartu"],
  ["Data Studio", data, "Penyusun Formulir"],
  ["Module Studio", modules, "Sakelar submodul"],
  ["Application Studio", applications, "Templat & penyalinan"],
  ["Organization Studio", organization, "Editor tata kelola"],
  ["Workflow Studio", workflow, "Penyusun Alur Kerja"],
  ["Release Studio", release, "Persetujuan & pengembalian versi"],

]) {
  assert.match(source, /ComingSoonBadge/, name + " must show a coming-soon marker");
  assert.ok(source.includes(marker), name + " must identify the unfinished capability");
}
// Website Studio: CMS & revisi halaman kini aktif — badge "Segera Hadir" dihapus.
assert.ok(!/ComingSoonBadge label="CMS & revisi halaman"/.test(website), "Website Studio must no longer mark CMS as coming soon");
assert.ok(website.includes("CMS & revisi halaman"), "Website Studio must keep the CMS & revision section");
assert.ok(website.includes('id="cms"'), "Website Studio must expose the CMS section anchor");
assert.ok(!/comingSoon: "CMS halaman & revisi"/.test(studio), "Studio registry must no longer list CMS as coming soon");
assert.ok(studio.includes("CMS halaman & revisi konten sudah tersedia"), "Studio registry must report CMS as available");
assert.match(studio, /comingSoon: "Tata Letak Kartu"/);
assert.match(studio, /comingSoon: "Editor Alur Kerja"/);
assert.match(studio, /status: "Pengelola Tema aktif"/);
assert.match(theme, /WorkspaceDensityEditor/);
assert.match(theme, /getWorkspaceDensity\(identity.organizationId\)/);
assert.doesNotMatch(theme, /ComingSoonBadge/);
assert.doesNotMatch(studio, /comingSoon: "Density per aplikasi"/);
assert.doesNotMatch(studio, /Editor preset dan penyimpanan tema belum aktif/);

assert.match(portal, /ComingSoonBadge/);
assert.match(portal, /Kumpulan data eksternal masih terkunci/);
assert.match(portal, /if \(!siteSettings\.features\.externalPortal\) notFound\(\)/);
assert.match(portal, /Registri izin berbagi data/);

assert.doesNotMatch(notifications, /ComingSoonBadge|Notifikasi operasional belum diaktifkan/);
assert.match(notifications, /NotificationReadButton/);
assert.match(notifications, /Notifikasi gagal dimuat/);

for (const marker of ["Penyusun Formulir", "Relasi dokumen bidang", "Anggaran formal & realisasi"]) {
  assert.ok(fieldNav.includes(marker), "Field navigation must identify " + marker);
  assert.ok(fieldSection.includes(marker), "Field section must show " + marker);
}
assert.match(shell, /Buka pusat notifikasi untuk memuat penugasan aktif/);

assert.match(cashBank, /ComingSoonBadge/);
assert.match(cashBank, /Rekonsiliasi bank/);
assert.match(cashBank, /belum mencocokkan mutasi rekening koran/);
assert.match(receivables, /ComingSoonBadge/);
assert.match(receivables, /Buku besar pembantu faktur/);
assert.match(receivables, /belum mencatat faktur/);
assert.match(accountingSettings, /ComingSoonBadge/);
for (const feature of [
  "Impor mutasi bank",
  "Buku besar pembantu faktur",
  "Pengembalian dana",
  "Pembukuan jurnal penjualan POS",
]) {
  assert.ok(accountingSettings.includes(feature), "Missing pending accounting marker: " + feature);
}
assert.match(accountingSettings, /FinancePeriodControls/);
assert.match(fieldSection, /FieldSettingsForm/);
assert.match(pos, /ComingSoonBadge/);
assert.match(pos, /Pembukuan otomatis ke buku besar/);
assert.match(pos, /Kuitansi pembayaran terpisah dari jurnal penjualan/);

console.log("Coming Soon / locked feature indicators: PASS");
