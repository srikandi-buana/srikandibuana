import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { freshInstallSql, freshMigrationFiles } from './fresh-install-schema.mjs';
const password = 'a'.repeat(64);
const files = freshMigrationFiles();
// Setiap file migrasi wajib ikut terpasang (filter tidak boleh menyisihkan file apa pun),
// termasuk pasangan bernomor ganda yang pernah hilang karena menghitung slot unik saja.
const migrationDir = new URL('../db/migrations/', import.meta.url);
const allSql = readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();
assert.equal(files.map((f) => f.name).join(','), allSql.join(','), 'Setiap file migrasi harus ikut dirakit fresh install');
const names = new Set(files.map((f) => f.name));
for (const name of [
  '0031_business_order_payment_receipts.sql',
  '0031_member_community_reply_self_report_guard.sql',
  '0032_business_order_payment_idempotency.sql',
  '0032_member_community_author_resubmission.sql',
  '0056_member_community_open_participation.sql',
  '0056_website_page_cms.sql',
  '0083_profil_status_dan_privasi.sql',
  '0084_riwayat_sosial.sql',
  '0085_field_document_links.sql',
  '0085_field_task_discussion.sql',
  '0086_field_budget_links.sql',
  '0087_field_structure_terms.sql',
  '0088_field_form_builder.sql',
  '0089_portal_dataset_grants.sql',
  '0090_field_module_toggles.sql',
  '0091_application_templates.sql',
]) {
  assert.ok(names.has(name), `Include duplicate-number migration ${name}`);
}
const db = new PGlite();
const temp = mkdtempSync(join(tmpdir(), 'srikandi-fresh-'));
try {
  // Failure at the last step must also undo role creation and every prior table.
  await assert.rejects(db.exec(freshInstallSql(password, [...files, { sql: "SELECT missing_final_install_function();" }])));
  assert.equal((await db.query("SELECT 1 FROM pg_namespace WHERE nspname='v9'")).rows.length, 0);
  assert.equal((await db.query("SELECT 1 FROM pg_roles WHERE rolname='v9_app'")).rows.length, 0);
  await db.exec('CREATE TABLE public.existing_data(id integer)');
  await assert.rejects(db.exec(freshInstallSql(password)), /DATABASE_NOT_EMPTY_PUBLIC/);
  await db.exec('DROP TABLE public.existing_data');
  await db.exec('CREATE ROLE v9_app');
  await assert.rejects(db.exec(freshInstallSql(password)), /RUNTIME_ROLE_ALREADY_EXISTS/);
  await db.exec('DROP ROLE v9_app');
  await db.exec(freshInstallSql(password));
  await assert.rejects(db.exec(freshInstallSql(password)), /DATABASE_NOT_EMPTY_V9/);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.user_accounts')).rows[0].n, 1, 'Fresh install contains only the disabled assistant system account');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM v9.user_accounts WHERE email='asisten@srikandibuana.internal' AND status='disabled'")).rows[0].n, 1);
  for (const table of ['task_notification_reads','secretariat_document_endorsements','member_portal_invitations','activity_email_outbox','activity_email_settings','mobile_push_tokens','field_task_comments','field_task_attachments','field_document_links','field_budget_links','field_budget_line_programs','field_forms','field_form_versions','field_form_submissions','portal_dataset_grants','field_module_toggles','application_templates','application_menu_layouts']) {
    assert.ok((await db.query('SELECT to_regclass($1) AS name', ['v9.' + table])).rows[0].name, `Expected v9.${table} from migrations`);
  }
  assert.ok((await db.query("SELECT to_regclass('arsip_v8_komunitas.riwayat_sosial_arsip') AS name")).rows[0].name, 'Expected archived social activity history table (0132 arsip TANPA DROP)');
  assert.equal((await db.query("SELECT to_regclass('komunitas.riwayat_sosial') AS name")).rows[0].name, null, 'Legacy surface komunitas.* is archived (renamed, not dropped)');
  const profileColumns = (await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='person_profiles'")).rows.map((row) => row.column_name);
  for (const column of ['status_personal','tampilkan_aktivitas','tampilkan_ringkasan','tampilkan_minat','tampilkan_pendidikan','tampilkan_pengalaman','tampilkan_keterampilan']) assert.ok(profileColumns.includes(column), `Expected person_profiles.${column}`);
  const applicationColumns = (await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='v9' AND table_name='field_applications'")).rows.map((row) => row.column_name);
  for (const column of ['decision_number','decision_date','decision_note','coordinator_name','coordinator_note','period_start','period_end']) assert.ok(applicationColumns.includes(column), `Expected field_applications.${column}`);
  const syncedNames = ['0083_profil_status_dan_privasi.sql','0084_riwayat_sosial.sql','0085_field_document_links.sql','0085_field_task_discussion.sql','0086_field_budget_links.sql','0087_field_structure_terms.sql','0088_field_form_builder.sql','0089_portal_dataset_grants.sql','0090_field_module_toggles.sql','0091_application_templates.sql'];
  const recordedNames = (await db.query('SELECT name FROM v9.schema_migrations')).rows.map((row) => row.name);
  for (const name of syncedNames) assert.ok(recordedNames.includes(name), `Expected v9.schema_migrations entry ${name}`);
  const perms = (await db.query("SELECT has_schema_privilege('v9_app','v9','CREATE') AS ddl,has_table_privilege('v9_app','v9.schema_migrations','INSERT') AS ledger,has_table_privilege('v9_app','v9.audit_events','DELETE') AS audit_delete,has_table_privilege('v9_app','v9.sessions','UPDATE') AS session_update")).rows[0];
  assert.deepEqual(perms, { ddl: false, ledger: false, audit_delete: false, session_update: true });
  await db.exec('SET ROLE v9_app');
  // Execute the exact bootstrap SQL template with actual interpolated parameters.
  const source = readFileSync(new URL('./bootstrap-v9-admin.mjs', import.meta.url), 'utf8');
  const template = source.match(/const rows = await sql`([\s\S]*?)`;/)[1];
  const values = { fullName: 'Fresh Admin', email: 'admin@example.test', passwordHash: 'test-hash' };
  const params = [];
  const sql = template.replace(/\$\{(\w+)\}/g, (_, name) => { assert.ok(name in values); params.push(values[name]); return '$' + params.length; });
  await db.exec('RESET ROLE');
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_bootstrap CHECK(action <> 'bootstrap.first_organization_admin') NOT VALID");
  await db.exec('SET ROLE v9_app');
  await assert.rejects(db.query(sql, params), /reject_bootstrap/);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.user_accounts')).rows[0].n, 1, 'Failed bootstrap leaves only the assistant system account');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.bootstrap_state')).rows[0].n, 0);
  await db.exec('RESET ROLE');
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_bootstrap');
  await db.exec('SET ROLE v9_app');
  const created = await db.query(sql, params);
  assert.equal(created.rows.length, 1, 'First admin reports success, including completion latch');
  assert.equal((await db.query('SELECT completed_by FROM v9.bootstrap_state')).rows[0].completed_by, created.rows[0].user_id);
  assert.equal((await db.query("SELECT role_key FROM v9.role_assignments")).rows[0].role_key, 'organization_admin');
  assert.equal((await db.query(sql, params)).rows.length, 0, 'Bootstrap cannot run again');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.user_accounts')).rows[0].n, 2, 'Fresh admin plus disabled assistant account');
  await db.exec('RESET ROLE');
  const env = { ...process.env, V9_INSTALL_HOST: 'ep-fresh.ap-southeast-1.aws.neon.tech', V9_INSTALL_DATABASE: 'neondb', V9_INSTALL_ORIGIN: 'https://fresh.example.test' };
  const run = () => spawnSync(process.execPath, [resolve('scripts/prepare-fresh-install.mjs')], { cwd: temp, env, encoding: 'utf8' });
  assert.equal(run().status, 0);
  const local = readFileSync(join(temp, '.env.local'), 'utf8');
  assert.match(local, /V9_DATABASE_URL=postgresql:\/\/v9_app:[a-f0-9]{64}@ep-fresh/);
  const secret = local.match(/v9_app:([a-f0-9]+)@/)[1];
  assert.ok(readFileSync(join(temp, '.install/neon-fresh.sql'), 'utf8').includes(secret));
  assert.equal(run().status, 1, 'Never overwrite credentials');
  assert.equal(readFileSync(join(temp, '.env.local'), 'utf8'), local);
  console.log(`Fresh install PASS: all ${files.length} migration files from an empty DB (including duplicate sequence numbers and 0083–0091), atomic rollback incl. role, existing DB refusal, runtime grants, schema objects/columns/ledger, actual first-admin SQL and repeat refusal, offline env generator/no overwrite. PGlite only, not remote Neon/Vercel UAT.`);
} finally { await db.close(); rmSync(temp, { recursive: true, force: true }); }
