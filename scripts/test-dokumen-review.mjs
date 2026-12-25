// test-dokumen-review — mandat Document Center T3 (rancangan §5 §7; mandat §E §I;
// aturan mengikat: pencipta≠pemverifikasi; dokumen publik TIDAK langsung terbit
// hanya karena diunggah).
//
// Membuktikan TANPA server:
//   1. PERILAKU izin nyata (session.ts + identity.ts ditranspile apa adanya,
//      mock batas seperti test-d1-peran): document_center:review/approve/publish
//      dipegang peran yang benar; DITOLAK untuk peran lain (positif + ditolak);
//      super_admin wildcard tetap; "documents:*" milik sekretariat TIDAK
//      otomatis memberi kewenangan baru (namespace terpisah, keputusan sadar);
//   2. migrasi 0134 aditif/NULLable/idempoten/self-registration/TANPA backfill;
//   3. kontrak sumber: rute review menjaga tiap aksi dgn izin yang benar,
//      pencipta≠pemverifikasi, catatan wajib saat menolak, transisi terbatas,
//      audit before/after, pesan jujur "TIDAK otomatis tampil publik"; unggahan
//      kelas publik → status 'menunggu'; TAK ADA jalur render publik baru.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

// --- 1: perilaku izin nyata (pola mock test-d1-peran) ---
const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText
  ).toString("base64");
const react = moduleUrl("export const cache=fn=>fn;");
const headers = moduleUrl(
  "export const headers=async()=>new Headers();export const cookies=async()=>({get:()=>undefined,set:()=>{},delete:()=>{}});"
);
const navigation = moduleUrl("export function redirect(url){throw new Error('redirect:'+url);}");
const db = moduleUrl(
  "export const rowsFromResult=x=>x;export const withConnectRetry=fn=>fn();export const getV9Sql=()=>{throw new Error('db tidak dipakai di uji review');};"
);
const identityUrl = moduleUrl(read("src/lib/identity.ts"));
const sessionSource = read("src/lib/session.ts")
  .replace('import "server-only";', "")
  .replace('from "react"', `from "${react}"`)
  .replace('from "next/headers"', `from "${headers}"`)
  .replace('from "next/navigation"', `from "${navigation}"`)
  .replace('from "@/lib/db"', `from "${db}"`)
  .replace(/from "@\/lib\/identity"/g, `from "${identityUrl}"`);
const session = await import(moduleUrl(sessionSource));
const identityMod = await import(identityUrl);

const idFor = (roleKey, fieldKey = null) => ({
  userId: "u", organizationId: "o", memberId: "m", name: "n", roleKey, fieldKey,
  permissions: session.permissionsFor(roleKey, fieldKey),
});
const can = identityMod.can;

// Positif: pemegang yang benar.
assert.equal(can(idFor("organization_admin"), "document_center:review"), true, "organization_admin memegang review");
assert.equal(can(idFor("secretary"), "document_center:review"), true, "secretary memegang review");
assert.equal(can(idFor("chair"), "document_center:approve"), true, "chair memegang approve (P5: keputusan)");
assert.equal(can(idFor("chair"), "document_center:publish"), true, "chair memegang publish");
assert.equal(can(idFor("super_admin"), "document_center:approve"), true, "super_admin wildcard tetap berlaku");
// Ditolak: peran lain + pemisahan kewenangan.
for (const role of ["member", "treasurer", "cashier", "platform_admin", "government_viewer"]) {
  assert.equal(can(idFor(role), "document_center:review"), false, `${role} TIDAK boleh review`);
  assert.equal(can(idFor(role), "document_center:approve"), false, `${role} TIDAK boleh approve`);
  assert.equal(can(idFor(role), "document_center:publish"), false, `${role} TIDAK boleh publish`);
}
assert.equal(can(idFor("organization_admin"), "document_center:approve"), false, "organization_admin TIDAK memegang approve (Ketua-only)");
assert.equal(can(idFor("secretary"), "document_center:publish"), false, "secretary TIDAK memegang publish");
assert.equal(can(idFor("chair"), "document_center:review"), false, "chair TIDAK memegang review (pemisahan tugas)");
// Namespace terpisah: "documents:*" sekretariat TIDAK otomatis = document_center:*.
{
  const secretaryIdentity = idFor("secretary");
  assert.ok(secretaryIdentity.permissions.includes("documents:*"), "secretary memang memegang documents:* (sekretariat)");
  assert.equal(can({ ...secretaryIdentity, permissions: ["documents:*"] }, "document_center:approve"), false,
    "wildcard documents:* TIDAK boleh bocor menjadi kewenangan Pusat Dokumen (namespace terpisah)");
}

// --- 2: migrasi 0134 ---
const migration = read("db/migrations/0134_document_review_workflow.sql");
assert.match(migration, /ADD COLUMN IF NOT EXISTS review_status text/, "kolom review_status aditif");
assert.match(migration, /review_status IN \('menunggu', 'disetujui', 'ditolak', 'terbit'\)/, "CHECK 4 status");
assert.match(migration, /ADD COLUMN IF NOT EXISTS reviewed_by uuid/, "reviewed_by aditif");
assert.match(migration, /ADD COLUMN IF NOT EXISTS reviewed_at timestamptz/, "reviewed_at aditif");
assert.match(migration, /ADD COLUMN IF NOT EXISTS review_note text/, "review_note aditif");
assert.match(migration, /ADD COLUMN IF NOT EXISTS published_at timestamptz/, "published_at aditif");
assert.match(migration, /ON CONFLICT \(name\) DO NOTHING/, "self-registration idempoten");
assert.ok(!/DROP\s+(TABLE|COLUMN)/i.test(migration), "tanpa DROP");
assert.ok(!/UPDATE\s+v9\.file_assets\s+SET\s+review_status/i.test(migration), "TANPA backfill — baris lama NULL (#D1)");

// --- 3: kontrak sumber rute review ---
const route = read("src/app/api/files/[id]/review/route.ts");
assert.match(route, /setujui: "document_center:approve"/, "setujui butuh document_center:approve");
assert.match(route, /tolak: "document_center:review"/, "tolak butuh document_center:review");
assert.match(route, /terbitkan: "document_center:publish"/, "terbitkan butuh document_center:publish");
assert.match(route, /uploaded_by === identity\.userId/, "pencipta≠pemverifikasi ditegakkan");
assert.ok(route.includes(" pencipta ≠ pemverifikasi"), "alasan penolakan tertulis jujur");
assert.ok(route.includes("Penolakan wajib disertai catatan alasan"), "menolak wajib bercatatan");
assert.match(route, /if \(asset\.document_class !== "publik"\)/, "alur review hanya untuk kelas publik");
assert.match(route, /if \(fromStatus !== "menunggu"\) return fail\("Hanya dokumen berstatus menunggu/, "transisi menunggu→disetujui dijaga");
assert.match(route, /if \(fromStatus !== "disetujui"\) return fail\("Hanya dokumen disetujui yang dapat diterbitkan/, "transisi disetujui→terbit dijaga");
assert.ok(route.includes("berkas TIDAK otomatis tampil ke publik"), "pesan jujur: terbit ≠ tampil publik (kanal T8/#E8)");
assert.ok(route.includes("kirimNotifikasi"), "notifikasi review memakai satu pintu existing");
assert.ok(route.includes('kind: "document_center.review_status"'), "notifikasi berasal dari transisi review nyata");
assert.ok(route.includes("fileAssetsHasDocumentCenterColumns"), "route review menjaga probe kolom metadata sebelum membaca title");
assert.ok(route.includes("updated.title || updated.file_name"), "isi notifikasi memakai data baris review yang baru diperbarui");
assert.ok(route.includes("recipientId && recipientId !== identity.userId"), "notifikasi hanya untuk pengunggah yang bukan pelaku");
assert.match(route, /["']file\.document_approved["']/, "audit saat menyetujui");
assert.match(route, /["']file\.document_rejected["']/, "audit saat menolak");
assert.match(route, /["']file\.document_published["']/, "audit saat menerbitkan");
assert.match(route, /before_state, after_state/, "audit menyimpan before/after");
assert.ok(!/CREATE TABLE/i.test(route), "tanpa tabel baru (§M)");

const upload = read("src/app/api/files/route.ts");
assert.match(upload, /const initialReviewStatus = documentClass === "publik" \? "menunggu" : null/, "unggahan kelas publik langsung berstatus menunggu — TIDAK otomatis terbit");
assert.ok(upload.includes("tidak otomatis terbit hanya karena diunggah"), "pesan unggah publik jujur");

// TAK ADA jalur render publik baru: loader dokumen publik tetap milik sekretariat.
const publikLoader = read("src/lib/dokumen-data.ts");
assert.ok(!/file_assets/.test(publikLoader), "loader dokumen publik TIDAK menyentuh file_assets (render publik = T8/#E8)");

const page = read("src/app/app/(area)/berkas/page.tsx");
assert.ok(page.includes('can(identity, "document_center:review")'), "panel aksi hanya dirender utk yang berwenang (server tetap menjaga)");
assert.ok(page.includes("Menunggu review"), "badge/filter status review hadir");
assert.ok(page.includes('item.key !== "review" || reviewColumnsReady'), "filter review disembunyikan bila migrasi 0134 belum diterapkan (jujur)");

const d1 = read("scripts/test-d1-peran.mjs");
assert.ok(d1.includes('"document_center:review"'), "matrix D1 diperbarui sengaja (aditif)");
assert.ok(d1.includes('"document_center:approve", "document_center:publish"'), "matrix D1: chair memegang approve+publish");

console.log("OK test-dokumen-review: izin document_center (positif+ditolak, namespace terpisah dr documents:*) + migrasi 0134 tanpa backfill + transisi terjaga + pencipta≠pemverifikasi + audit + tanpa render publik baru — semua terbukti.");
