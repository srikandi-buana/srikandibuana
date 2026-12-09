// Verifies the 2026-12-09 move: Forum & Produk leave the public space for the
// dashboard environment (like Komunitas), the landing page introduces the
// social layer (Forum & Komunitas), and the public documents page moves into
// the dashboard scope (pengurus) — while forum moderation pins and product
// label traceability (public detail + QR) stay untouched.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// --- 1. Forum kini di lingkungan dashboard (file pin tetap di tempatnya) ------
const forumLayout = read("../src/app/forum/layout.tsx");
assert.match(forumLayout, /CoreShell/, "forum memakai shell dashboard");
assert.match(forumLayout, /requireIdentity/, "forum hanya untuk pemilik akun");
assert.match(forumLayout, /LAUNCHER_NAV/, "forum memakai navigasi dashboard yang sama");
assert.ok(!/PublicHeader|PublicFooter/.test(forumLayout), "forum tidak lagi di ruang publik");
assert.match(forumLayout, /index: false/, "forum tidak diindeks mesin pencari");
// Pin moderasi tetap hidup di jalurnya.
assert.match(read("../src/app/forum/topik/[slug]/page.tsx"), /Panel moderasi/);
assert.match(read("../src/app/forum/laporan/page.tsx"), /Antrean moderasi/);

// --- 2. Produk di dashboard (layaknya komunitas), label QR tetap publik -------
const produkApp = read("../src/app/app/(launcher)/produk/page.tsx");
assert.match(produkApp, /loadKatalogProduk/, "katalog dashboard memakai API data tunggal");
assert.match(produkApp, /WorkspaceHero/, "hero produk dari widget hero tunggal");
const produkData = read("../src/lib/produk-data.ts");
assert.match(produkData, /product\.status = 'active'/, "katalog menyaring produk nonaktif");
assert.match(produkData, /product\.publication_status = 'published'/, "katalog menyaring yang belum terbit");
assert.match(read("../src/app/(public)/page.tsx"), /loadKatalogProduk/, "landing memakai API katalog yang sama");
assert.ok(existsSync(new URL("../src/app/(public)/produk/[slug]/qr/page.tsx", import.meta.url)), "halaman QR produk tetap publik");
const qrLib = read("../src/lib/product-qr.ts");
assert.match(qrLib, /\/produk\//, "URL publik produk pada label QR dipertahankan");

// --- 3. Dokumen publik pindah ke lingkup dashboard (pengurus) -----------------
const dokumenApp = read("../src/app/app/(launcher)/dokumen/page.tsx");
assert.match(dokumenApp, /requireIdentity\("secretariat:read"\)/, "hanya lingkup pengurus");
assert.match(dokumenApp, /loadDokumenPublik/, "daftar dokumen memakai API data tunggal");
const dokumenData = read("../src/lib/dokumen-data.ts");
assert.match(dokumenData, /document\.status = 'final'/, "hanya dokumen final");
assert.match(dokumenData, /document\.visibility = 'publik'/, "hanya klasifikasi publik");

// --- 4. Redirect rute lama ----------------------------------------------------
const nextConfig = read("../next.config.ts");
assert.match(nextConfig, /source: "\/dokumen", destination: "\/app\/dokumen"/);
assert.match(nextConfig, /source: "\/produk", destination: "\/app\/produk"/);
assert.match(nextConfig, /source: "\/produk\/pemesanan", destination: "\/app\/produk"/);
assert.ok(!/source: "\/produk\/:/.test(nextConfig), "detail produk tidak dialihkan (label QR)");

// --- 5. Nav publik bersih dari forum/produk/dokumen ---------------------------
const navigation = read("../src/config/navigation.ts");
assert.ok(!navigation.includes('href: "/dokumen"'), "dokumen tidak lagi di nav publik");
assert.ok(!navigation.includes('href: "/produk"'), "produk tidak lagi di nav publik");
assert.ok(!navigation.includes('href: "/forum"'), "forum tidak lagi di nav publik");
assert.ok(navigation.includes('href: "/komunitas"'), "papan publik /komunitas tetap ada");
const sitemap = read("../src/app/sitemap.ts");
assert.ok(!sitemap.includes('"/dokumen"'), "sitemap tidak lagi mengiklankan /dokumen");

// --- 6. Landing memperkenalkan lapisan sosial --------------------------------
const landing = read("../src/app/(public)/page.tsx");
assert.match(landing, /settings\.home\.social/, "bagian sosial memakai sakelar beranda");
assert.match(landing, /Forum &amp; Komunitas/, "judul perkenalan Forum & Komunitas");
assert.match(landing, /loadStatistikKomunitas/, "statistik perkenalan berasal dari agregat nyata");
assert.match(landing, /settings\.home\.products && settings\.features\.productCatalogue/, "pin bagian produk beranda tetap");
assert.match(landing, /getPublicSiteSettings\(\)/);
assert.match(landing, /<PublicHomeHero settings={settings/);
const schema = read("../src/lib/site-settings-schema.ts");
assert.match(schema, /"social"/, "sakelar sosial terdaftar pada skema");
assert.match(schema, /social: true/, "sosial aktif secara bawaan");

// --- 7. Navigasi dashboard mendaftarkan rumah baru ---------------------------
const launcherNav = read("../src/config/launcher-nav.ts");
assert.match(launcherNav, /"Produk", href: "\/app\/produk"/);
assert.match(launcherNav, /"Dokumen", href: "\/app\/dokumen"/);
assert.match(launcherNav, /"Forum", href: "\/forum"/);
assert.match(launcherNav, /"Komunitas", href: "\/app\/komunitas"/);
const appAccess = read("../src/lib/app-access.ts");
assert.ok(appAccess.includes('"/app/produk"') && appAccess.includes('"/app/dokumen"'), "rute baru terdaftar di launcherDestinations");

// --- 8. Konsistensi visual ruang kerja: widget & API sumber tunggal -----------
const workspaceHero = read("../src/components/workspace-hero.tsx");
assert.match(workspaceHero, /export function WorkspaceHero/, "widget hero tunggal tersedia");
assert.match(workspaceHero, /export function HeroStat/, "chip statistik hero seragam");
assert.match(workspaceHero, /p-6 sm:p-9/, "padding hero seragam");
const workspaceTabs = read("../src/components/workspace-tabs.tsx");
assert.match(workspaceTabs, /export function WorkspaceTabs/, "widget tab/penyaring tunggal tersedia");
assert.match(workspaceTabs, /min-h-\[38px\]/, "ukuran pill tab seragam");
for (const surface of ["../src/app/app/(launcher)/beranda/page.tsx", "../src/app/app/(launcher)/komunitas/page.tsx", "../src/app/forum/page.tsx", "../src/app/app/(launcher)/produk/page.tsx"]) {
  assert.match(read(surface), /WorkspaceHero/, `hero ${surface} dari widget tunggal`);
}
const forumPage = read("../src/app/forum/page.tsx");
assert.match(forumPage, /className="pb-10"/, "kontainer forum segaris dengan halaman ruang kerja");
assert.ok(!/sb-shell py-8/.test(forumPage), "forum tidak lagi membungkus padding ganda");
for (const surface of ["../src/components/komunitas-cards.tsx", "../src/app/forum/page.tsx", "../src/app/app/(launcher)/produk/page.tsx", "../src/app/app/(launcher)/dokumen/page.tsx"]) {
  assert.match(read(surface), /WorkspaceTabs/, `tab ${surface} dari widget tunggal`);
}

console.log("✓ kontrak perpindahan sosial ke dashboard (forum, produk, dokumen, landing) terpenuhi");
