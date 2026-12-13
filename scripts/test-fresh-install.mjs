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
  {
    const akun = (await db.query('SELECT email, status FROM v9.user_accounts')).rows;
    assert.equal(akun.length, 1, 'instalasi segar hanya memuat akun sistem asisten');
    assert.equal(akun[0].email, 'asisten@srikandibuana.internal');
    assert.equal(akun[0].status, 'disabled', 'akun sistem tidak dapat digunakan untuk masuk');
  }
  for (const table of ['task_notification_reads','secretariat_document_endorsements','member_portal_invitations','activity_email_outbox','activity_email_settings']) {
    assert.ok((await db.query('SELECT to_regclass($1) AS name', ['v9.' + table])).rows[0].name);
  }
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
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.user_accounts')).rows[0].n, 1, 'kegagalan bootstrap tidak menambah akun');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.bootstrap_state')).rows[0].n, 0);
  await db.exec('RESET ROLE');
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_bootstrap');
  await db.exec('SET ROLE v9_app');
  const created = await db.query(sql, params);
  assert.equal(created.rows.length, 1, 'First admin reports success, including completion latch');
  assert.equal((await db.query('SELECT completed_by FROM v9.bootstrap_state')).rows[0].completed_by, created.rows[0].user_id);
  assert.equal((await db.query("SELECT role_key FROM v9.role_assignments")).rows[0].role_key, 'organization_admin');
  assert.equal((await db.query(sql, params)).rows.length, 0, 'Bootstrap cannot run again');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v9.user_accounts')).rows[0].n, 2, 'asisten + admin pertama');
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
  console.log(`Fresh install PASS: all ${allSql.length} migration files from empty DB, atomic rollback incl. role, existing DB refusal, runtime grants, actual first-admin SQL and repeat refusal, offline env generator/no overwrite. PGlite only, not remote Neon/Vercel UAT.`);
} finally { await db.close(); rmSync(temp, { recursive: true, force: true }); }
