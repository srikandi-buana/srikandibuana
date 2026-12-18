/**
 * test-secretariat-letter-dispositions.mjs — Surat & disposisi sekretariat
 * lanjutan (langkah 35). Menguji skema 0106 + aksi
 * src/app/actions/secretariat-letter-dispositions.ts terhadap PGlite: penomoran
 * disposisi per surat, instruksi+tenggat, alur menunggu → dikerjakan → selesai,
 * guard transisi & immutability kolom pembuatan, jejak audit, cascade koreksi
 * surat, dan kawat halaman surat/ekspedisi.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema nyata + aksi ── */
const db = new PGlite();
globalThis.__dispDb = db;
globalThis.__dispStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__dispDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__dispStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);
const letterInputUrl = moduleUrl(`export function isLetterDate(v){if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(v)||v<'1900-01-01')return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0005_secretariat_letters.sql",
  "0106_secretariat_letter_dispositions.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const aksi = await import(moduleUrl(read("../src/app/actions/secretariat-letter-dispositions.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/secretariat-letter-input"), JSON.stringify(letterInputUrl))));

assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0106%'")).rows.length, 1, "ledger 0106 tercatat");
assert.equal((await db.query("SELECT tgname FROM pg_trigger WHERE tgname='protect_letter_disposition'")).rows.length, 1, "trigger proteksi terpasang");
console.log("PASS 1/4 skema 0106 termuat (tabel + trigger + ledger)");

/* ── 2. Fikstur + disposisi pertama ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const sekretaris = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('sekretaris-disposisi@example.test','x','active') RETURNING id")).rows[0].id;
const staf = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('staf-disposisi@example.test','x','active') RETURNING id")).rows[0].id;
const letterId = (await db.query("INSERT INTO v9.secretariat_letters(organization_id,direction,number,subject,counterpart,letter_date,assignee_label,created_by) VALUES($1,'masuk','005/UND/2026','Undangan Rapat Anggota','Dinas Koperasi','2026-05-01','Sekretaris',$2) RETURNING id", [org, sekretaris])).rows[0].id;

const jalan = async (fn, fields, hasil) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  await assert.rejects(fn(form), (err) => {
    assert.equal(err.url, `/app/sekretariat/surat?result=${hasil}`, `redirect ${hasil}`);
    return true;
  });
};

globalThis.__dispStub.identity = { userId: sekretaris, organizationId: org, permissions: ["secretariat:letters:write"], name: "Sekretaris" };
await jalan(aksi.disposeSecretariatLetter, { letter_id: letterId, assigned_label: "Bidang Usaha", instruction: "Menyiapkan bahan paparan", due_date: "2026-06-01" }, "disposition-created");
await jalan(aksi.disposeSecretariatLetter, { letter_id: letterId, assigned_label: "Bendahara", instruction: "Menyiapkan kontribusi acara", due_date: "" }, "disposition-created");

const disposisi = (await db.query("SELECT * FROM v9.secretariat_letter_dispositions WHERE letter_id=$1 ORDER BY disposition_no", [letterId])).rows;
assert.equal(disposisi.length, 2);
assert.equal(disposisi[0].disposition_no, 1);
assert.equal(disposisi[1].disposition_no, 2, "nomor disposisi berurutan per surat");
assert.equal(disposisi[0].status, "menunggu");
assert.equal(disposisi[0].due_date.toISOString().slice(0, 10), "2026-06-01");
assert.equal(disposisi[1].due_date, null, "tenggat boleh kosong");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_letter.disposed'")).rows[0].n, 2, "audit disposisi per baris");

await jalan(aksi.disposeSecretariatLetter, { letter_id: "bukan-uuid", assigned_label: "Bidang", instruction: "Instruksi", due_date: "" }, "disposition-invalid");
await jalan(aksi.disposeSecretariatLetter, { letter_id: letterId, assigned_label: "A", instruction: "Instruksi", due_date: "" }, "disposition-invalid");
await jalan(aksi.disposeSecretariatLetter, { letter_id: letterId, assigned_label: "Bidang", instruction: "", due_date: "" }, "disposition-invalid");
await jalan(aksi.disposeSecretariatLetter, { letter_id: letterId, assigned_label: "Bidang", instruction: "Instruksi", due_date: "31-01-2026" }, "disposition-invalid");
await jalan(aksi.disposeSecretariatLetter, { letter_id: "11111111-2222-4333-8444-555555555555", assigned_label: "Bidang", instruction: "Instruksi", due_date: "" }, "disposition-unavailable");

globalThis.__dispStub.identity = { userId: staf, organizationId: org, permissions: ["secretariat:read"], name: "Staf" };
const formTanpaIzin = new FormData();
formTanpaIzin.set("letter_id", letterId);
await assert.rejects(aksi.disposeSecretariatLetter(formTanpaIzin), /Forbidden/, "tanpa secretariat:letters:write ditolak");
console.log("PASS 2/4 disposisi: nomor berurutan, audit per baris, guard isian & kewenangan");

/* ── 3. Alur status + immutability + cascade ── */
globalThis.__dispStub.identity = { userId: sekretaris, organizationId: org, permissions: ["secretariat:letters:write"], name: "Sekretaris" };
const id1 = disposisi[0].id;
const id2 = disposisi[1].id;

await jalan(aksi.progressSecretariatLetterDisposition, { id: id1, next: "dikerjakan", notes: "Sedang disiapkan bahan paparannya" }, "disposition-updated");
let baris = (await db.query("SELECT * FROM v9.secretariat_letter_dispositions WHERE id=$1", [id1])).rows[0];
assert.equal(baris.status, "dikerjakan");
assert.equal(baris.notes, "Sedang disiapkan bahan paparannya");

await jalan(aksi.progressSecretariatLetterDisposition, { id: id1, next: "selesai", notes: "Bahan paparan siap" }, "disposition-updated");
baris = (await db.query("SELECT * FROM v9.secretariat_letter_dispositions WHERE id=$1", [id1])).rows[0];
assert.equal(baris.status, "selesai");
assert.equal(baris.completed_by, sekretaris, "penyelesaian tercatat");
assert.ok(baris.completed_at, "waktu penyelesaian tercatat");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='secretariat_letter_disposition.status.selesai'")).rows[0].n, 1);

await jalan(aksi.progressSecretariatLetterDisposition, { id: id2, next: "selesai", notes: "" }, "disposition-transition");
await jalan(aksi.progressSecretariatLetterDisposition, { id: id1, next: "dikerjakan", notes: "" }, "disposition-transition");
await jalan(aksi.progressSecretariatLetterDisposition, { id: "bukan-uuid", next: "selesai", notes: "" }, "disposition-invalid");

await assert.rejects(
  db.query("UPDATE v9.secretariat_letter_dispositions SET disposed_by=$2 WHERE id=$1", [id1, staf]),
  /immutable/,
  "kolom pembuatan disposisi tidak dapat diubah",
);
await assert.rejects(
  db.query("UPDATE v9.secretariat_letter_dispositions SET status='selesai' WHERE id=$1", [id2]),
  /check|violat/i,
  "selesai wajib berpenyelesaian",
);

await db.query("DELETE FROM v9.secretariat_letters WHERE id=$1", [letterId]);
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.secretariat_letter_dispositions WHERE letter_id=$1", [letterId])).rows[0].n, 0, "koreksi hapus surat ikut menghapus disposisi (cascade)");
console.log("PASS 3/4 alur menunggu→dikerjakan→selesai, guard transisi, immutability, cascade");

/* ── 4. Kawat halaman ── */
const sumberAksi = read("../src/app/actions/secretariat-letter-dispositions.ts");
assert.match(sumberAksi, /^"use server";/, "aksi server diawali use server");

const halamanSurat = read("../src/app/app/(area)/sekretariat/surat/page.tsx");
assert.match(halamanSurat, /secretariat_letter_dispositions/, "halaman surat memuat disposisi");
assert.match(halamanSurat, /dispositions=\{dispositions\}/, "data disposisi diteruskan ke klien");

const klienSurat = read("../src/app/app/(area)/sekretariat/surat/surat-client.tsx");
assert.match(klienSurat, /disposeSecretariatLetter/, "form disposisi terkait aksi");
assert.match(klienSurat, /progressSecretariatLetterDisposition/, "form tindak lanjut terkait aksi");
assert.match(klienSurat, /function DisposisiSurat/, "komponen disposisi surat ada");

const halamanEkspedisi = read("../src/app/app/(area)/sekretariat/ekspedisi/page.tsx");
assert.match(halamanEkspedisi, /Tenggat disposisi/, "ekspedisi memuat tenggat disposisi");
assert.match(halamanEkspedisi, /status <> 'selesai'/, "hanya disposisi terbuka yang dipantau");
console.log("PASS 4/4 kawat halaman: surat, klien, dan ekspedisi terhubung aksi disposisi");
