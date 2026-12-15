/**
 * test-workflow-configurations.mjs — Pembuat Alur Kerja (Workflow Studio,
 * migrasi 0093): konfigurasi workflow generik tersimpan, tervalidasi, diaudit,
 * dan benar-benar dipakai — urutan tahapan mengikuti konfigurasi, hitungan
 * lewat SLA & di atas ambang dihitung dari data domain nyata, dan pengingat SLA
 * hanya terkirim bila sakelar notifikasi aktif, ke pemegang role penyetuju,
 * dengan audit penuh.
 *
 * Menjalankan server action NYATA (saveWorkflowConfiguration,
 * resetWorkflowConfiguration, kirimPengingatWorkflow) terhadap PostgreSQL
 * (PGlite) dengan migrasi nyata 0001+0009+0015+0016+0017+0093.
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
globalThis.__wfStub = {
  identity: null,
  sent: [],
};

/* ── rantai pengganti modul untuk aksi nyata ────────────────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{return (await globalThis.__wfDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){ return globalThis.__wfStub.identity; }`);
const controlsUrl = moduleUrl(`export function isStudioAdministrator(role){ return ['super_admin','platform_admin','organization_admin'].includes(role); }`);
const mailUrl = moduleUrl(`export async function sendWorkflowSlaReminderEmail(to, payload){ globalThis.__wfStub.sent.push({ to, payload }); return true; }`);
const configLibUrl = moduleUrl(read("../src/lib/workflow-config.ts"));
const actionsUrl = moduleUrl(read("../src/app/actions/studio-workflows.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/studio-controls"), JSON.stringify(controlsUrl))
  .replace(quote("@/lib/workflow-email"), JSON.stringify(mailUrl))
  .replace(quote("@/lib/workflow-config"), JSON.stringify(configLibUrl)));
const { saveWorkflowConfiguration, resetWorkflowConfiguration, kirimPengingatWorkflow } = await import(actionsUrl);
const { orderedStages, stagesSah, parseWorkflowConfig, workflowMeta } = await import(configLibUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec("CREATE ROLE v9_app");
await db.exec(read("../db/migrations/0001_v9_identity_and_membership.sql"));
await db.exec(read("../db/migrations/0009_field_applications_operational_core.sql"));
await db.exec(read("../db/migrations/0015_business_catalog_inventory.sql"));
await db.exec(read("../db/migrations/0016_business_sales_orders.sql"));
await db.exec(read("../db/migrations/0017_native_finance_journal_core.sql"));
await db.exec(read("../db/migrations/0093_workflow_configurations.sql"));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ('Admin Studio Uji') RETURNING id")).rows[0].id;
const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,'admin.uji@contoh.test','x') RETURNING id", [orang])).rows[0].id;
await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'organization_admin')", [org, akun]);
globalThis.__wfStub.identity = {
  userId: akun,
  organizationId: org,
  roleKey: "organization_admin",
  permissions: ["organization:*"],
};

const tautForm = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) { for (const item of v) f.append(k, item); } else f.set(k, v);
  }
  return f;
};
const kosong = { ok: false, message: "" };
const simpan = (data) => saveWorkflowConfiguration(kosong, tautForm(data));
const reset = (data) => resetWorkflowConfiguration(kosong, tautForm(data));
const ingatkan = (data) => kirimPengingatWorkflow(kosong, tautForm(data));
const hitungKonfigurasi = async () => (await db.query("SELECT count(*)::int AS total FROM v9.workflow_configurations")).rows[0].total;
const hitungAudit = async (action) => (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action=$1", [action])).rows[0].total;

/* ── 1. konfigurasi tersimpan, tervalidasi, idempoten, diaudit ──────── */
let hasil = await simpan({
  workflow_kind: "jurnal-keuangan",
  approver_role: "organization_admin",
  delegate_role: "treasurer",
  stage: ["draft", "submitted", "approved", "posted", "rejected"],
  sla_hours: "36",
  value_threshold: "1500000",
  notifications_enabled: "on",
  reason: "Menyesuaikan SLA jurnal dengan kalender rapat pengurus.",
});
assert.equal(hasil.ok, true, "konfigurasi tersimpan: " + hasil.message);
assert.equal(await hitungKonfigurasi(), 1);
assert.equal(await hitungAudit("workflow.configuration_saved"), 1);
let baris = (await db.query("SELECT * FROM v9.workflow_configurations WHERE workflow_kind='jurnal-keuangan'")).rows[0];
assert.equal(baris.approver_role, "organization_admin");
assert.equal(baris.delegate_role, "treasurer");
assert.equal(Number(baris.sla_hours), 36);
assert.equal(Number(baris.value_threshold), 1500000);
assert.equal(baris.notifications_enabled, true);
hasil = await simpan({
  workflow_kind: "jurnal-keuangan",
  approver_role: "treasurer",
  delegate_role: "",
  stage: ["rejected", "posted", "approved", "submitted", "draft"],
  sla_hours: "24",
  value_threshold: "0",
  reason: "Mempercepat tinjauan jurnal pada periode tutup buku.",
});
assert.equal(hasil.ok, true, "konfigurasi diperbarui: " + hasil.message);
assert.equal(await hitungKonfigurasi(), 1, "upsert — tetap satu baris");
assert.equal(await hitungAudit("workflow.configuration_saved"), 2, "perubahan kedua diaudit");
const auditSimpan = (await db.query("SELECT before_state, after_state FROM v9.audit_events WHERE action='workflow.configuration_saved' ORDER BY occurred_at, id")).rows;
assert.equal(auditSimpan[0].before_state, null, "simpan pertama tanpa keadaan sebelumnya");
assert.equal(auditSimpan[1].before_state.approver_role, "organization_admin", "keadaan sebelum perubahan ikut tersimpan untuk rollback");
baris = (await db.query("SELECT * FROM v9.workflow_configurations WHERE workflow_kind='jurnal-keuangan'")).rows[0];
assert.equal(baris.approver_role, "treasurer");
assert.equal(baris.delegate_role, null);
assert.equal(Number(baris.sla_hours), 24);
const urutanTersimpan = typeof baris.stages === "string" ? JSON.parse(baris.stages) : baris.stages;
assert.deepEqual(urutanTersimpan, ["rejected", "posted", "approved", "submitted", "draft"], "urutan tahapan tersimpan apa adanya");
console.log("ok · konfigurasi tersimpan + upsert + audit");

/* ── 2. validasi menolak tanpa mengubah baris ───────────────────────── */
for (const [ket, data] of [
  ["alur tak dikenal", { workflow_kind: "alur-asing", approver_role: "organization_admin", stage: ["a"], sla_hours: "24", value_threshold: "0", reason: "Alasan uji yang cukup panjang." }],
  ["role tak dikenal", { workflow_kind: "pesanan-usaha", approver_role: "perampok", stage: ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"], sla_hours: "24", value_threshold: "0", reason: "Alasan uji yang cukup panjang." }],
  ["cadangan sama penyetuju", { workflow_kind: "pesanan-usaha", approver_role: "treasurer", delegate_role: "treasurer", stage: ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"], sla_hours: "24", value_threshold: "0", reason: "Alasan uji yang cukup panjang." }],
  ["tahapan kurang", { workflow_kind: "pesanan-usaha", approver_role: "treasurer", stage: ["draft", "confirmed"], sla_hours: "24", value_threshold: "0", reason: "Alasan uji yang cukup panjang." }],
  ["SLA di luar jangkauan", { workflow_kind: "pesanan-usaha", approver_role: "treasurer", stage: ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"], sla_hours: "0", value_threshold: "0", reason: "Alasan uji yang cukup panjang." }],
  ["ambang negatif", { workflow_kind: "pesanan-usaha", approver_role: "treasurer", stage: ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"], sla_hours: "24", value_threshold: "-5", reason: "Alasan uji yang cukup panjang." }],
  ["alasan pendek", { workflow_kind: "pesanan-usaha", approver_role: "treasurer", stage: ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"], sla_hours: "24", value_threshold: "0", reason: "pendek" }],
]) {
  hasil = await simpan(data);
  assert.equal(hasil.ok, false, ket + " ditolak");
}
assert.equal(await hitungKonfigurasi(), 1, "tidak ada baris terselubung");
console.log("ok · validasi menolak (7 kasus)");

/* ── 3. reset teraudit + reset ulang ditolak ────────────────────────── */
hasil = await reset({ workflow_kind: "jurnal-keuangan", reason: "Kembali ke kebijakan bawaan setelah uji." });
assert.equal(hasil.ok, true, "konfigurasi dihapus: " + hasil.message);
assert.equal(await hitungKonfigurasi(), 0);
assert.equal(await hitungAudit("workflow.configuration_reset"), 1);
const auditReset = (await db.query("SELECT before_state, after_state FROM v9.audit_events WHERE action='workflow.configuration_reset'")).rows[0];
assert.ok(auditReset.after_state.reason.includes("Kembali ke kebijakan bawaan"), "alasan tercatat pada audit");
assert.equal(auditReset.before_state.approver_role, "treasurer", "isi sebelum penghapusan tersimpan untuk rollback");
assert.equal(auditReset.before_state.workflow_kind, "jurnal-keuangan", "jenis alur terbawa pada snapshot");
hasil = await reset({ workflow_kind: "jurnal-keuangan", reason: "Menghapus lagi untuk pengujian." });
assert.equal(hasil.ok, false, "reset tanpa konfigurasi ditolak");
console.log("ok · reset teraudit + sebelumnya tercatat");

/* ── 4. urutan tahapan & validasi tahap (murni) ─────────────────────── */
const metaJurnal = workflowMeta("jurnal-keuangan");
assert.ok(metaJurnal, "meta jurnal ada");
assert.equal(stagesSah(metaJurnal, ["rejected", "posted", "approved", "submitted", "draft"]), true, "himpunan tepat sah walau urutan beda");
assert.equal(stagesSah(metaJurnal, ["draft", "submitted"]), false, "himpunan kurang tidak sah");
assert.equal(stagesSah(metaJurnal, ["draft", "draft", "approved", "posted", "rejected"]), false, "duplikat tidak sah");
const dibalik = parseWorkflowConfig({
  workflow_kind: "jurnal-keuangan", approver_role: "treasurer", delegate_role: null,
  stages: ["rejected", "posted", "approved", "submitted", "draft"], sla_hours: 24,
  value_threshold: 0, notifications_enabled: false,
});
assert.ok(dibalik, "konfigurasi terurai");
assert.deepEqual(orderedStages(metaJurnal, dibalik).map((s) => s.key), ["rejected", "posted", "approved", "submitted", "draft"], "chip mengikuti urutan konfigurasi");
assert.deepEqual(orderedStages(metaJurnal, null).map((s) => s.key), ["draft", "submitted", "approved", "posted", "rejected"], "tanpa konfigurasi kembali ke urutan bawaan");
const rusak = parseWorkflowConfig({
  workflow_kind: "jurnal-keuangan", approver_role: "treasurer", delegate_role: null,
  stages: ["draft"], sla_hours: 24, value_threshold: 0, notifications_enabled: false,
});
assert.equal(rusak, null, "konfigurasi dengan tahapan rusak diabaikan (gagal-balik aman)");
console.log("ok · urutan tahapan + validasi tahap");

/* ── 5. metrik SLA & ambang dihitung dari data domain nyata ─────────── */
const pelanggan = (await db.query("INSERT INTO v9.business_customers(organization_id, customer_name, created_by) VALUES ($1,'Pelanggan Uji',$2) RETURNING id", [org, akun])).rows[0].id;
await db.query("INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, submitted_by, submitted_at, total_debit, total_credit, created_by) VALUES ($1,current_date,'Beban operasional','uji-sla-1','submitted',$2,now()-interval '100 hours',2500000,2500000,$2)", [org, akun]);
await db.query("INSERT INTO v9.finance_journals(organization_id, journal_date, description, idempotency_key, status, submitted_by, submitted_at, total_debit, total_credit, created_by) VALUES ($1,current_date,'Pemasukan donasi','uji-sla-2','submitted',$2,now()-interval '1 hour',300000,300000,$2)", [org, akun]);
await db.query("INSERT INTO v9.business_orders(organization_id, customer_id, customer_name_snapshot, status, confirmed_at, confirmed_by, subtotal, total_amount, created_by) VALUES ($1,$2,'Pelanggan Uji','confirmed',now()-interval '30 hours',$3,5000000,5000000,$3)", [org, pelanggan, akun]);
const metrik = async (slaJam, ambang) => (await db.query(`
  SELECT
    (SELECT count(*) FILTER (WHERE status = 'submitted' AND submitted_at < now() - make_interval(hours => $2))::int FROM v9.finance_journals WHERE organization_id = $1) AS lewat_sla,
    (SELECT count(*) FILTER (WHERE status NOT IN ('posted','rejected') AND total_debit > $3)::int FROM v9.finance_journals WHERE organization_id = $1) AS atas_ambang,
    (SELECT count(*) FILTER (WHERE status NOT IN ('fulfilled','cancelled') AND total_amount > $3)::int FROM v9.business_orders WHERE organization_id = $1 AND field_key = 'usaha') AS pesanan_atas_ambang
`, [org, slaJam, ambang])).rows[0];
let m = await metrik(24, 1000000);
assert.equal(m.lewat_sla, 1, "satu jurnal melewati SLA 24 jam");
assert.equal(m.atas_ambang, 1, "satu jurnal di atas ambang 1 juta");
assert.equal(m.pesanan_atas_ambang, 1, "satu pesanan di atas ambang 1 juta");
m = await metrik(24, 10000000);
assert.equal(m.lewat_sla, 1, "SLA tidak bergantung ambang");
assert.equal(m.atas_ambang, 0, "ambang 10 juta meniadakan hitungan");
console.log("ok · metrik SLA & ambang dari data domain nyata");

/* ── 6. pengingat SLA: sakelar notifikasi, penerima role, audit ─────── */
hasil = await ingatkan({ workflow_kind: "jurnal-keuangan", reason: "Bulan tutup buku — ingatkan antrean." });
assert.equal(hasil.ok, false, "tanpa konfigurasi tersimpan pengingat ditolak");
await simpan({
  workflow_kind: "jurnal-keuangan",
  approver_role: "organization_admin",
  delegate_role: "treasurer",
  stage: ["draft", "submitted", "approved", "posted", "rejected"],
  sla_hours: "24",
  value_threshold: "1000000",
  reason: "Menyiapkan pengingat tutup buku.",
});
hasil = await ingatkan({ workflow_kind: "jurnal-keuangan", reason: "Bulan tutup buku — ingatkan antrean." });
assert.equal(hasil.ok, false, "sakelar notifikasi nonaktif menahan pengingat");
assert.equal(globalThis.__wfStub.sent.length, 0, "tanpa email terkirim");
hasil = await simpan({
  workflow_kind: "jurnal-keuangan",
  approver_role: "organization_admin",
  delegate_role: "treasurer",
  stage: ["draft", "submitted", "approved", "posted", "rejected"],
  sla_hours: "24",
  value_threshold: "1000000",
  notifications_enabled: "on",
  reason: "Mengaktifkan pengingat tutup buku.",
});
assert.equal(hasil.ok, true);
hasil = await ingatkan({ workflow_kind: "jurnal-keuangan", reason: "Bulan tutup buku — ingatkan antrean." });
assert.equal(hasil.ok, true, "pengingat terkirim: " + hasil.message);
assert.equal(globalThis.__wfStub.sent.length, 1, "satu email ke pemegang role penyetuju");
assert.equal(globalThis.__wfStub.sent[0].to, "admin.uji@contoh.test");
assert.equal(globalThis.__wfStub.sent[0].payload.overdueCount, 1);
assert.equal(globalThis.__wfStub.sent[0].payload.workflowLabel, "Jurnal keuangan");
assert.ok(globalThis.__wfStub.sent[0].payload.referenceNos.length === 1, "nomor referensi lewat SLA disertakan");
assert.equal(await hitungAudit("workflow.sla_reminder_sent"), 1, "pengingat teraudit");
console.log("ok · pengingat SLA: sakelar + penerima role + audit");

console.log("PASS · test-workflow-configurations — 6 blok");
