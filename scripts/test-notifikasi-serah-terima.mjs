#!/usr/bin/env node
/**
 * test-notifikasi-serah-terima — §6.4-4 (V10 Fase 5): notifikasi saat alert
 * & serah-terima. Bagian ALERT sudah diuji test-sensor-iot ("notifikasi
 * terkirim sekali" pada transisi). Skrip ini menutup bagian SERAH-TERIMA:
 * route nyata `POST /api/mobile/secretariat/documents/[id]/handover` dengan
 * skema nyata (0001+0008+0040+0043+0045+0094) + fixture surat keluar final
 * yang lolos gerbang verifikasi bertingkat route.
 *
 * Yang diuji:
 *  1. Tindak lanjut tercatat (log + audit) untuk surat keluar final.
 *  2. Notifikasi terkirim ke pihak penanggung jawab surat (finalized_by),
 *     BUKAN ke pelakunya sendiri — dengan sumber kejadian = baris log.
 *  3. Pelaku = penanggung jawab → tidak ada notifikasi diri sendiri.
 *  4. Kegagalan push TIDAK menggagalkan pencatatan (fire-and-forget).
 *
 * Jujur: kirimNotifikasi DI-STUB (pola test-sensor-iot) — yang diuji di sini
 * adalah PENGKABELAN route (pemilihan penerima + sumber + tahan-gagal),
 * bukan layanan push itu sendiri (butuh kunci/layanan nyata).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");
const sha256 = (t) => createHash("sha256").update(t).digest("hex");
const tidur = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

console.log("=== Skema + fixture surat keluar final (PGlite) ===");
const db = new PGlite();
globalThis.__tutDb = db;
globalThis.__tutNotif = [];
globalThis.__tutNotifThrow = false;
globalThis.__tutStub = { identity: null };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__tutDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const notifUrl = moduleUrl(`export async function kirimNotifikasi(x){if(globalThis.__tutNotifThrow)throw Error('PushDown');globalThis.__tutNotif.push(x);return {push:0,inApp:1};}`);
const sessionUrl = moduleUrl(`export function can(identity, permission){return Boolean(identity) && (identity.permissions.includes('*') || identity.permissions.includes(permission));}\nexport async function getIdentityFromBearer(){return globalThis.__tutStub.identity;}\nexport async function requireIdentity(permission){const i=globalThis.__tutStub.identity;if(!i)throw Error('Forbidden');return i;}`);
const nextServerUrl = moduleUrl(`export const NextResponse={json:(body,init)=>({status:(init&&init.status)||200,headers:(init&&init.headers)||{},json:async()=>body})};`);

await db.exec("CREATE ROLE v9_app");
for (const file of ["0001_v9_identity_and_membership.sql", "0008_secretariat_document_register_and_files.sql", "0040_secretariat_document_generator.sql", "0043_shared_cloudinary_file_service.sql", "0045_secretariat_document_endorsements.sql", "0094_secretariat_document_handover_logs.sql"]) {
  await db.exec(read(`../db/migrations/${file}`));
}

const org = (await db.query("SELECT id::text AS id FROM v9.organizations WHERE slug = 'srikandi-buana'")).rows[0].id;
const buatUser = async (email) => (await db.query(
  "WITH p AS (INSERT INTO v9.people(full_name) VALUES($1) RETURNING id) INSERT INTO v9.user_accounts(person_id,email,password_hash) SELECT p.id, $2, '$2b$10$u000000000000000000000uBdV0pM3zQ8pB1cD2eF3gH4jK5lM6nO' FROM p RETURNING id",
  [email.split("@")[0], email],
)).rows[0].id;
const ketua = await buatUser("ketua@example.test");
const sekretaris = await buatUser("sekretaris@example.test");

// ── Fixture surat keluar final yang lolos gerbang route (gate bertingkat).
const fileSha = sha256("isi-file-surat-uji");
const ditandatangani = "2026-11-29T10:00:00.000Z";
const snapshot = {
  number: "042/SB/2026", title: "Surat Uji Serah Terima", document_date: "2026-11-30",
  visibility: "internal", reference_no: "DOC-2026-000042", file_sha256: fileSha,
};
const dok = (await db.query(`
  INSERT INTO v9.secretariat_documents
    (id, organization_id, reference_no, number, title, category, document_date, owner_label, visibility, status, finalized_by, finalized_at)
  VALUES ('20000000-0000-4000-8000-000000000001', $1, 'DOC-2026-000042', '042/SB/2026', 'Surat Uji Serah Terima', 'Surat', '2026-11-30', 'Ketua Unit', 'internal', 'draft', $2, $3)
  RETURNING id
`, [org, ketua, ditandatangani])).rows[0].id;
const genId = (await db.query(`
  INSERT INTO v9.secretariat_document_generations (document_id, revision_no, template_code, content_json, content_sha256, created_by)
  VALUES ($1, 1, 'TPL-KEL', $2::jsonb, $3, $4) RETURNING id
`, [dok, JSON.stringify({ templateCode: "TPL-KEL", groups: [], source: { kind: "letter" } }), sha256("generasi-surat-uji"), sekretaris])).rows[0].id;
for (const [peran, user, waktu, token] of [["secretary", sekretaris, "2026-11-29T09:00:00.000Z", "a".repeat(64)], ["chair", ketua, ditandatangani, "b".repeat(64)]]) {
  await db.query(`
    INSERT INTO v9.secretariat_document_endorsements
      (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token, signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
    VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8, 'routine', $9, $10::jsonb)
  `, [org, dok, genId, sha256("generasi-surat-uji"), token, user, peran === "chair" ? "Ketua Unit" : "Sekretaris Unit", peran, waktu, JSON.stringify(snapshot)]);
}
await db.query(`
  INSERT INTO v9.secretariat_document_files (document_id, revision_no, file_name, mime_type, size_bytes, sha256, file_data, uploaded_by)
  VALUES ($1, 1, 'surat-uji.pdf', 'application/pdf', 16, $2, '\\x74657374', $3)
`, [dok, fileSha, sekretaris]);
await db.query(`UPDATE v9.secretariat_documents SET status = 'final' WHERE id = $1`, [dok]);

// ── Impor route NYATA dengan pengganti modul (pola test-sensor-iot).
const route = await import(moduleUrl(read("../src/app/api/mobile/secretariat/documents/[id]/handover/route.ts")
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/notifikasi"), JSON.stringify(notifUrl))
  .replace(quote("next/server"), JSON.stringify(nextServerUrl))));

globalThis.__tutStub.identity = { userId: sekretaris, organizationId: org, roleKey: "secretary", name: "Sekretaris Unit", permissions: ["secretariat:documents:write"] };
const kirim = async (body, id = dok) => {
  const res = await route.POST(new Request(`http://localhost/api/mobile/secretariat/documents/${id}/handover`, {
    method: "POST",
    headers: { authorization: `Bearer ${"x".repeat(40)}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
  return { status: res.status, body: await res.json() };
};
const jedaNotif = async () => { for (let i = 0; i < 20 && globalThis.__tutNotif.length === globalThis.__tutPanjangAwal; i++) await tidur(50); };
const badan = { action: "planned", recipient: "Kantor Kecamatan", method: "manual", note: "Serah terima surat uji", date: "2026-12-05" };

/* 1. Pencatatan tindak lanjut + audit. */
globalThis.__tutPanjangAwal = globalThis.__tutNotif.length;
const satu = await kirim(badan);
assert.equal(satu.status, 201, `status 201, dapat ${satu.status}: ${JSON.stringify(satu.body)}`);
assert.equal(satu.body.ok, true);
const log = (await db.query(`SELECT action, status, recipient, method FROM v9.secretariat_document_handover_logs WHERE document_id = $1`, [dok])).rows;
assert.equal(log.length, 1, "satu baris log handover tertulis");
assert.deepEqual(log[0], { action: "planned", status: "planned", recipient: "Kantor Kecamatan", method: "manual" });
const audit = (await db.query(`SELECT count(*)::int AS n FROM v9.audit_events WHERE action = 'secretariat_document.handover_follow_up_logged'`)).rows[0];
assert.equal(audit.n, 1, "audit tercatat");
console.log("PASS 1 — tindak lanjut tercatat (log + audit), surat keluar final lolos gerbang");

/* 2. Notifikasi ke finalized_by (ketua), bukan ke pelaku (sekretaris). */
await jedaNotif();
assert.equal(globalThis.__tutNotif.length, 1, "tepat satu notifikasi terkirim");
const n = globalThis.__tutNotif[0];
assert.equal(n.userId, ketua, "ditujukan ke penanggung jawab surat (finalized_by)");
assert.equal(n.kind, "secretariat_document.handover");
assert.equal(n.url, "/app/sekretariat/dokumen");
assert.notEqual(n.userId, sekretaris, "bukan notifikasi untuk pelakunya sendiri");
assert.match(n.isi, /Kantor Kecamatan/, "memuat tujuan serah-terima (sumber kejadian = log handover)");
console.log("PASS 2 — notifikasi serah-terima ke finalized_by, sumber kejadian jelas");

/* 3. Pelaku = penanggung jawab → tidak ada notifikasi diri sendiri. */
globalThis.__tutPanjangAwal = globalThis.__tutNotif.length;
globalThis.__tutStub.identity = { userId: ketua, organizationId: org, roleKey: "chair", name: "Ketua Unit", permissions: ["secretariat:documents:write"] };
const dua = await kirim({ ...badan, action: "follow_up", recipient: "Arsip Internal", note: "Tindak lanjut oleh ketua", date: "2026-12-06" });
assert.equal(dua.status, 201, `follow_up tercatat, dapat ${dua.status}: ${JSON.stringify(dua.body)}`);
await jedaNotif();
assert.equal(globalThis.__tutNotif.length, globalThis.__tutPanjangAwal, "tidak ada notifikasi diri sendiri");
console.log("PASS 3 — pelaku = penanggung jawab: tanpa notifikasi diri sendiri");

/* 4. Push gagal → pencatatan tetap sukses (fire-and-forget). */
globalThis.__tutPanjangAwal = globalThis.__tutNotif.length;
globalThis.__tutStub.identity = { userId: sekretaris, organizationId: org, roleKey: "secretary", name: "Sekretaris Unit", permissions: ["secretariat:documents:write"] };
globalThis.__tutNotifThrow = true;
const tiga = await kirim({ ...badan, action: "follow_up", recipient: "Dinas Pertanian", note: "Push sedang gangguan", date: "2026-12-07" });
await tidur(300);
assert.equal(tiga.status, 201, `pencatatan tetap sukses walau push gagal, dapat ${tiga.status}: ${JSON.stringify(tiga.body)}`);
assert.equal(globalThis.__tutNotif.length, globalThis.__tutPanjangAwal, "push gagal tidak dicatat sebagai terkirim");
const logAkhir = (await db.query(`SELECT count(*)::int AS n FROM v9.secretariat_document_handover_logs WHERE document_id = $1`, [dok])).rows[0];
assert.equal(logAkhir.n, 3, "ketiga catatan tetap tersimpan walau push gagal");
console.log("PASS 4 — fire-and-forget: push gagal tidak menggagalkan pencatatan");

await db.close();
console.log("test-notifikasi-serah-terima: PASS — §6.4-4 serah-terima terkunci lokal (alert: test-sensor-iot)");
