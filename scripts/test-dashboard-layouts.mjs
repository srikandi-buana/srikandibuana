/**
 * test-dashboard-layouts.mjs — Tata Letak Beranda & Dashboard Builder
 * (migrasi 0095): tata letak kanvas widget Beranda per dashboard domain
 * (audience) dan per peran, plus widget bebas (kartu tautan kustom). Menjalankan
 * server action NYATA (saveDashboardLayout, hapusLayoutDashboard) dan rollback
 * konfigurasi NYATA (rollbackKonfigurasiStudio) terhadap PostgreSQL (PGlite)
 * dengan migrasi nyata 0001+0095. Layout hanya mengatur tampilan — kueri data
 * tetap diperiksa server per widget.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\"");

/* ── 1. Skema murni: katalog, validasi widget bebas, normalisasi, penyelesaian ── */
const specUrl = moduleUrl(read("../src/lib/dashboard-spec.ts"));
const launcherSchemaUrl = moduleUrl(read("../src/lib/launcher-layout-schema.ts"));
const historySchemaUrl = moduleUrl(read("../src/lib/studio-history-schema.ts"));
const schemaUrl = moduleUrl(read("../src/lib/dashboard-layout-schema.ts")
  .replace(quote("@/lib/dashboard-spec"), JSON.stringify(specUrl))
  .replace(quote("@/lib/launcher-layout-schema"), JSON.stringify(launcherSchemaUrl)));
const schema = await import(schemaUrl);
const {
  DASHBOARD_LAYOUT_DOMAIN_KEYS, DASHBOARD_ROLE_KEYS, LAUNCHER_WIDGET_IDS, MAX_CUSTOM_WIDGETS,
  audienceWidgetIds, dashboardLayoutDomains, customWidgetSah, tautanSah,
  normalizeDashboardLayout, resolveDashboardLayout,
} = schema;

assert.equal(DASHBOARD_LAYOUT_DOMAIN_KEYS.length, 11);
assert.ok(DASHBOARD_LAYOUT_DOMAIN_KEYS.includes("pengelola-sistem") && DASHBOARD_LAYOUT_DOMAIN_KEYS.includes("anggota-tim"));
assert.equal(dashboardLayoutDomains().length, 11);
assert.ok(audienceWidgetIds("pengurus").includes("pengajuan-menunggu"));
assert.ok(DASHBOARD_ROLE_KEYS.includes("chair") && DASHBOARD_ROLE_KEYS.includes("super_admin") && DASHBOARD_ROLE_KEYS.includes("cashier"));
assert.ok(tautanSah("/app/berkas") && tautanSah("/app") && tautanSah("https://contoh.test/panduan"));
assert.ok(!tautanSah("javascript:alert(1)") && !tautanSah("/studio") && !tautanSah("http://contoh.test") && !tautanSah("https://" + "x".repeat(300)));

const custom = { id: "kustom-abc", label: "Buku Panduan", description: "Panduan operasional", href: "/app/berkas" };
assert.equal(customWidgetSah(custom), true);
assert.equal(customWidgetSah({ ...custom, href: "javascript:alert(1)" }), false);
assert.equal(customWidgetSah({ ...custom, label: "  " }), false);
assert.equal(customWidgetSah({ ...custom, id: "KUSTOM" }), false);

const allPengurus = [...LAUNCHER_WIDGET_IDS, ...audienceWidgetIds("pengurus")];
const normalized = normalizeDashboardLayout({ columns: 1, order: ["tasks", "tasks", "unknown", "pengajuan-menunggu"], customWidgets: [custom, { ...custom, id: "tasks" }, { bad: true }], revision: -3 }, "pengurus");
assert.deepEqual(normalized.order, ["tasks", "pengajuan-menunggu"]);
assert.equal(normalized.columns, 1);
assert.equal(normalized.revision, 0);
assert.equal(normalized.customWidgets.length, 1, "widget bebas duplikat/tidak sah dibuang");
assert.deepEqual(normalizeDashboardLayout(null, "pengurus").order, allPengurus);
assert.deepEqual(normalizeDashboardLayout({ order: [], customWidgets: [custom] }, "pengurus").order, [...allPengurus, "kustom-abc"]);
const many = Array.from({ length: MAX_CUSTOM_WIDGETS + 5 }, (_, i) => ({ ...custom, id: "kustom-" + i }));
assert.equal(normalizeDashboardLayout({ order: ["kustom-0"], customWidgets: many }, "pengurus").customWidgets.length, MAX_CUSTOM_WIDGETS);

const rows = new Map();
const legacy = { columns: 1, order: ["tasks", "approvals"] };
assert.equal(resolveDashboardLayout(rows, "pengurus", "chair", legacy).source, "dasar-organisasi");
assert.deepEqual(resolveDashboardLayout(rows, "pengurus", "chair", legacy).settings.order.slice(0, 2), ["tasks", "approvals"]);
assert.equal(resolveDashboardLayout(rows, "pengurus", "chair", null).source, "bawaan-sistem");
rows.set("pengurus|", normalizeDashboardLayout({ columns: 2, order: ["agenda", "tasks"], revision: 1 }, "pengurus"));
assert.equal(resolveDashboardLayout(rows, "pengurus", "chair", legacy).source, "tersimpan");
assert.deepEqual(resolveDashboardLayout(rows, "pengurus", "chair", legacy).settings.order, ["agenda", "tasks"]);
rows.set("pengurus|chair", normalizeDashboardLayout({ columns: 1, order: ["tasks"], revision: 2 }, "pengurus"));
assert.deepEqual(resolveDashboardLayout(rows, "pengurus", "chair", legacy).settings.order, ["tasks"]);
assert.deepEqual(resolveDashboardLayout(rows, "pengurus", "treasurer", legacy).settings.order, ["agenda", "tasks"], "peran lain tetap memakai bawaan domain");
console.log("PASS 1/5 skema: katalog 11 domain, widget bebas tervalidasi, normalisasi & penyelesaian (per peran → domain → dasar → bawaan)");

/* ── Rantai pengganti modul untuk aksi nyata ── */
const db = new PGlite();
globalThis.__dashDb = db;
globalThis.__dashStub = { identity: null, fail: false };
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const f=globalThis.__dashStub;if(f.fail)throw Error('Fixture unavailable');return (await globalThis.__dashDb.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const cacheUrl = moduleUrl(`export function revalidatePath(){}`);
const sessionUrl = moduleUrl(`export async function requireRoles(roles){const f=globalThis.__dashStub;if(!roles.includes(f.identity.roleKey))throw Error('Forbidden');return f.identity;}
export async function requireIdentity(){return globalThis.__dashStub.identity;}`);
const controlsUrl = moduleUrl(`export function isStudioAdministrator(role){return ['super_admin','platform_admin','organization_admin'].includes(role);}`);
const reactUrl = moduleUrl(`export function cache(fn){return fn;}`);
const ttlUrl = moduleUrl(read("../src/lib/ttl-cache.ts"));

const actionsUrl = moduleUrl(read("../src/app/actions/dashboard-layouts.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/ttl-cache"), JSON.stringify(ttlUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/dashboard-layout-schema"), JSON.stringify(schemaUrl)));
const { saveDashboardLayout, hapusLayoutDashboard } = await import(actionsUrl);

const releasesUrl = moduleUrl(read("../src/app/actions/studio-releases.ts")
  .replace(quote("next/cache"), JSON.stringify(cacheUrl))
  .replace(quote("@/lib/session"), JSON.stringify(sessionUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/studio-controls"), JSON.stringify(controlsUrl))
  .replace(quote("@/lib/ttl-cache"), JSON.stringify(ttlUrl))
  .replace(quote("@/lib/studio-history-schema"), JSON.stringify(historySchemaUrl)));
const { rollbackKonfigurasiStudio } = await import(releasesUrl);

const loaderUrl = moduleUrl(read("../src/lib/dashboard-layouts.ts")
  .replace("import 'server-only';", "")
  .replace(quote("react"), JSON.stringify(reactUrl))
  .replace(quote("@/lib/db"), JSON.stringify(dbUrl))
  .replace(quote("@/lib/ttl-cache"), JSON.stringify(ttlUrl))
  .replace(quote("@/lib/dashboard-layout-schema"), JSON.stringify(schemaUrl)));
const { getDashboardLayouts } = await import(loaderUrl);

/* ── Skema nyata ── */
await db.exec("CREATE ROLE v9_app");
await db.exec(read("../db/migrations/0001_v9_identity_and_membership.sql"));
await db.exec(read("../db/migrations/0095_dashboard_layouts.sql"));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orgLain = (await db.query("INSERT INTO v9.organizations(slug, legal_name, short_name) VALUES ('org-lain','Organisasi Lain','Lain') RETURNING id")).rows[0].id;
const buatAkun = async (nama, email) => {
  const orang = (await db.query("INSERT INTO v9.people(full_name) VALUES ($1) RETURNING id", [nama])).rows[0].id;
  const akun = (await db.query("INSERT INTO v9.user_accounts(person_id, email, password_hash) VALUES ($1,$2,'x') RETURNING id", [orang, email])).rows[0].id;
  await db.query("INSERT INTO v9.role_assignments(organization_id, user_id, role_key) VALUES ($1,$2,'organization_admin')", [org, akun]);
  return akun;
};
const admin = await buatAkun("Admin Tata Letak", "admin-tata-letak@contoh.test");
const identitas = { userId: admin, organizationId: org, roleKey: "organization_admin", permissions: ["organization:*"] };
globalThis.__dashStub.identity = identitas;

const saveForm = (domain, role, revision, layout) => {
  const form = new FormData();
  form.set("domain", domain);
  form.set("role", role);
  form.set("revision", String(revision));
  form.set("layout_json", JSON.stringify(layout));
  return form;
};
const hapusForm = (domain, role, reason) => {
  const form = new FormData();
  form.set("domain", domain);
  form.set("role", role);
  form.set("reason", reason);
  return form;
};
const simpan = (form) => saveDashboardLayout({ ok: false, message: "" }, form);
const hapus = (form) => hapusLayoutDashboard({ ok: false, message: "" }, form);
const baris = (targetOrg, domain, role) => db.query("SELECT * FROM v9.dashboard_layouts WHERE organization_id=$1 AND dashboard_key=$2 AND role_key=$3", [targetOrg, domain, role]).then((r) => r.rows[0]);
const auditDari = (action) => db.query("SELECT * FROM v9.audit_events WHERE action=$1 ORDER BY id", [action]).then((r) => r.rows);

/* ── 2. Aksi simpan: gerbang peran, validasi, CAS revisi, audit, isolasi tenant ── */
const L1 = { columns: 2, order: ["tasks", "pengajuan-menunggu", "kustom-abc"], customWidgets: [custom] };
globalThis.__dashStub.identity = { ...identitas, roleKey: "member" };
await assert.rejects(simpan(saveForm("pengurus", "", 0, L1)), /Forbidden/);
globalThis.__dashStub.identity = identitas;
assert.equal((await simpan(saveForm("tidak-ada", "", 0, L1))).ok, false, "domain tak dikenal ditolak");
assert.equal((await simpan(saveForm("pengurus", "penguasa", 0, L1))).ok, false, "peran tak dikenal ditolak");
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 3, order: ["tasks"], customWidgets: [] }))).ok, false);
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["tasks", "tasks"], customWidgets: [] }))).ok, false);
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: [], customWidgets: [] }))).ok, false, "tanpa widget tampil ditolak");
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["unknown"], customWidgets: [] }))).ok, false);
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["tasks", "kustom-x"], customWidgets: [{ id: "kustom-x", label: "X", description: "", href: "javascript:x" }] }))).ok, false, "tautan berbahaya ditolak");
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["tasks", "tasks-x"], customWidgets: [{ ...custom, id: "tasks-x" }, { ...custom, id: "tasks-x" }] }))).ok, false, "kunci ganda ditolak");
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["tasks", "tasks"], customWidgets: [] }))).ok, false);

const pertama = await simpan(saveForm("pengurus", "", 0, L1));
assert.equal(pertama.ok, true);
assert.equal(pertama.revision, 1);
const tersimpan = await baris(org, "pengurus", "");
assert.deepEqual(tersimpan.widget_order, L1.order);
assert.equal(tersimpan.revision, 1);
assert.deepEqual(tersimpan.custom_widgets, [custom]);
let auditUpsert = await auditDari("dashboard_layout.settings.updated");
assert.equal(auditUpsert.length, 1);
assert.equal(auditUpsert[0].before_state, null, "baru = before_state null");
assert.equal(auditUpsert[0].entity_type, "system_setting");
assert.equal(auditUpsert[0].entity_id, "dashboard_layout");
assert.equal(auditUpsert[0].after_state.revision, 1);
assert.equal(auditUpsert[0].after_state.role_key, "");

assert.equal((await simpan(saveForm("pengurus", "", 0, L1))).ok, false, "pembuat kedua dengan revisi 0 ditolak (CAS)");
assert.equal((await simpan(saveForm("pengurus", "", 7, { columns: 1, order: ["tasks"], customWidgets: [] }))).ok, false, "revisi basi ditolak (CAS)");

const kedua = await simpan(saveForm("pengurus", "", 1, { columns: 1, order: ["agenda", "tasks"], customWidgets: [] }));
assert.equal(kedua.ok, true);
assert.equal(kedua.revision, 2);
auditUpsert = await auditDari("dashboard_layout.settings.updated");
assert.equal(auditUpsert.length, 2);
const auditBuat = auditUpsert.find((row) => row.before_state === null);
const auditUbah = auditUpsert.find((row) => row.before_state !== null);
assert.deepEqual(auditUbah.before_state.widget_order, L1.order, "before_state = snapshot baris lama");
assert.equal(auditUbah.before_state.revision, 1);

const perPeran = await simpan(saveForm("pengurus", "chair", 0, { columns: 1, order: ["approvals"], customWidgets: [] }));
assert.equal(perPeran.ok, true, "penimpaan per peran tersimpan terpisah");
assert.equal((await baris(org, "pengurus", "")).revision, 2, "bawaan domain tidak tersentuh");

globalThis.__dashStub.identity = { ...identitas, organizationId: orgLain };
assert.equal((await simpan(saveForm("pengurus", "", 0, { columns: 1, order: ["fields"], customWidgets: [] }))).ok, true);
globalThis.__dashStub.identity = identitas;
assert.deepEqual((await baris(org, "pengurus", "")).widget_order, ["agenda", "tasks"], "tenant lain tidak mengubah baris organisasi ini");

await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_layout CHECK(action<>'dashboard_layout.settings.updated') NOT VALID");
assert.equal((await simpan(saveForm("pengurus", "", 2, { columns: 2, order: ["tasks"], customWidgets: [] }))).ok, false, "audit gagal = simpan gagal");
assert.equal((await baris(org, "pengurus", "")).revision, 2, "audit gagal membatalkan seluruh perubahan");
await db.exec("ALTER TABLE v9.audit_events DROP CONSTRAINT reject_layout");
console.log("PASS 2/5 aksi simpan: gerbang peran, validasi widget bebas, CAS revisi, audit before/after, isolasi tenant, rollback saat audit gagal");

/* ── 3. Penghapusan tata letak + audit ── */
assert.equal((await hapus(hapusForm("pengurus", "chair", "pendek"))).ok, false, "alasan pendek ditolak");
const dihapus = await hapus(hapusForm("pengurus", "chair", "Tata letak percobaan untuk Ketua sudah tidak dipakai."));
assert.equal(dihapus.ok, true);
assert.equal(await baris(org, "pengurus", "chair"), undefined);
const auditHapus = await auditDari("dashboard_layout.settings.removed");
assert.equal(auditHapus.length, 1);
assert.equal(auditHapus[0].before_state.widget_order[0], "approvals", "before_state = snapshot baris terhapus");
assert.equal(auditHapus[0].after_state.removed, true);
assert.equal((await hapus(hapusForm("pengurus", "chair", "Tata letak percobaan untuk Ketua sudah tidak dipakai."))).ok, false, "baris hilang = tidak ada yang dihapus");
console.log("PASS 3/5 penghapusan: baris terhapus, audit before/after, alasan wajib, penghapusan ulang ditolak");

/* ── 4. Rollback konfigurasi untuk tata letak ── */
const rollback = (auditId, reason) => {
  const form = new FormData();
  form.set("audit_id", String(auditId));
  form.set("reason", reason);
  return rollbackKonfigurasiStudio({ ok: false, message: "" }, form);
};
const hasilA = await rollback(auditUbah.id, "Kembalikan susunan sebelum revisi kedua tata letak.");
assert.equal(hasilA.ok, true, "rollback perubahan mengembalikan snapshot lama — " + hasilA.message);
const setelahA = await baris(org, "pengurus", "");
assert.deepEqual(setelahA.widget_order, L1.order);
assert.equal(setelahA.revision, 3, "hasil rollback = versi baru (revisi dilampaui)");
assert.deepEqual(setelahA.custom_widgets, [custom]);

const hasilB = await rollback(auditBuat.id, "Batalkan pembuatan tata letak yang keliru sejak awal.");
assert.equal(hasilB.ok, true, "rollback pembuatan menghapus baris");
assert.equal(await baris(org, "pengurus", ""), undefined);

const hasilC = await rollback(auditHapus[0].id, "Kembalikan tata letak per peran yang terhapus keliru.");
assert.equal(hasilC.ok, true, "rollback penghapusan mengembalikan baris");
const setelahC = await baris(org, "pengurus", "chair");
assert.deepEqual(setelahC.widget_order, ["approvals"]);

const auditRusak = (await db.query("INSERT INTO v9.audit_events(organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state) VALUES ($1,$2,'dashboard_layout.settings.updated','system_setting','dashboard_layout','{\"rusak\":true}'::jsonb,'{}'::jsonb) RETURNING id", [org, admin])).rows[0];
const hasilD = await rollback(auditRusak.id, "Uji snapshot rusak harus ditolak oleh gerbang.");
assert.equal(hasilD.ok, false, "snapshot tidak lengkap ditolak");
const auditRollback = await auditDari("studio.config.rollback_applied");
assert.ok(auditRollback.length >= 3, "setiap rollback menulis audit tersendiri");
assert.ok(auditRollback.some((row) => row.entity_id === "dashboard_layout"), "audit rollback menandai entitas tata letak");
console.log("PASS 4/5 rollback konfigurasi: snapshot lama pulih (revisi dilampaui), pembuatan dibatalkan, penghapusan dikembalikan, snapshot rusak ditolak");

/* ── 5. Pemuat & kabelan Beranda/Studio ── */
const akhir = await simpan(saveForm("sekretariat", "", 0, { columns: 2, order: ["notulen-tertunda", "notifications"], customWidgets: [] }));
assert.equal(akhir.ok, true);
const termuat = await getDashboardLayouts(org);
assert.equal(termuat.available, true);
assert.deepEqual(termuat.rows.get("sekretariat|").order, ["notulen-tertunda", "notifications"]);
assert.deepEqual(termuat.rows.get("pengurus|chair").order, ["approvals"], "hasil rollback penghapusan ikut dimuat");
assert.equal(termuat.rows.has("pengurus|"), false, "baris yang dibatalkan lewat rollback tidak dimuat ulang");
globalThis.__dashStub.fail = true;
const rusak = await getDashboardLayouts("00000000-0000-4000-8000-000000000999");
assert.equal(rusak.available, false, "kegagalan sumber → fallback aman");
assert.equal(rusak.rows.size, 0);
globalThis.__dashStub.fail = false;

const launcherPage = read("../src/app/app/(launcher)/page.tsx");
assert.ok(launcherPage.includes("resolveDashboardLayout"), "Beranda menerapkan tata letak tersimpan");
assert.ok(launcherPage.includes("CustomWidgetCard"), "Beranda merender widget bebas");
assert.ok(launcherPage.includes("getDashboardLayouts(identity.organizationId)"), "Beranda memuat tata letak per organisasi");
assert.ok(launcherPage.includes("getLauncherLayout(identity.organizationId)"), "lapis dasar organisasi tetap dipakai sebagai warisan");
const studioPage = read("../src/app/studio/dashboard/page.tsx");
assert.ok(studioPage.includes("DashboardLayoutEditor"), "Studio merender penyunting tata letak nyata");
assert.ok(!studioPage.includes("ComingSoonBadge"), "Studio dashboard tidak lagi menandai fitur terkunci");
const kinds = await import(historySchemaUrl);
assert.ok(kinds.CONFIG_HISTORY_KINDS.some((k) => k.action === "dashboard_layout.settings.updated" && k.entity === "dashboard_layout"), "riwayat konfigurasi mencatat perubahan tata letak");
assert.ok(kinds.CONFIG_HISTORY_KINDS.some((k) => k.action === "dashboard_layout.settings.removed" && k.entity === "dashboard_layout"), "riwayat konfigurasi mencatat penghapusan tata letak");
console.log("PASS 5/5 kabelan: pemuat aman saat gagal, Beranda & Studio memakai sumber nyata, riwayat konfigurasi terdaftar");
console.log("Dashboard layouts PASS: domain/peran/widget bebas tersimpan, diuji CRUD+rollback terhadap PGlite dengan migrasi nyata 0001+0095, bukan remote UAT.");
await db.close();
