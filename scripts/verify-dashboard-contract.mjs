#!/usr/bin/env node
/**
 * Kontrak dashboard (MASTER BLUEPRINT V9.1 §9.12 + Matriks Bagian 6):
 *  1. Registri DASHBOARDS mencakup 10 audience + pengelola sistem.
 *  2. Setiap widget WAJIB memuat sumber data, definisi, permission, rentang
 *     waktu, dan tujuan tindak lanjut (non-kosong).
 *  3. Halaman /app memakai DashboardAudience dan TIDAK memuat kartu angka
 *     dekoratif (StatCard) tanpa metadata.
 *  4. Sumber data berada di modul server-only dengan gerbang izin per widget
 *     dan penanganan kegagalan per widget (bukan angka nol palsu).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const root = process.cwd();
let failed = 0;
const pass = (message) => console.log("PASS", message);
const fail = (message) => {
  failed += 1;
  console.error("FAIL", message);
};

const stripComments = (source) => source.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

// --- 1. Registri spesifikasi -------------------------------------------------
const specSource = readFileSync(join(root, "src/lib/dashboard-spec.ts"), "utf8");
const specJs = ts.transpileModule(specSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const specModule = await import(
  `data:text/javascript;base64,${Buffer.from(specJs).toString("base64")}`
);
const DASHBOARDS = specModule.DASHBOARDS;
if (!Array.isArray(DASHBOARDS) || DASHBOARDS.length < 11) {
  fail(`registri DASHBOARDS harus memuat >= 11 audience (10 + pengelola sistem), dapat ${DASHBOARDS?.length}`);
} else {
  pass(`registri memuat ${DASHBOARDS.length} audience`);
}

const REQUIRED_AUDIENCES = [
  "pengurus", "sekretariat", "keuangan", "koordinator", "anggota-tim",
  "anggota", "pemerintah", "ngo", "mitra", "pos", "pengelola-sistem",
];
const KNOWN_ROLES = new Set([
  "chair", "organization_admin", "secretary", "treasurer", "field_coordinator",
  "field_staff", "member", "government_viewer", "ngo_viewer", "partner_viewer",
  "cashier", "platform_admin",
]);
const ALLOWED_PERMISSIONS = new Set([
  "portal:read", "catalog:read", "member:self", "organization:read",
  "organization:tasks:write", "secretariat:read", "membership:activate",
  "documents:read", "files:read", "files:upload", "files:manage",
  "finance:read", "finance:journal:write", "approval:read", "approval:submit",
  "field:read", "pos:sell", "cms:publish",
]);
const REQUIRED_FIELDS = ["definition", "source", "window", "followUp", "permission"];

const audiences = new Set((DASHBOARDS ?? []).map((spec) => spec.audience));
for (const audience of REQUIRED_AUDIENCES) {
  if (audiences.has(audience)) pass(`audience "${audience}" terdaftar`);
  else fail(`audience "${audience}" tidak ada dalam registri`);
}

for (const dashboard of DASHBOARDS ?? []) {
  const label = `dashboard ${dashboard.audience}`;
  if (typeof dashboard.title === "string" && dashboard.title.trim()) pass(`${label} punya judul`);
  else fail(`${label} tanpa judul`);
  if (Array.isArray(dashboard.roles) && dashboard.roles.length && dashboard.roles.every((role) => KNOWN_ROLES.has(role))) {
    pass(`${label} memetakan role valid (${dashboard.roles.join(", ")})`);
  } else {
    fail(`${label} memetakan role tidak dikenal: ${JSON.stringify(dashboard.roles)}`);
  }
  if (typeof dashboard.scopeNote === "string" && dashboard.scopeNote.trim()) pass(`${label} punya catatan lingkup`);
  else fail(`${label} tanpa catatan lingkup (batas data audience)`);
  if (!Array.isArray(dashboard.widgets) || dashboard.widgets.length < 3) {
    fail(`${label} minimal 3 widget`);
    continue;
  }
  const seenKeys = new Set();
  for (const widget of dashboard.widgets) {
    const widgetLabel = `${label}/${widget.key ?? "?"}`;
    if (seenKeys.has(widget.key)) fail(`${widgetLabel} duplikat`);
    seenKeys.add(widget.key);
    for (const field of REQUIRED_FIELDS) {
      if (typeof widget[field] === "string" && widget[field].trim().length >= 3) {
        // dinilai di bawah secara agregat
      } else {
        fail(`${widgetLabel} metadata "${field}" kosong`);
      }
    }
    if (widget.kind !== "stat" && widget.kind !== "list") fail(`${widgetLabel} kind tidak valid: ${widget.kind}`);
    if (!ALLOWED_PERMISSIONS.has(widget.permission)) fail(`${widgetLabel} permission tidak dikenal: ${widget.permission}`);
    if (widget.followUp && !/\.$/.test(widget.followUp.trim())) fail(`${widgetLabel} tujuan tindak lanjut harus kalimat`);
  }
  pass(`${label}: ${dashboard.widgets.length} widget diperiksa (5 metadata wajib)`);
  for (const action of dashboard.quickActions ?? []) {
    if (!action.label || !action.href || !action.href.startsWith("/") || !ALLOWED_PERMISSIONS.has(action.permission)) {
      fail(`${label} quick action tidak valid: ${JSON.stringify(action)}`);
    }
  }
  pass(`${label}: ${(dashboard.quickActions ?? []).length} quick action diperiksa`);
}

// --- 2. Halaman /app memakai dashboard audience, tanpa angka dekoratif -------
const pageSource = stripComments(
  readFileSync(join(root, "src/app/app/(launcher)/page.tsx"), "utf8"),
);
if (pageSource.includes("DashboardAudience") && pageSource.includes("dashboardFor")) {
  pass("halaman /app merender DashboardAudience sesuai audience");
} else {
  fail("halaman /app belum memakai DashboardAudience/dashboardFor");
}
if (!/\bStatCard\b/.test(pageSource)) {
  pass("halaman /app bebas kartu angka dekoratif (StatCard)");
} else {
  fail("halaman /app masih memuat StatCard tanpa metadata wajib");
}

// --- 3. Metadata dirender & sumber data server-only dengan gerbang izin -------
const audienceSource = stripComments(
  readFileSync(join(root, "src/components/dashboard-audience.tsx"), "utf8"),
);
for (const label of ["Sumber data", "Definisi", "Rentang waktu", "Izin", "Tindak lanjut"]) {
  if (audienceSource.includes(label)) pass(`metadata "${label}" dirender pada kartu widget`);
  else fail(`metadata "${label}" tidak dirender pada kartu widget`);
}

const dataSource = stripComments(
  readFileSync(join(root, "src/lib/dashboard-data.ts"), "utf8"),
);
if (dataSource.includes('import "server-only"') && !dataSource.includes('"use server"')) {
  pass("dashboard-data.ts server-only (bukan kumpulan server actions)");
} else {
  fail("dashboard-data.ts harus import \"server-only\" dan tidak memakai \"use server\"");
}
if (dataSource.includes("widgetAllowed") && dataSource.includes("can(")) {
  pass("sumber data memakai gerbang izin per widget (widgetAllowed/can)");
} else {
  fail("sumber data tanpa gerbang izin per widget");
}
if (dataSource.includes("Sumber tidak tersedia") && dataSource.includes("catch")) {
  pass("kegagalan per widget ditangani terpisah (bukan nol palsu)");
} else {
  fail("kegagalan kueri widget harus ditangani per widget");
}

// --- 3b. UI/UX: metadata teknis di tooltip, sparkline jujur, empty state ramah
const uiSource = stripComments(readFileSync(join(root, "src/components/ui.tsx"), "utf8"));
if (audienceSource.includes("InfoTip") && uiSource.includes('role="tooltip"')) {
  pass("metadata teknis kartu widget tampil lewat tooltip (InfoTip)");
} else {
  fail("metadata teknis harus dipindah ke tooltip InfoTip, bukan blok teks terbuka");
}
if (audienceSource.includes("Sparkline") && dataSource.includes("trendLabel") && dataSource.includes("trend:")) {
  pass("sparkline hanya dari seri data nyata (trend/trendLabel)");
} else {
  fail("sparkline wajib memakai data trend nyata dari dashboard-data");
}
const launcherSource = stripComments(readFileSync(join(root, "src/app/app/(launcher)/page.tsx"), "utf8"));
if (launcherSource.includes("EmptyState") && launcherSource.includes("action=")) {
  pass("beranda memakai empty state ramah dengan tombol aksi");
} else {
  fail("bagian kosong beranda harus memakai EmptyState dengan tombol aksi");
}
if (!launcherSource.includes("daftar kosong palsu") && !launcherSource.includes("tidak ditampilkan sebagai")) {
  pass("pesan kosong di beranda tidak teknis");
} else {
  fail("hindari pesan teknis seperti 'daftar kosong palsu' pada empty state");
}

// --- 4. Rantai kontrak ------------------------------------------------------
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (String(pkg.scripts?.["test:core-shell-contract"] ?? "").includes("verify-dashboard-contract.mjs")) {
  pass("verify-dashboard-contract.mjs terhubung ke test:core-shell-contract");
} else {
  fail("verify-dashboard-contract.mjs belum terhubung ke test:core-shell-contract");
}

if (failed > 0) {
  console.error(`\nDashboard contract verification failed (${failed} failing checks)`);
  process.exit(1);
}
console.log("\nDashboard contract verification passed");
