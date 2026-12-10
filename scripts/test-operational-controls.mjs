import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const foreignOrg = '10000000-0000-4000-8000-000000000002';
const maker = '20000000-0000-4000-8000-000000000001';
const checker = '20000000-0000-4000-8000-000000000002';

function actualQuery(path, functionName, context) {
  let source = read(path);
  if (functionName) source = source.slice(source.indexOf(`export async function ${functionName}(`));
  const match = source.match(/await sql`([\s\S]*?)`/);
  assert.ok(match, `No application query for ${functionName}`);
  const params = [];
  const sql = match[1].replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert.ok(Object.hasOwn(context, key), `Missing parameter ${key}`);
    params.push(context[key]);
    return `$${params.length}`;
  });
  return db.query(sql, params);
}
const finance = (fn, values) => actualQuery('../src/app/actions/finance.ts', fn, values);
const base = { 'identity.organizationId': org, 'identity.userId': maker };

try {
  await db.exec(`CREATE SCHEMA v9; CREATE ROLE v9_app;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.finance_journals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, journal_date date, status text);
    CREATE TABLE v9.finance_journal_lines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, journal_id uuid);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid,
      actor_user_id uuid, action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb);
    CREATE TABLE v9.field_applications(organization_id uuid, field_key text, name text, short_name text, mandate text,
      updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id, field_key));
  `);
  await db.query('INSERT INTO v9.organizations VALUES ($1), ($2)', [org, foreignOrg]);
  await db.query('INSERT INTO v9.user_accounts VALUES ($1), ($2)', [maker, checker]);
  await db.exec(read('../db/migrations/0034_finance_period_locking.sql'));
  const created = await finance('createFinancePeriod', { ...base, periodCode: '2026-11', title: 'November 2026', dateStart: '2026-11-01', dateEnd: '2026-11-30' });
  const periodId = created.rows[0].id;
  await assert.rejects(finance('createFinancePeriod', { ...base, periodCode: 'OVERLAP', title: 'Overlap', dateStart: '2026-11-30', dateEnd: '2026-12-31' }), /overlap/);
  const transition = { ...base, periodId, closeNote: 'Review complete', reopenNote: 'Correction approved' };
  assert.equal((await finance('closeFinancePeriod', transition)).rows.length, 0, 'Maker cannot close own period');
  assert.equal((await finance('closeFinancePeriod', { ...transition, 'identity.organizationId': foreignOrg, 'identity.userId': checker })).rows.length, 0);
  const journal = (await db.query("INSERT INTO v9.finance_journals (organization_id,journal_date,status) VALUES ($1,'2026-11-15','draft') RETURNING id", [org])).rows[0].id;
  await assert.rejects(finance('closeFinancePeriod', { ...transition, 'identity.userId': checker }), /must be posted/);
  await db.query("UPDATE v9.finance_journals SET status = 'posted' WHERE id = $1", [journal]);
  assert.equal((await finance('closeFinancePeriod', { ...transition, 'identity.userId': checker })).rows.length, 1);
  await assert.rejects(db.query("INSERT INTO v9.finance_journals (organization_id,journal_date,status) VALUES ($1,'2026-11-20','draft')", [org]), /open finance period/);
  await assert.rejects(db.query('INSERT INTO v9.finance_journal_lines (organization_id,journal_id) VALUES ($1,$2)', [org, journal]), /open finance period/);
  assert.equal((await finance('reopenFinancePeriod', { ...transition, 'identity.userId': checker })).rows.length, 0);
  assert.equal((await finance('reopenFinancePeriod', transition)).rows.length, 1);
  assert.equal((await finance('closeFinancePeriod', { ...transition, 'identity.userId': checker })).rows.length, 1, 'Reclosing preserves previous reopening metadata');
  assert.equal((await finance('closeFinancePeriod', { ...transition, 'identity.userId': checker })).rows.length, 0, 'Stale transition is harmless');
  assert.equal((await db.query("SELECT * FROM v9.audit_events WHERE entity_type = 'finance_period'")).rows.length, 4);
  await assert.rejects(db.query('DELETE FROM v9.finance_periods WHERE id = $1', [periodId]), /cannot be deleted/);

  const version = (await db.query("INSERT INTO v9.field_applications(organization_id,field_key,name,short_name,mandate) VALUES ($1,'pertanian','Original','Short','Original mandate') RETURNING updated_at::text AS version", [org])).rows[0].version;
  const settings = { ...base, field: 'pertanian', version, name: 'Updated name', shortName: 'Updated', mandate: 'Updated mandate' };
  const save = context => actualQuery('../src/app/actions/field-settings.ts', 'saveFieldSettings', context);
  assert.equal((await save({ ...settings, 'identity.organizationId': foreignOrg })).rows.length, 0);
  assert.equal((await save(settings)).rows.length, 1);
  assert.equal((await save({ ...settings, name: 'Stale overwrite' })).rows.length, 0);
  assert.equal((await db.query('SELECT name FROM v9.field_applications')).rows[0].name, 'Updated name');
  const nextVersion = (await db.query('SELECT updated_at::text AS version FROM v9.field_applications')).rows[0].version;
  await db.exec("ALTER TABLE v9.audit_events ADD CHECK (action <> 'field.settings.updated') NOT VALID");
  await assert.rejects(save({ ...settings, version: nextVersion, name: 'Must roll back' }));
  assert.equal((await db.query('SELECT name FROM v9.field_applications')).rows[0].name, 'Updated name');
  // Authorization happens before SQL; ensure new endpoint retains its explicit leadership guard
  // (Matriks 2.4: "Ketua/Admin Organisasi saja" — Gap G1 removes platform_admin).
  const action = read('../src/app/actions/field-settings.ts');
  assert.match(action, /\["super_admin", "organization_admin", "chair"\]\.includes\(identity\.roleKey\)/);
  assert.doesNotMatch(action, /platform_admin/);
  assert.ok(action.indexOf('includes(identity.roleKey)') < action.indexOf('getV9Sql();'));
  console.log('Operational controls PostgreSQL integration: PASS (period lifecycle, date locks, separation, tenant scope, optimistic versions, atomic audit)');
} finally {
  await db.close();
}
