/**
 * test-member-recruitment.mjs — Papan rekrutmen anggota baru (langkah 37).
 * Menguji skema 0107 + aksi src/app/actions/member-recruitment.ts terhadap
 * PGlite: penomoran kartu RKT, tautan formulir minat (unik), alur tahap
 * prospek/dihubungi/mendaftar ↔ final diterima/ditolak, catatan berjejak,
 * immutability identitas kartu, jejak audit, dan kawat halaman + nav.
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
globalThis.__recruitDb = db;
globalThis.__recruitStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__recruitDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const navigationUrl = moduleUrl(`export function redirect(url){const err=new Error('NEXT_REDIRECT:'+url);err.url=url;err.digest='NEXT_REDIRECT';throw err;}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function requireIdentity(permission){const f=globalThis.__recruitStub;if(!f.identity)throw Error('Forbidden');if(permission && !can(f.identity,permission))throw Error('Forbidden');return f.identity;}`);

await db.exec("CREATE ROLE v9_app");
for (const file of [
  "0001_v9_identity_and_membership.sql",
  "0107_member_recruitment_board.sql",
]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const aksi = await import(moduleUrl(read("../src/app/actions/member-recruitment.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("next/navigation"), JSON.stringify(navigationUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))));

assert.equal((await db.query("SELECT name FROM v9.schema_migrations WHERE name LIKE '0107%'")).rows.length, 1, "ledger 0107 tercatat");
assert.equal((await db.query("SELECT tgname FROM pg_trigger WHERE tgname='protect_member_recruitment_card'")).rows.length, 1, "trigger proteksi terpasang");
assert.equal((await db.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='v9' AND table_name IN ('member_recruitment_cards','member_recruitment_updates')")).rows[0].n, 2);
console.log("PASS 1/4 skema 0107 termuat (kartu + pembaruan + trigger + ledger)");

/* ── 2. Fikstur + pembuatan kartu ── */
const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const sekretaris = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('sekretaris-rekrut@example.test','x','active') RETURNING id")).rows[0].id;
const tamu = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('tamu-rekrut@example.test','x','active') RETURNING id")).rows[0].id;

const jalan = async (fn, fields, hasil) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  await assert.rejects(fn(form), (err) => {
    assert.equal(err.url, `/app/sekretariat/rekrutmen?result=${hasil}`, `redirect ${hasil}`);
    return true;
  });
};

globalThis.__recruitStub.identity = { userId: sekretaris, organizationId: org, permissions: ["secretariat:members:write"], name: "Sekretaris" };
await jalan(aksi.createRecruitmentCard, { candidate_name: "Siti Aminah", phone: "081234567890", source: "warga", notes: "Ditemui saat arisan" }, "recruitment-created");
const kartu1 = (await db.query("SELECT * FROM v9.member_recruitment_cards WHERE candidate_name='Siti Aminah'")).rows[0];
assert.match(kartu1.reference_no, /^RKT-\d{4}-\d{6}$/, "nomor referensi RKT-YYYY-NNNNNN");
assert.equal(kartu1.stage, "prospek", "tahap awal prospek");

const minat = (await db.query("INSERT INTO v9.membership_interests(applicant_name,phone,address,consent_version,consented_at) VALUES('Budi Santoso','089876543210','Jl. Melati No. 7','v1',now()) RETURNING id, reference_no")).rows[0];
await jalan(aksi.createRecruitmentCard, { candidate_name: "Budi Santoso", phone: "089876543210", source: "website", interest_id: minat.id, notes: "" }, "recruitment-created");
const kartu2 = (await db.query("SELECT * FROM v9.member_recruitment_cards WHERE interest_id=$1", [minat.id])).rows[0];
assert.equal(kartu2.source, "website");
assert.ok(kartu2.interest_id, "kartu tertaut formulir minat");

await jalan(aksi.createRecruitmentCard, { candidate_name: "Budi Dua", phone: "089876543211", source: "website", interest_id: minat.id, notes: "" }, "recruitment-duplicate");
await jalan(aksi.createRecruitmentCard, { candidate_name: "Ab", phone: "081234567890", source: "warga", notes: "" }, "recruitment-invalid");
await jalan(aksi.createRecruitmentCard, { candidate_name: "Nama Valid", phone: "123", source: "warga", notes: "" }, "recruitment-invalid");
await jalan(aksi.createRecruitmentCard, { candidate_name: "Nama Valid", phone: "081234567890", source: "telepon", notes: "" }, "recruitment-invalid");
await jalan(aksi.createRecruitmentCard, { candidate_name: "Nama Valid", phone: "081234567890", source: "warga", interest_id: "bukan-uuid", notes: "" }, "recruitment-invalid");
await jalan(aksi.createRecruitmentCard, { candidate_name: "Nama Valid", phone: "081234567890", source: "warga", interest_id: "11111111-2222-4333-8444-555555555555", notes: "" }, "recruitment-unavailable");
assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action='member_recruitment.created'")).rows[0].n, 2, "audit pembuatan per kartu");
console.log("PASS 2/4 kartu: nomor RKT, tautan minat unik, guard isian & sumber");

/* ── 3. Alur tahap + catatan + immutability ── */
const id1 = kartu1.id;
const id2 = kartu2.id;

await jalan(aksi.moveRecruitmentCard, { id: id1, next: "dihubungi", note: "Dihubungi via telepon, tertarik" }, "recruitment-moved");
let kartu = (await db.query("SELECT * FROM v9.member_recruitment_cards WHERE id=$1", [id1])).rows[0];
assert.equal(kartu.stage, "dihubungi");
let riwayat = (await db.query("SELECT * FROM v9.member_recruitment_updates WHERE card_id=$1 ORDER BY created_at", [id1])).rows;
assert.equal(riwayat.length, 1);
assert.equal(riwayat[0].stage_after, "dihubungi");
assert.equal(riwayat[0].note, "Dihubungi via telepon, tertarik");

await jalan(aksi.moveRecruitmentCard, { id: id1, next: "prospek", note: "" }, "recruitment-moved");
kartu = (await db.query("SELECT stage FROM v9.member_recruitment_cards WHERE id=$1", [id1])).rows[0];
assert.equal(kartu.stage, "prospek", "mundur satu tahap diizinkan di antara tahap aktif");

await jalan(aksi.moveRecruitmentCard, { id: id1, next: "diterima", note: "Berkas lengkap" }, "recruitment-moved");
assert.equal((await db.query("SELECT stage FROM v9.member_recruitment_cards WHERE id=$1", [id1])).rows[0].stage, "diterima");
await jalan(aksi.moveRecruitmentCard, { id: id1, next: "dihubungi", note: "" }, "recruitment-transition");
await jalan(aksi.moveRecruitmentCard, { id: id1, next: "diterima", note: "" }, "recruitment-transition");
await jalan(aksi.moveRecruitmentCard, { id: id1, next: "mundur", note: "" }, "recruitment-invalid");

await jalan(aksi.addRecruitmentNote, { id: id1, note: "Diterima sebagai anggota, menunggu aktivasi portal" }, "recruitment-note-added");
riwayat = (await db.query("SELECT * FROM v9.member_recruitment_updates WHERE card_id=$1 ORDER BY created_at", [id1])).rows;
assert.equal(riwayat.length, 4, "tiga perpindahan + satu catatan");
assert.equal(riwayat[3].stage_after, null, "catatan tanpa perpindahan tahap");

await jalan(aksi.moveRecruitmentCard, { id: id2, next: "ditolak", note: "Tidak dapat dihubungi" }, "recruitment-moved");
assert.equal((await db.query("SELECT stage FROM v9.member_recruitment_cards WHERE id=$1", [id2])).rows[0].stage, "ditolak");
await jalan(aksi.moveRecruitmentCard, { id: id2, next: "prospek", note: "" }, "recruitment-transition");

assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.audit_events WHERE action LIKE 'member_recruitment.stage.%'")).rows[0].n, 4);
await assert.rejects(
  db.query("UPDATE v9.member_recruitment_cards SET reference_no='RKT-PALSU' WHERE id=$1", [id1]),
  /immutable/,
  "identitas kartu tidak dapat diubah",
);

globalThis.__recruitStub.identity = { userId: tamu, organizationId: org, permissions: ["secretariat:read"], name: "Tamu" };
const formTanpaIzin = new FormData();
formTanpaIzin.set("id", id1);
formTanpaIzin.set("note", "izin?");
await assert.rejects(aksi.addRecruitmentNote(formTanpaIzin), /Forbidden/, "tanpa secretariat:members:write ditolak");
console.log("PASS 3/4 alur: maju/mundur antar tahap aktif, final terkunci, catatan berjejak, immutability");

/* ── 4. Kawat halaman + nav ── */
const sumberAksi = read("../src/app/actions/member-recruitment.ts");
assert.match(sumberAksi, /^"use server";/, "aksi server diawali use server");

const halaman = read("../src/app/app/(area)/sekretariat/rekrutmen/page.tsx");
assert.match(halaman, /requireIdentity\("secretariat:read"\)/, "halaman dijaga secretariat:read");
assert.match(halaman, /secretariat:members:write/, "penulisan dijaga izin khusus");
assert.match(halaman, /moveRecruitmentCard/, "form perpindahan tahap terkait aksi");
assert.match(halaman, /addRecruitmentNote/, "form catatan terkait aksi");
assert.match(halaman, /membership_interests/, "formulir minat ditampilkan");

const konfigurasi = read("../src/config/apps.ts");
assert.match(konfigurasi, /label: "Papan Rekrutmen", href: "\/app\/sekretariat\/rekrutmen"/, "nav sekretariat memuat Papan Rekrutmen");
console.log("PASS 4/4 kawat: halaman, izin, formulir minat, dan nav terhubung");
