/** Static contract: CMS halaman publik + riwayat revisi (Website Studio). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

const migration = read("db/migrations/0056_website_page_cms.sql");
const action = read("src/app/actions/website-pages.ts");
const publicLib = read("src/lib/public-website-pages.ts");
const publicPage = read("src/app/(public)/[slug]/page.tsx");
const manager = read("src/components/studio/website-pages-manager.tsx");
const studioWebsite = read("src/app/studio/website/page.tsx");

// ── Skema ──
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.website_pages/, "0056 wajib memuat tabel halaman");
assert.match(migration, /CREATE TABLE IF NOT EXISTS v9\.website_page_revisions/, "0056 wajib memuat tabel revisi");
assert.match(migration, /UNIQUE \(page_id, revision\)/, "nomor revisi unik per halaman");
assert.match(migration, /restored_from integer/, "revisi harus mencatat sumber pemulihan");
assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE ON v9\.website_pages TO v9_app/, "GRANT v9_app halaman");
assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE ON v9\.website_page_revisions TO v9_app/, "GRANT v9_app revisi");
assert.match(migration, /schema_migrations/, "0056 wajib tercatat di schema_migrations");
assert.match(migration, /status IN \('draft', 'published'\)/, "status halaman draf/terbit");

// ── Aksi server ──
assert.match(action, /export async function saveWebsitePage/, "aksi simpan halaman wajib ada");
assert.match(action, /export async function restoreWebsitePageRevision/, "aksi pemulihan revisi wajib ada");
assert.match(action, /export async function deleteWebsitePage/, "aksi hapus halaman wajib ada");
assert.match(action, /requireIdentity\("cms:publish"\)/, "semua aksi wajib bergerbang cms:publish");
assert.match(action, /RESERVED_SLUGS/, "slug rute sistem wajib dipesan");
assert.match(action, /website_page_revisions/, "penyimpanan wajib mencatat revisi");
assert.match(action, /restored_from/, "pemulihan wajib mencatat asal revisi");
assert.match(action, /ON CONFLICT \(organization_id, slug\) DO NOTHING/, "benturan slug wajib ditolak dengan aman");
assert.match(action, /revalidatePath\("\/studio\/website"\)/, "simpan wajib menyegarkan studio");

// ── Halaman publik ──
assert.match(publicLib, /status = 'published'/, "hanya halaman terbit yang dapat dibaca publik");
assert.match(publicPage, /generateMetadata/, "halaman CMS wajib punya metadata SEO");
assert.match(publicPage, /notFound\(\)/, "halaman draf/hilang wajib 404");
assert.match(publicPage, /getPublicWebsitePage/, "halaman publik memakai bacaan CMS");

// ── UI studio (Modal untuk formulir interaksi) ──
assert.match(manager, /useActionState\(saveWebsitePage/, "editor memakai server action simpan");
assert.match(manager, /useActionState\(restoreWebsitePageRevision/, "daftar revisi memakai aksi pemulihan");
assert.match(manager, /useActionState\(deleteWebsitePage/, "konfirmasi hapus memakai aksi hapus");
assert.match(manager, /<Modal/, "formulir interaksi CMS wajib popup/Modal");
assert.ok(manager.includes("Halaman baru"), "manajer wajib punya pintu halaman baru");
assert.ok(manager.includes("Riwayat revisi"), "manajer wajib menampilkan riwayat revisi");
assert.match(studioWebsite, /id="cms"/, "Website Studio wajib memuat seksi CMS");
assert.match(studioWebsite, /<Suspense/, "manajer berbasis useSearchParams wajib dibungkus Suspense");

console.log("verify-website-pages-contract: OK");
