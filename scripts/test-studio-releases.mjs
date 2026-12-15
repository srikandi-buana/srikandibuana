/**
 * test-studio-releases.mjs — Persetujuan & Pengembalian Perubahan (Release
 * Studio, migrasi 0094): register persetujuan rilis nyata (pengajuan + daftar
 * periksa gerbang, keputusan oleh pihak lain selain pengaju, pembatalan oleh
 * pengaju, semuanya diaudit) dan rollback konfigurasi yang benar-benar
 * mengembalikan system_settings / workflow_configurations ke snapshot sebelum
 * perubahan sebagai versi baru — bukan migrasi data.
 *
 * Menjalankan server action NYATA (ajukanPersetujuanRilis,
 * putuskanPersetujuanRilis, batalkanPersetujuanRilis, rollbackKonfigurasiStudio)
 * terhadap PostgreSQL (PGlite) dengan migrasi nyata 0001+0093+0094.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

const db = new PGlite();
globalThis.__wfDb = db;
globalThis.__wfStub = { identity: null, sent: [] };

/* ── rantai pengganti modul untuk aksi nyata ────────────────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__wfDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){ return globalThis.__wfStub.identity; }`);
const controlsUrl = moduleUrl(`export function isStudioAdministrator(role){ return ['super_admin','platform_admin','organization_admin'].includes(role); }`);
const ttlUrl = moduleUrl(`export function clearTtlCache(){}`);
const historySchemaUrl = moduleUrl(read("../src/lib/studio-history-schema.ts"));
const actionsUrl = moduleUrl(read("../src/app/actions/studio-releases.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/studio-controls"), JSON.stringify(controlsUrl))
  .replace(quote("@/lib/ttl-cache"), JSON.stringify(ttlUrl))
  .replace(quote("@/lib/studio-history-schema"), JSON.stringify(historySchemaUrl)));
const {
  ajukanPersetujuanRilis, putuskanPersetujuanRilis, batalkanPersetujuanRilis, rollbackKonfigurasiStudio,
} = await import(actionsUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec("CREATE ROLE v9_app");
await db.exec(read("../db/migrations/0001_v9_identity_and_membership.sql"));
await db.exec(read("../db/migrations/0093_workflow_configurations.sql"));
await db.exec(read("../db/migrations/0094_release_approvals.sql"));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const buatAkun = async (nama, email) => {
  const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ($1) RETURNING id", [nama])).rows[0].id;
  const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,$2,'x') RETURNING id", [orang, email])).rows[0].id;
  await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'organization_admin')", [org, akun]);
  return akun;
};
const akunA = await buatAkun("Pengaju Rilis", "pengaju@contoh.test");
const akunB = await buatAkun("Penyetuju Rilis", "penyetuju@contoh.test");
const identitas = (userId) => ({ userId, organizationId: org, roleKey: "organization_admin", permissions: ["organization:*"] });

const tautForm = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    f.set(k, v);
  }
  return f;
};
const kosong = { ok: false, message: "" };
const gerbang = { gate_kode: "on", gate_pratinjau: "on", gate_fungsional: "on", gate_perangkat: "on", gate_persetujuan: "on" };
const ajukan = (data) => ajukanPersetujuanRilis(kosong, tautForm(data));
const putuskan = (data) => putuskanPersetujuanRilis(kosong, tautForm(data));
const batalkan = (data) => batalkanPersetujuanRilis(kosong, tautForm(data));
const kembalikan = (data) => rollbackKonfigurasiStudio(kosong, tautForm(data));
const hitungAudit = async (action) => (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action=$1", [action])).rows[0].total;

/* ── 1. pengajuan: referensi RILIS-, gerbang wajib, audit ───────────── */
globalThis.__wfStub.identity = identitas(akunA);
let hasil = await ajukan({
  commit_ref: "8f64c3d", notes: "Rilis konfigurasi workflow dan sinkronisasi database Android.",
  ...gerbang,
});
assert.equal(hasil.ok, true, "pengajuan tersimpan: " + hasil.message);
assert.match(hasil.message, /RILIS-\d{4}-\d{6}/, "nomor referensi RILIS-");
const ref1 = hasil.message.match(/RILIS-\d{4}-\d{6}/)[0];
let baris = (await db.query("SELECT * FROM v9.release_approvals WHERE reference_no=$1", [ref1])).rows[0];
assert.equal(baris.status, "menunggu");
assert.equal(baris.requested_by, akunA);
assert.equal(await hitungAudit("release_approval.requested"), 1);
for (const [ket, data] of [
  ["gerbang kurang", { commit_ref: "abc1234", notes: "Catatan rilis yang cukup panjang.", gate_kode: "on" }],
  ["catatan pendek", { commit_ref: "abc1234", notes: "pendek", ...gerbang }],
  ["commit pendek", { commit_ref: "ab", notes: "Catatan rilis yang cukup panjang.", ...gerbang }],
]) {
  hasil = await ajukan(data);
  assert.equal(hasil.ok, false, ket + " ditolak");
}
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.release_approvals")).rows[0].total, 1, "tanpa baris terselubung");
console.log("ok · pengajuan RILIS- + gerbang wajib + audit");

/* ── 2. keputusan: pengaju ≠ penyetuju, sekali putus ────────────────── */
globalThis.__wfStub.identity = identitas(akunA);
hasil = await putuskan({ reference_no: ref1, decision: "disetujui", reason: "Mencoba memutuskan sendiri." });
assert.equal(hasil.ok, false, "pengaju tidak boleh memutuskan pengajuan sendiri");
globalThis.__wfStub.identity = identitas(akunB);
hasil = await putuskan({ reference_no: ref1, decision: "disetujui", reason: "Seluruh gerbang terpenuhi pada pratinjau commit ini." });
assert.equal(hasil.ok, true, "keputusan tersimpan: " + hasil.message);
baris = (await db.query("SELECT * FROM v9.release_approvals WHERE reference_no=$1", [ref1])).rows[0];
assert.equal(baris.status, "disetujui");
assert.equal(baris.decided_by, akunB);
assert.equal(baris.decision_reason, "Seluruh gerbang terpenuhi pada pratinjau commit ini.");
assert.ok(baris.decided_at !== null);
assert.equal(await hitungAudit("release_approval.decided"), 1);
hasil = await putuskan({ reference_no: ref1, decision: "ditolak", reason: "Mengubah keputusan." });
assert.equal(hasil.ok, false, "tidak dapat memutuskan dua kali");
console.log("ok · keputusan dua-orang + sekali putus + audit");

/* ── 3. pembatalan: hanya pengaju saat menunggu ─────────────────────── */
globalThis.__wfStub.identity = identitas(akunA);
hasil = await ajukan({ commit_ref: "9a0b1c2", notes: "Pengajuan kedua untuk uji pembatalan.", ...gerbang });
const ref2 = hasil.message.match(/RILIS-\d{4}-\d{6}/)[0];
globalThis.__wfStub.identity = identitas(akunB);
hasil = await batalkan({ reference_no: ref2, reason: "Bukan pengajuan saya." });
assert.equal(hasil.ok, false, "pihak lain tidak dapat membatalkan");
globalThis.__wfStub.identity = identitas(akunA);
hasil = await batalkan({ reference_no: ref2, reason: "Rilis ditunda ke jendela berikutnya." });
assert.equal(hasil.ok, true, "pembatalan tersimpan: " + hasil.message);
baris = (await db.query("SELECT * FROM v9.release_approvals WHERE reference_no=$1", [ref2])).rows[0];
assert.equal(baris.status, "dibatalkan");
assert.equal(baris.decision_reason, "Rilis ditunda ke jendela berikutnya.");
assert.equal(await hitungAudit("release_approval.cancelled"), 1);
hasil = await batalkan({ reference_no: ref2, reason: "Membatalkan lagi." });
assert.equal(hasil.ok, false, "tidak dapat membatalkan dua kali");
console.log("ok · pembatalan oleh pengaju saja + audit");

/* ── 4. rollback system_settings: pulih + revisi baru + hapus ───────── */
const sebelum = { schemaVersion: 1, revision: 1, columns: 1, order: ["beranda", "tugas"] };
const sesudah = { schemaVersion: 1, revision: 2, columns: 2, order: ["tugas", "beranda"] };
await db.query("INSERT INTO v9.system_settings(organization_id, setting_key, setting_value, visibility, updated_by) VALUES ($1,'launcher_layout',$2::jsonb,'internal',$3)", [org, JSON.stringify(sesudah), akunA]);
const auditLayout = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'launcher_layout.settings.updated','system_setting','launcher_layout',$3::jsonb,$4::jsonb) RETURNING id", [org, akunA, JSON.stringify(sebelum), JSON.stringify(sesudah)])).rows[0];
hasil = await kembalikan({ audit_id: auditLayout.id, reason: "Tema baru menyulitkan; dikembalikan ke layout sebelumnya." });
assert.equal(hasil.ok, true, "rollback settings: " + hasil.message);
let setting = (await db.query("SELECT setting_value FROM v9.system_settings WHERE setting_key='launcher_layout'")).rows[0];
assert.equal(setting.setting_value.order[0], "beranda", "isi sebelum perubahan pulih");
assert.equal(setting.setting_value.columns, 1);
assert.equal(setting.setting_value.revision, 3, "revisi dilampaui agar edit bersamaan tidak bentrok");
assert.equal(await hitungAudit("studio.config.rollback_applied"), 1, "rollback teraudit");
const auditRollback = (await db.query("SELECT before_state, after_state FROM v9.audit_events WHERE action='studio.config.rollback_applied'")).rows[0];
assert.equal(auditRollback.before_state.revision, 2, "keadaan sebelum rollback ikut dicatat");
assert.equal(auditRollback.after_state.restored_from, auditLayout.id, "asal snapshot tercatat");
// perubahan pertama (tanpa keadaan sebelumnya) → rollback menghapus entri
const auditPertama = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'design_theme.settings.updated','system_setting','design_theme',NULL,'{\"revision\":1}'::jsonb) RETURNING id", [org, akunA])).rows[0];
await db.query("INSERT INTO v9.system_settings(organization_id, setting_key, setting_value, visibility, updated_by) VALUES ($1,'design_theme','{\"revision\":1}'::jsonb,'internal',$2)", [org, akunA]);
hasil = await kembalikan({ audit_id: auditPertama.id, reason: "Kembali ke tema bawaan tanpa entri tersimpan." });
assert.equal(hasil.ok, true, "rollback ke keadaan tanpa entri: " + hasil.message);
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.system_settings WHERE setting_key='design_theme'")).rows[0].total, 0, "entri dihapus");
console.log("ok · rollback system_settings: pulih + revisi baru + hapus");

/* ── 5. rollback workflow_configuration: pulih + hapus ──────────────── */
const tahapan = ["draft", "submitted", "approved", "posted", "rejected"];
await db.query("INSERT INTO v9.workflow_configurations(organization_id, workflow_kind, approver_role, stages, sla_hours, value_threshold, notifications_enabled, updated_by) VALUES ($1,'jurnal-keuangan','treasurer',$2::jsonb,24,0,false,$3)", [org, JSON.stringify(tahapan), akunA]);
const snapshot = { workflow_kind: "jurnal-keuangan", approver_role: "organization_admin", delegate_role: null, stages: tahapan, sla_hours: 48, value_threshold: 1500000, notifications_enabled: true };
const auditWorkflow = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'workflow.configuration_saved','workflow_configuration','workflow_configuration',$3::jsonb,NULL) RETURNING id", [org, akunA, JSON.stringify(snapshot)])).rows[0];
hasil = await kembalikan({ audit_id: auditWorkflow.id, reason: "Konfigurasi SLA keliru; dikembalikan ke nilai sebelumnya." });
assert.equal(hasil.ok, true, "rollback workflow: " + hasil.message);
const cfg = (await db.query("SELECT * FROM v9.workflow_configurations WHERE workflow_kind='jurnal-keuangan'")).rows[0];
assert.equal(cfg.approver_role, "organization_admin", "role penyetuju pulih");
assert.equal(Number(cfg.sla_hours), 48);
assert.equal(Number(cfg.value_threshold), 1500000);
assert.equal(cfg.notifications_enabled, true);
const auditWorkflowBaru = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'workflow.configuration_saved','workflow_configuration','workflow_configuration',NULL,'{\"workflow_kind\":\"jurnal-keuangan\"}'::jsonb) RETURNING id", [org, akunA])).rows[0];
hasil = await kembalikan({ audit_id: auditWorkflowBaru.id, reason: "Konfigurasi pertama keliru; dikembalikan ke kebijakan bawaan." });
assert.equal(hasil.ok, true, "rollback ke tanpa konfigurasi: " + hasil.message);
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.workflow_configurations")).rows[0].total, 0, "konfigurasi dihapus");
console.log("ok · rollback workflow_configuration: pulih + hapus");

/* ── 6. penjaga: referensi asing / alasan / aksi di luar daftar ─────── */
hasil = await kembalikan({ audit_id: "11111111-1111-4111-8111-111111111111", reason: "Referensi audit yang tidak ada." });
assert.equal(hasil.ok, false, "audit tidak ada ditolak");
hasil = await kembalikan({ audit_id: auditLayout.id, reason: "pendek" });
assert.equal(hasil.ok, false, "alasan pendek ditolak");
const auditAsing = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, after_state) VALUES ($1,$2,'partnership_inquiry.submitted','partnership_inquiry','x','{}'::jsonb) RETURNING id", [org, akunA])).rows[0];
hasil = await kembalikan({ audit_id: auditAsing.id, reason: "Mencoba mengembalikan aksi di luar daftar." });
assert.equal(hasil.ok, false, "aksi di luar daftar riwayat konfigurasi ditolak");
console.log("ok · penjaga rollback (asing, alasan, daftar aksi)");

console.log("PASS · test-studio-releases — 6 blok");
