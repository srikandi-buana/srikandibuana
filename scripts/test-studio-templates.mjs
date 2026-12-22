/**
 * test-studio-templates.mjs — Template & Duplikasi: template aplikasi,
 * penggandaan, pembuatan instance dari rute rilis kode, dan susunan menu per
 * instance.
 *
 * Menjalankan server action NYATA (saveStudioApplicationTemplate,
 * createStudioApplicationInstance, applyStudioApplicationTemplate,
 * changeStudioMenuLayout) terhadap PostgreSQL (PGlite) dengan migrasi nyata
 * 0001+0009+0090+0091, membuktikan: konfigurasi tersimpan dan diaudit,
 * penggandaan menyalin konfigurasi, instance dibuat dari rute rilis kode
 * dengan status modul turunan, susunan menu tersimpan dan mengatur navigasi,
 * penerapan template idempoten, isolasi organisasi, dan kewenangan admin.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64');
const quote = (spec) => new RegExp("'" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'|\"" + spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "\"");

const db = new PGlite();
const scope = { db, identity: null };
globalThis.__studioTemplateFixture = scope;

/* ── rantai pengganti modul untuk aksi nyata ────────────────────────── */
const dbUrl = moduleUrl(`export const rowsFromResult=x=>x;export const getV9Sql=()=>async(strings,...params)=>{const s=globalThis.__studioTemplateFixture;return (await s.db.query(strings.reduce((text,part,i)=>text+(i?'$'+i:'')+part,''),params)).rows;};`);
const sessionUrl = moduleUrl(`export async function requireIdentity(){return globalThis.__studioTemplateFixture.identity;}`);
const cacheUrl = moduleUrl('export function revalidatePath(){}');
const controlsUrl = moduleUrl(read('../src/lib/studio-controls.ts'));
const fieldsUrl = moduleUrl(read('../src/config/fields.ts'));
const navUrl = moduleUrl(read('../src/config/field-nav.ts'));
const actionsUrl = moduleUrl(read('../src/app/actions/studio-application-templates.ts')
  .replace(quote('next/cache'), JSON.stringify(cacheUrl))
  .replace(quote('@/lib/db'), JSON.stringify(dbUrl))
  .replace(quote('@/lib/session'), JSON.stringify(sessionUrl))
  .replace(quote('@/lib/studio-controls'), JSON.stringify(controlsUrl))
  .replace(quote('@/config/fields'), JSON.stringify(fieldsUrl))
  .replace(quote('@/config/field-nav'), JSON.stringify(navUrl)));
const { saveStudioApplicationTemplate, createStudioApplicationInstance, applyStudioApplicationTemplate, changeStudioMenuLayout } = await import(actionsUrl);
const { FIELDS_BY_SLUG } = await import(fieldsUrl);
const { fieldNav, orderSectionKeys } = await import(navUrl);

/* ── skema nyata ────────────────────────────────────────────────────── */
await db.exec('CREATE ROLE v9_app');
await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));
await db.exec(read('../db/migrations/0009_field_applications_operational_core.sql'));
await db.exec(read('../db/migrations/0090_field_module_toggles.sql'));
await db.exec(read('../db/migrations/0091_application_templates.sql'));

const org = (await db.query("SELECT id FROM v9.organizations WHERE slug='srikandi-buana'")).rows[0].id;
const orgDua = (await db.query("INSERT INTO v9.organizations(slug, legal_name, short_name) VALUES('mitra-lain','Koperasi Lain','Koperasi Lain') RETURNING id")).rows[0].id;
const admin = (await db.query("INSERT INTO v9.user_accounts(email,password_hash,status) VALUES('admin-organisasi@example.test','x','active') RETURNING id")).rows[0].id;

const tautForm = (obj) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) { for (const item of v) f.append(k, item); } else f.set(k, v);
  }
  return f;
};
const kosong = { ok: false, message: '' };
const simpan = (identity, data) => { scope.identity = identity; return saveStudioApplicationTemplate(kosong, tautForm(data)); };
const buat = (identity, data) => { scope.identity = identity; return createStudioApplicationInstance(kosong, tautForm(data)); };
const terapkan = (identity, data) => { scope.identity = identity; return applyStudioApplicationTemplate(kosong, tautForm(data)); };
const susun = (identity, data) => { scope.identity = identity; return changeStudioMenuLayout(kosong, tautForm(data)); };

const IDENTITAS = { organizationId: org, userId: admin, name: 'Rina Admin', roleKey: 'organization_admin', permissions: ['organization:read'] };
const IDENTITAS_DUA = { organizationId: orgDua, userId: admin, name: 'Dua Admin', roleKey: 'organization_admin', permissions: [] };
const IDENTITAS_SUPER = { organizationId: org, userId: admin, name: 'Pendiri', roleKey: 'super_admin', permissions: [] };
const IDENTITAS_BINTANG = { organizationId: org, userId: admin, name: 'Operator', roleKey: 'member', permissions: ['*'] };
const ALASAN = 'Penyesuaian konfigurasi aplikasi sesuai keputusan rapat pengurus';

const ORGANISASI_VISIBLE = ['', 'profil-mandat', 'rencana', 'kegiatan', 'tugas', 'tim', 'data', 'sensor', 'citra', 'formulir', 'pengajuan', 'dokumen', 'anggaran', 'laporan', 'pengaturan'];
const USAHA_VISIBLE = ['', 'profil-mandat', 'rencana', 'kegiatan', 'tugas', 'tim', 'data', 'sensor', 'citra', 'katalog', 'persediaan', 'pesanan', 'pembayaran', 'ulasan', 'formulir', 'dokumen', 'anggaran', 'laporan', 'pengaturan'];
const URUTAN_CUSTOM = ['rencana', 'kegiatan', '', 'profil-mandat', 'tugas', 'tim', 'data', 'sensor', 'citra', 'formulir', 'pengajuan', 'dokumen', 'anggaran', 'laporan', 'pengaturan'];
const DERIVED_CUSTOM_KE_USAHA = ['rencana', 'kegiatan', '', 'profil-mandat', 'tugas', 'tim', 'data', 'sensor', 'citra', 'formulir', 'dokumen', 'anggaran', 'laporan', 'pengaturan', 'katalog', 'persediaan', 'pesanan', 'pembayaran', 'ulasan'];
const DERIVED_STANDAR_KE_USAHA = ['', 'profil-mandat', 'rencana', 'kegiatan', 'tugas', 'tim', 'data', 'sensor', 'citra', 'formulir', 'dokumen', 'anggaran', 'laporan', 'pengaturan', 'katalog', 'persediaan', 'pesanan', 'pembayaran', 'ulasan'];

const hitungAudit = async (aksi, scopeOrg = org) =>
  (await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE action=$1 AND organization_id=$2", [aksi, scopeOrg])).rows[0].total;

/* ── 1. kewenangan: member biasa ditolak di semua operasi ───────────── */
for (const [ket, jalan] of [
  ['simpan template', () => simpan({ organizationId: org, userId: admin, name: 'Anggota', roleKey: 'member', permissions: ['portal:read'] }, { mode: 'instance', source_field: 'organisasi', template_key: 'template-anggota', name: 'Template Anggota', description: '', reason: ALASAN })],
  ['buat instance', () => buat({ organizationId: org, userId: admin, name: 'Anggota', roleKey: 'member', permissions: ['portal:read'] }, { field: 'usaha', unit_id: '00000000-0000-0000-0000-000000000000', name: 'Bidang Usaha', short_name: 'Usaha', mandate: 'Mandat usaha organisasi.', display_order: '40', template_key: '', reason: ALASAN })],
  ['terapkan template', () => terapkan({ organizationId: org, userId: admin, name: 'Anggota', roleKey: 'member', permissions: ['portal:read'] }, { field: 'usaha', template_key: 'template-standar', reason: ALASAN })],
  ['susun menu', () => susun({ organizationId: org, userId: admin, name: 'Anggota', roleKey: 'member', permissions: ['portal:read'] }, { field: 'usaha', reason: ALASAN })],
]) {
  const hasil = await jalan();
  assert.equal(hasil.ok, false, ket + ' member biasa ditolak');
  assert.ok(hasil.message.includes('administrator'), 'pesan kewenangan jelas: ' + ket);
}
console.log('ok · tanpa kewenangan ditolak di semua operasi');

/* ── 2. simpan template dari instance + audit template_created ──────── */
let hasil = await simpan(IDENTITAS, { mode: 'instance', source_field: 'organisasi', template_key: 'template-standar', name: 'Template Standar', description: 'Susunan menu dan status modul baku', reason: ALASAN });
assert.equal(hasil.ok, true, 'template tersimpan: ' + hasil.message);
const tpl = (await db.query("SELECT source_field_key, config FROM v9.application_templates WHERE organization_id=$1 AND template_key='template-standar'", [org])).rows[0];
assert.equal(tpl.source_field_key, 'organisasi', 'sumber instance tercatat');
assert.deepEqual(tpl.config.menu_order, ORGANISASI_VISIBLE, 'susunan menu instance tersalin');
assert.ok(ORGANISASI_VISIBLE.every((key) => tpl.config.module_toggles[key] === true), 'status modul turunan lengkap');
assert.equal(await hitungAudit('studio.application.template_created'), 1, 'audit template_created tercatat');
hasil = await simpan(IDENTITAS, { mode: 'instance', source_field: 'organisasi', template_key: 'Template-Kapital', name: 'Template Kapital', description: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'kunci kapital ditolak');
hasil = await simpan(IDENTITAS, { mode: 'instance', source_field: 'organisasi', template_key: 'template-standar', name: 'Template Kembar', description: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'kunci template ganda ditolak');
hasil = await simpan(IDENTITAS, { mode: 'instance', source_field: 'organisasi', template_key: 'template-ringkas', name: 'Template Ringkas', description: '', reason: 'pendek' });
assert.equal(hasil.ok, false, 'alasan pendek ditolak');
console.log('ok · simpan template dari instance + audit + validasi');

/* ── 3. duplikasi template + audit template_duplicated ──────────────── */
hasil = await simpan(IDENTITAS, { mode: 'duplicate', source_template: 'template-standar', template_key: 'template-salinan', name: 'Template Salinan', description: '', reason: ALASAN });
assert.equal(hasil.ok, true, 'template tergandakan: ' + hasil.message);
const salin = (await db.query("SELECT source_field_key, config FROM v9.application_templates WHERE organization_id=$1 AND template_key='template-salinan'", [org])).rows[0];
assert.equal(salin.source_field_key, 'template-standar', 'sumber template tercatat');
assert.deepEqual(salin.config, tpl.config, 'konfigurasi tersalin utuh');
assert.equal(await hitungAudit('studio.application.template_duplicated'), 1, 'audit template_duplicated tercatat');
hasil = await simpan(IDENTITAS, { mode: 'duplicate', source_template: 'template-asing', template_key: 'template-asing-salinan', name: 'Template Asing', description: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'sumber template tak ada ditolak');
console.log('ok · duplikasi template + audit');

/* ── 4. perubahan menu per instance + audit + idempoten ─────────────── */
hasil = await susun(IDENTITAS, { field: 'organisasi', section: URUTAN_CUSTOM, reason: ALASAN });
assert.equal(hasil.ok, true, 'susunan menu tersimpan: ' + hasil.message);
const menu = (await db.query("SELECT section_keys FROM v9.application_menu_layouts WHERE organization_id=$1 AND field_key='organisasi'", [org])).rows[0];
assert.deepEqual(menu.section_keys, URUTAN_CUSTOM, 'urutan tersimpan persis');
assert.equal(await hitungAudit('studio.application.menu_layout_changed'), 1, 'audit menu_layout_changed tercatat');
hasil = await susun(IDENTITAS, { field: 'organisasi', section: URUTAN_CUSTOM.slice(0, 5), reason: ALASAN });
assert.equal(hasil.ok, false, 'susunan tak lengkap ditolak');
hasil = await susun(IDENTITAS, { field: 'organisasi', section: [...URUTAN_CUSTOM.slice(0, 12), 'asing'], reason: ALASAN });
assert.equal(hasil.ok, false, 'kunci seksi asing ditolak');
hasil = await susun(IDENTITAS, { field: 'organisasi', section: URUTAN_CUSTOM, reason: ALASAN });
assert.equal(hasil.ok, false, 'perubahan nihil ditolak');
assert.ok(hasil.message.includes('Tidak ada perubahan'), 'pesan nihil jelas');
assert.equal(await hitungAudit('studio.application.menu_layout_changed'), 1, 'audit nihil tidak bertambah');
console.log('ok · susunan menu per instance + audit + idempoten');

/* ── 5. pembuatan instance dari rute rilis kode + turunan template ──── */
await db.query("INSERT INTO v9.field_module_toggles(organization_id, field_key, section_key, enabled, updated_by) VALUES($1,'organisasi','rencana',false,$2)", [org, admin]);
hasil = await simpan(IDENTITAS, { mode: 'instance', source_field: 'organisasi', template_key: 'template-khusus', name: 'Template Khusus', description: 'Menu khusus dan rencana dimatikan', reason: ALASAN });
assert.equal(hasil.ok, true, 'template khusus tersimpan: ' + hasil.message);
const khusus = (await db.query("SELECT config FROM v9.application_templates WHERE organization_id=$1 AND template_key='template-khusus'", [org])).rows[0];
assert.deepEqual(khusus.config.menu_order, URUTAN_CUSTOM, 'susunan kustom ikut tersalin');
assert.equal(khusus.config.module_toggles['rencana'], false, 'status modul nonaktif ikut tersalin');

await db.query("DELETE FROM v9.field_applications WHERE field_key IN ('usaha','pelatihan')");
const unitUsaha = (await db.query("SELECT id::text FROM v9.organization_units WHERE organization_id=$1 AND unit_key='usaha'", [org])).rows[0].id;
const unitPelatihan = (await db.query("SELECT id::text FROM v9.organization_units WHERE organization_id=$1 AND unit_key='pelatihan'", [org])).rows[0].id;
hasil = await buat(IDENTITAS, {
  field: 'usaha', unit_id: unitUsaha, name: 'Bidang Usaha & Kemitraan', short_name: 'Usaha & Kemitraan',
  mandate: 'Mengembangkan usaha dan mengelola kemitraan organisasi.', display_order: '40',
  template_key: 'template-khusus', reason: ALASAN,
});
assert.equal(hasil.ok, true, 'instance usaha dibuat: ' + hasil.message);
const appUsaha = (await db.query("SELECT name, route, mandate, display_order, unit_id::text FROM v9.field_applications WHERE field_key='usaha'")).rows[0];
assert.equal(appUsaha.route, '/app/bidang/usaha', 'route dari rilis kode');
assert.equal(appUsaha.name, 'Bidang Usaha & Kemitraan', 'nama tersimpan');
assert.equal(appUsaha.unit_id, unitUsaha, 'unit penerima tersimpan');
const menuUsaha = (await db.query("SELECT section_keys FROM v9.application_menu_layouts WHERE organization_id=$1 AND field_key='usaha'", [org])).rows[0];
assert.deepEqual(menuUsaha.section_keys, DERIVED_CUSTOM_KE_USAHA, 'susunan menu turunan disesuaikan bidang tujuan');
const petaToggle = Object.fromEntries((await db.query("SELECT section_key, enabled FROM v9.field_module_toggles WHERE organization_id=$1 AND field_key='usaha'", [org])).rows.map((row) => [row.section_key, row.enabled]));
assert.equal(petaToggle['rencana'], false, 'status modul turunan nonaktif diterapkan');
assert.equal(petaToggle[''], true, 'dashboard tetap aktif');
assert.equal('pengajuan' in petaToggle, false, 'seksi khusus bidang lain tidak dibawa');
assert.equal('katalog' in petaToggle, false, 'seksi tanpa status turunan tidak dikarang');
assert.equal(await hitungAudit('studio.application.instance_created'), 1, 'audit instance_created tercatat');

hasil = await buat(IDENTITAS, {
  field: 'pelatihan', unit_id: unitPelatihan, name: 'Bidang Pemberdayaan & Pelatihan', short_name: 'Pemberdayaan & Pelatihan',
  mandate: 'Meningkatkan kapasitas anggota melalui pelatihan dan evaluasi.', display_order: '30',
  template_key: '', reason: ALASAN,
});
assert.equal(hasil.ok, true, 'instance pelatihan dibuat tanpa template: ' + hasil.message);
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.application_menu_layouts WHERE field_key='pelatihan'")).rows[0].total, 0, 'tanpa template = urutan kode');
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.field_module_toggles WHERE field_key='pelatihan'")).rows[0].total, 0, 'tanpa template = semua modul aktif');
assert.equal(await hitungAudit('studio.application.instance_created'), 2, 'audit instance kedua tercatat');

hasil = await buat(IDENTITAS, { field: 'usaha', unit_id: unitPelatihan, name: 'Bidang Usaha Dua', short_name: 'Usaha Dua', mandate: 'Mandat usaha kedua organisasi.', display_order: '41', template_key: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'rute yang sudah punya instance ditolak');
hasil = await buat(IDENTITAS, { field: 'perikanan', unit_id: unitUsaha, name: 'Bidang Perikanan', short_name: 'Perikanan', mandate: 'Mandat perikanan organisasi.', display_order: '50', template_key: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'rute di luar rilis kode ditolak');
const unitOrganisasi = (await db.query("SELECT id::text FROM v9.organization_units WHERE organization_id=$1 AND unit_key='organisasi'", [org])).rows[0].id;
hasil = await buat(IDENTITAS, { field: 'pertanian', unit_id: unitOrganisasi, name: 'Bidang Pertanian Baru', short_name: 'Pertanian Baru', mandate: 'Mandat pertanian organisasi.', display_order: '20', template_key: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'unit yang sudah memiliki aplikasi ditolak');
console.log('ok · pembuatan instance dari rute rilis kode + status modul turunan');

/* ── 6. terapkan template ke instance + audit + idempoten ───────────── */
hasil = await terapkan(IDENTITAS, { field: 'usaha', template_key: 'template-standar', reason: ALASAN });
assert.equal(hasil.ok, true, 'template diterapkan: ' + hasil.message);
const menuUsahaBaru = (await db.query("SELECT section_keys FROM v9.application_menu_layouts WHERE organization_id=$1 AND field_key='usaha'", [org])).rows[0];
assert.deepEqual(menuUsahaBaru.section_keys, DERIVED_STANDAR_KE_USAHA, 'susunan menu ditimpa template');
const petaToggleBaru = Object.fromEntries((await db.query("SELECT section_key, enabled FROM v9.field_module_toggles WHERE organization_id=$1 AND field_key='usaha'", [org])).rows.map((row) => [row.section_key, row.enabled]));
assert.equal(petaToggleBaru['rencana'], true, 'status modul turunan mengikuti template');
const auditTerapkan = (await db.query("SELECT before_state, after_state FROM v9.audit_events WHERE action='studio.application.template_applied' AND organization_id=$1", [org])).rows[0];
assert.ok(auditTerapkan.before_state.disabled_sections.includes('rencana'), 'audit memuat keadaan sebelum');
assert.equal(auditTerapkan.after_state.template_key, 'template-standar', 'audit memuat template sumber');
assert.equal(await hitungAudit('studio.application.template_applied'), 1, 'audit template_applied tercatat');
hasil = await terapkan(IDENTITAS, { field: 'usaha', template_key: 'template-standar', reason: ALASAN });
assert.equal(hasil.ok, false, 'penerapan ulang tanpa perubahan ditolak');
assert.ok(hasil.message.includes('Tidak ada perubahan'), 'pesan nihil jelas');
assert.equal(await hitungAudit('studio.application.template_applied'), 1, 'audit penerapan nihil tidak bertambah');
console.log('ok · terapkan template + audit before/after + idempoten');

/* ── 7. isolasi organisasi ──────────────────────────────────────────── */
hasil = await terapkan(IDENTITAS_DUA, { field: 'usaha', template_key: 'template-salinan', reason: ALASAN });
assert.equal(hasil.ok, false, 'template organisasi lain tidak terlihat');
hasil = await simpan(IDENTITAS_DUA, { mode: 'instance', source_field: 'organisasi', template_key: 'template-dua', name: 'Template Dua', description: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'instance organisasi lain tidak menjadi sumber');
hasil = await buat(IDENTITAS_DUA, { field: 'usaha', unit_id: unitUsaha, name: 'Usaha Dua Org', short_name: 'Usaha Dua', mandate: 'Mandat usaha organisasi lain.', display_order: '40', template_key: '', reason: ALASAN });
assert.equal(hasil.ok, false, 'pembuatan rute yang sudah terpakai ditolak');
hasil = await susun(IDENTITAS_DUA, { field: 'usaha', section: USAHA_VISIBLE, reason: ALASAN });
assert.equal(hasil.ok, false, 'susunan menu instance organisasi lain ditolak');
assert.equal((await db.query("SELECT count(*)::int AS total FROM v9.audit_events WHERE organization_id=$1", [orgDua])).rows[0].total, 0, 'organisasi lain tanpa audit terselubung');
console.log('ok · isolasi organisasi');

/* ── 8. super user + izin bintang + efek navigasi ───────────────────── */
hasil = await simpan(IDENTITAS_SUPER, { mode: 'instance', source_field: 'usaha', template_key: 'template-super', name: 'Template Super', description: '', reason: ALASAN });
assert.equal(hasil.ok, true, 'super user boleh: ' + hasil.message);
hasil = await simpan(IDENTITAS_BINTANG, { mode: 'instance', source_field: 'usaha', template_key: 'template-bintang', name: 'Template Bintang', description: '', reason: ALASAN });
assert.equal(hasil.ok, true, 'izin bintang boleh: ' + hasil.message);

assert.deepEqual(orderSectionKeys(USAHA_VISIBLE, DERIVED_CUSTOM_KE_USAHA), DERIVED_CUSTOM_KE_USAHA, 'susunan tersimpan diikuti penuh');
assert.deepEqual(orderSectionKeys(USAHA_VISIBLE, ['asing']), USAHA_VISIBLE, 'susunan asing diabaikan — kembali urutan kode');
assert.deepEqual(orderSectionKeys(USAHA_VISIBLE, null), USAHA_VISIBLE, 'tanpa tersimpan = urutan kode');
const navDefault = fieldNav(FIELDS_BY_SLUG['usaha']).flatMap((group) => group.items.map((item) => item.label));
assert.equal(navDefault[0], 'Dashboard Bidang', 'urutan kode: dashboard lebih dulu');
const navKustom = fieldNav(FIELDS_BY_SLUG['usaha'], ['rencana', 'kegiatan']).flatMap((group) => group.items.map((item) => item.label));
assert.equal(navKustom[0], 'Rencana Kerja', 'navigasi mengikuti susunan tersimpan');
assert.equal(navKustom[1], 'Program & Kegiatan', 'urutan kustom dipertahankan');
console.log('ok · super user + izin bintang + efek navigasi');

console.log('PASS · test-studio-templates — 8 blok');
