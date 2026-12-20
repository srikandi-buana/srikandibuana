/**
 * test-citra-lahan.mjs — Drone & citra lahan (langkah 50).
 * 5 bagian: (1) skema 0118; (2) aksi capture (guard, aset, audit);
 * (3) anotasi (validasi titik & statistik jujur); (4) lib perubahan +
 * hapus cascade; (5) kawat sumber.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema 0118 ── */
console.log("=== 1. Skema 0118 (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__tutStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const citraUrl = moduleUrl(read("../src/lib/citra-lahan.ts"));

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0008_secretariat_document_register_and_files.sql",
  "0009_field_applications_operational_core.sql",
  "0011_agriculture_production_records.sql",
  "0043_shared_cloudinary_file_service.sql",
  "0118_field_imagery.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}
const org = (await db.query("SELECT id::text AS id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const person = (await db.query("INSERT INTO v9.people(full_name) VALUES('Pengguna Uji') RETURNING id")).rows[0].id;
const user = (await db.query("INSERT INTO v9.user_accounts(person_id,email,password_hash) VALUES($1,'citra@example.test','x') RETURNING id", [person])).rows[0].id;
const plot = (await db.query("INSERT INTO v9.agriculture_plots(organization_id,field_key,plot_code,owner_label,village,commodity,area_ha) VALUES($1,'pertanian','PETAK-01','Pemilik Uji','Ngadimulyo','Cabai',0.5) RETURNING id::text AS id", [org])).rows[0].id;

for (const tabel of ["field_imagery_captures", "field_imagery_annotations"]) {
  assert.equal(Number((await db.query(`SELECT count(*) FROM v9.${tabel}`)).rows[0].count), 0, `v9.${tabel} siap`);
}
await assert.rejects(
  () => db.query("INSERT INTO v9.field_imagery_captures(organization_id,field_key,asset_id,captured_at,source) VALUES ($1,'pertanian',$2,now(),'balon')", [org, randomUUID()]),
  /check|source/i,
  "sumber di luar daftar ditolak CHECK",
);
const ledger = (await db.query("SELECT checksum FROM v9.schema_migrations WHERE name = '0118_field_imagery.sql'")).rows[0];
assert.equal(ledger?.checksum, "sha256:field-imagery-20261230", "checksum ledger 0118");
console.log("PASS 1 — skema 0118 (tabel, CHECK, ledger)");

/* ── 2. Aksi capture (runtime) ── */
console.log("=== 2. Aksi capture (runtime) ===");
const aksi = await import(moduleUrl(read("../src/app/actions/citra-lahan.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/citra-lahan"), JSON.stringify(citraUrl))));

const buatAset = async (mime = "image/png", nama = "drone-01.png") => {
  const id = randomUUID();
  await db.query(
    "INSERT INTO v9.file_assets(id,organization_id,uploaded_by,category,scope_kind,file_name,mime_type,size_bytes,sha256,cloudinary_asset_id,cloudinary_public_id,cloudinary_resource_type,cloudinary_delivery_type,cloudinary_version) VALUES($1,$2,$3,'citra-lahan','self',$4,$5,100,$6,$7,$8,'image','authenticated',1)",
    [id, org, user, nama, mime, "a".repeat(64), `aset-${id}`, `pub-${id}`],
  );
  return id;
};
const kini = () => new Date().toISOString();

// Guard: tanpa izin data:write → ditolak.
globalThis.__tutStub.identity = { userId: user, organizationId: org, permissions: ["field:pertanian:manage"] };
{
  const aset = await buatAset();
  await assert.rejects(() => aksi.registerCitraCapture({ fieldKey: "pertanian", assetId: aset, capturedAt: kini() }), /Forbidden/, "guard field:data:write");
}
globalThis.__tutStub.identity = { userId: user, organizationId: org, permissions: ["field:pertanian:data:write", "field:pertanian:manage"] };

const aset1 = await buatAset();
const capture = await aksi.registerCitraCapture({
  fieldKey: "pertanian", assetId: aset1, plotId: plot, capturedAt: kini(), altitudeM: 42.5, source: "drone", note: "Terbang pagi",
});
assert.equal(capture.ok, true, capture.message);
assert.ok(capture.captureId, "captureId dikembalikan");
{
  const row = (await db.query("SELECT plot_id::text AS plot_id, altitude_m, source FROM v9.field_imagery_captures WHERE id = $1", [capture.captureId])).rows[0];
  assert.equal(row.plot_id, plot, "petak tertaut");
  assert.equal(Number(row.altitude_m), 42.5);
  assert.equal(row.source, "drone");
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action = 'imagery.capture_registered'")).rows[0];
  assert.equal(Number(audit.count), 1, "audit capture_registered");
}
assert.equal((await aksi.registerCitraCapture({ fieldKey: "pertanian", assetId: aset1, capturedAt: kini() })).ok, false, "aset tidak boleh dipakai dua capture");
{
  const asetTeks = await buatAset("text/plain", "catatan.txt");
  assert.equal((await aksi.registerCitraCapture({ fieldKey: "pertanian", assetId: asetTeks, capturedAt: kini() })).ok, false, "non-gambar ditolak");
  assert.equal((await aksi.registerCitraCapture({ fieldKey: "pertanian", assetId: randomUUID(), capturedAt: kini() })).ok, false, "aset tak dikenal ditolak");
}
{
  const asetMasaDepan = await buatAset();
  const hasil = await aksi.registerCitraCapture({
    fieldKey: "pertanian", assetId: asetMasaDepan, capturedAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  assert.equal(hasil.ok, false, "waktu pengambilan masa depan ditolak");
  assert.match(hasil.message, /masa depan/);
}
{
  const asetTinggi = await buatAset();
  assert.equal((await aksi.registerCitraCapture({ fieldKey: "pertanian", assetId: asetTinggi, capturedAt: kini(), altitudeM: 20000 })).ok, false, "ketinggian 0–10.000 m");
}
console.log("PASS 2 — aksi capture (guard, aset, validasi, audit)");

/* ── 3. Anotasi (runtime) ── */
console.log("=== 3. Anotasi (runtime) ===");
const titik3 = [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.1 }, { x: 0.3, y: 0.4 }];
const statistik = { meanR: 50, meanG: 150, meanB: 50, pixelCount: 1234 };
{
  const hasil = await aksi.simpanAnotasiCitra({ captureId: capture.captureId, label: "petak timur", points: titik3, stats: statistik });
  assert.equal(hasil.ok, true, hasil.message);
  const row = (await db.query("SELECT greenness, pixel_count, mean_g FROM v9.field_imagery_annotations WHERE id = $1", [hasil.annotationId])).rows[0];
  const harapan = (2 * 150 - 50 - 50) / (2 * 255);
  assert.ok(Math.abs(Number(row.greenness) - harapan) < 1e-9, "greenness dihitung ulang server sesuai rumus");
  assert.equal(Number(row.pixel_count), 1234);
}
assert.equal((await aksi.simpanAnotasiCitra({ captureId: capture.captureId, label: "x", points: titik3, stats: statistik })).ok, false, "label 2–80 karakter");
assert.equal((await aksi.simpanAnotasiCitra({ captureId: capture.captureId, label: "dua titik", points: titik3.slice(0, 2), stats: statistik })).ok, false, "poligon minimal 3 titik");
assert.equal((await aksi.simpanAnotasiCitra({
  captureId: capture.captureId, label: "luar gambar", points: [{ x: 1.5, y: 0.2 }, ...titik3.slice(1)], stats: statistik,
})).ok, false, "koordinat 0..1");
assert.equal((await aksi.simpanAnotasiCitra({ captureId: capture.captureId, label: "merah palsu", points: titik3, stats: { ...statistik, meanR: 300 } })).ok, false, "rata-rata warna 0..255");
assert.equal((await aksi.simpanAnotasiCitra({ captureId: capture.captureId, label: "nol px", points: titik3, stats: { ...statistik, pixelCount: 0 } })).ok, false, "pixel_count positif");
assert.equal((await aksi.simpanAnotasiCitra({ captureId: randomUUID(), label: "capture hantu", points: titik3, stats: statistik })).ok, false, "capture tak dikenal ditolak");

const anotasiId = (await db.query("SELECT id::text AS id FROM v9.field_imagery_annotations WHERE label = 'petak timur'")).rows[0].id;
assert.equal((await aksi.hapusAnotasiCitra(anotasiId, "x")).ok, false, "alasan hapus 3–500 karakter");
{
  const hasil = await aksi.hapusAnotasiCitra(anotasiId, "Salah tandai saat uji");
  assert.equal(hasil.ok, true, hasil.message);
  assert.equal(Number((await db.query("SELECT count(*) FROM v9.field_imagery_annotations WHERE id = $1", [anotasiId])).rows[0].count), 0, "anotasi terhapus");
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action = 'imagery.annotation_deleted'")).rows[0];
  assert.equal(Number(audit.count), 1, "audit annotation_deleted");
}
console.log("PASS 3 — anotasi (validasi titik & statistik, hapus beralasan)");

/* ── 4. Lib perubahan + hapus cascade (runtime) ── */
console.log("=== 4. Lib perubahan + hapus cascade ===");
const lib = await import(citraUrl);
assert.ok(Math.abs(lib.hitungKehijauan(50, 150, 50) - (2 * 150 - 50 - 50) / 510) < 1e-12, "rumus kehijauan");
assert.equal(lib.validasiTitikAnotasi([{ x: 0, y: 0 }, { x: 1, y: 0 }]).valid, false, "minimal 3 titik");
assert.equal(lib.validasiTitikAnotasi([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 0.2 }]).valid, true);
{
  const deret = lib.ringkasanPerubahan([
    { label: "petak timur", plotCode: "PETAK-01", capturedAt: "2026-11-01T01:00:00Z", greenness: 0.3 },
    { label: "petak timur", plotCode: "PETAK-01", capturedAt: "2026-12-01T01:00:00Z", greenness: 0.42 },
    { label: "petak barat", plotCode: "PETAK-01", capturedAt: "2026-12-01T01:00:00Z", greenness: 0.1 },
  ]);
  assert.equal(deret.length, 2, "dikelompokkan per petak+label");
  const timur = deret.find((d) => d.label === "petak timur");
  assert.ok(Math.abs((timur.selisih ?? 0) - 0.12) < 1e-9, "selisih indeks terhitung");
  assert.match(timur.keterangan, /perubahan warna, bukan diagnosis/, "keterangan jujur");
  const barat = deret.find((d) => d.label === "petak barat");
  assert.match(barat.keterangan, /baru satu kali diukur/);
}
{
  const hasil = await aksi.hapusCitraCapture(capture.captureId, "Capture uji dihapus");
  assert.equal(hasil.ok, true, hasil.message);
  assert.match(hasil.message, /aset berkas tetap di arsip/);
  assert.equal(Number((await db.query("SELECT count(*) FROM v9.field_imagery_captures WHERE id = $1", [capture.captureId])).rows[0].count), 0, "capture terhapus");
  const audit = (await db.query("SELECT count(*) FROM v9.audit_events WHERE action = 'imagery.capture_deleted'")).rows[0];
  assert.equal(Number(audit.count), 1, "audit capture_deleted");
}
console.log("PASS 4 — lib perubahan (jujur) + hapus cascade");

/* ── 5. Kawat sumber ── */
console.log("=== 5. Kawat sumber ===");
const migrasi = read("../db/migrations/0118_field_imagery.sql");
assert.match(migrasi, /'sha256:field-imagery-20261230'/);
assert.match(migrasi, /GRANT SELECT, INSERT, DELETE ON v9\.field_imagery_captures TO v9_app/);
assert.match(migrasi, /greenness double precision NOT NULL CHECK \(greenness >= -1 AND greenness <= 1\)/);

const aksiSrc = read("../src/app/actions/citra-lahan.ts");
assert.equal(aksiSrc.split("\n")[0], '"use server";');
assert.match(aksiSrc, /requireIdentity\(`field:\$\{[A-Za-z]+\}:data:write`\)/);
assert.match(aksiSrc, /imagery\.capture_registered/);
assert.match(aksiSrc, /imagery\.annotation_saved/);
assert.match(aksiSrc, /imagery\.capture_deleted/);

const consoleSrc = read("../src/components/citra-console.tsx");
assert.match(consoleSrc, /bukan diagnosis kesehatan tanaman/);
assert.match(consoleSrc, /getImageData/);
assert.match(consoleSrc, /citra-lahan/);

const filesSrc = read("../src/app/api/files/[id]/route.ts");
assert.match(filesSrc, /citra-lahan/);
assert.match(filesSrc, /field:\$\{fieldKey\}:read/);

const navSrc = read("../src/config/field-nav.ts");
assert.match(navSrc, /key: "citra", label: "Citra Lahan"/);
const pageSrc = read("../src/app/app/(area)/bidang/[field]/[section]/page.tsx");
assert.match(pageSrc, /section === "citra"/);
assert.match(pageSrc, /FieldCitraSection/);
const dataSrc = read("../src/lib/citra-data.ts");
assert.match(dataSrc, /json_build_object/);
assert.match(dataSrc, /greenness/);
console.log("PASS 5 — kawat sumber (nav, dispatch, guard, label jujur)");

console.log("ALL 5 PARTS PASS");
