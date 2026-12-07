import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const compiled = ts.transpileModule(read('../src/lib/studio-controls.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { parseApplicationStatusChange, isStudioAdministrator } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const role of ['secretary', 'chair', 'field_coordinator', 'member']) assert.equal(isStudioAdministrator(role), false);
for (const role of ['platform_admin', 'organization_admin']) assert.equal(isStudioAdministrator(role), true);
const form = new FormData();
Object.entries({ field_key: 'usaha', state: 'disabled', version: '2026-11-29T12:00:00Z', reason: 'Peninjauan operasional', confirmation: 'usaha' }).forEach(([k,v]) => form.set(k,v));
assert.equal(parseApplicationStatusChange(form).enabled, false);
for (const [key, value] of [['field_key','invalid'], ['state','delete'], ['version','not-a-date'], ['reason','short'], ['confirmation','organisasi']]) {
  const bad = new FormData(); for (const [k,v] of form) bad.set(k,v); bad.set(key,value);
  assert.equal(parseApplicationStatusChange(bad), null);
}
const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const actor = '20000000-0000-4000-8000-000000000001';
function query(path, context) {
  const match = read(path).match(/await sql`([\s\S]*?)`/);
  assert.ok(match);
  const params = [];
  const text = match[1].replace(/\$\{([^}]+)\}/g, (_,key) => {
    assert.ok(Object.hasOwn(context,key), `Missing ${key}`); params.push(context[key]); return `$${params.length}`;
  });
  return db.query(text, params);
}
const base = { 'identity.organizationId': org, 'identity.userId': actor, field: 'usaha', enabled: false, version: '2026-11-29T12:00:00Z', reason: 'Peninjauan operasional' };
const change = overrides => query('../src/app/actions/studio-applications.ts', {...base,...overrides});
try {
  await db.exec(`CREATE SCHEMA v9;
    CREATE TABLE v9.organization_units(id uuid, organization_id uuid, is_active boolean);
    CREATE TABLE v9.field_applications(organization_id uuid, unit_id uuid, field_key text, is_enabled boolean, updated_at timestamptz);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY, organization_id uuid, actor_user_id uuid, action text, entity_type text, entity_id text, before_state jsonb, after_state jsonb);
    CREATE TABLE v9.system_settings(organization_id uuid, setting_key text, setting_value jsonb, updated_at timestamptz DEFAULT now());`);
  await db.query('INSERT INTO v9.organization_units VALUES ($1,$1,true)',[org]);
  await db.query("INSERT INTO v9.field_applications VALUES ($1,$1,'usaha',true,$2)",[org,base.version]);
  assert.equal((await change({'identity.organizationId':other})).rows.length,0,'Tenant isolation');
  assert.equal((await change({version:'2026-11-28T12:00:00Z'})).rows.length,0,'Stale version rejected');
  assert.equal((await change({enabled:true})).rows.length,0,'No-op is not an audit event');
  assert.equal((await change()).rows.length,1,'Disable persists with audit');
  assert.equal((await change()).rows.length,0,'Double submission rejected');
  const fresh = (await db.query('SELECT updated_at::text AS version FROM v9.field_applications')).rows[0].version;
  await db.exec('UPDATE v9.organization_units SET is_active=false');
  assert.equal((await change({enabled:true,version:fresh})).rows.length,0,'Inactive unit blocks activation');
  await db.exec('UPDATE v9.organization_units SET is_active=true');
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_audit CHECK (action <> 'studio.application.status_changed') NOT VALID");
  await assert.rejects(change({enabled:true,version:fresh}), /reject_audit/);
  assert.equal((await db.query('SELECT is_enabled FROM v9.field_applications')).rows[0].is_enabled,false,'Audit failure rolls back status');
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_audit');
  assert.equal((await change({enabled:true,version:fresh})).rows.length,1);
  const audits = (await db.query('SELECT * FROM v9.audit_events ORDER BY id')).rows;
  assert.equal(audits.length,2);
  assert.equal(audits[0].after_state.reason,base.reason);
  assert.equal(audits[0].before_state.is_enabled,true);
  for (const id of [org,other]) await db.query("INSERT INTO v9.system_settings VALUES ($1,'public_site',$2::jsonb,now())",[id,JSON.stringify({tenant:id})]);
  const scoped = await query('../src/lib/studio-website.ts',{'identity.organizationId':org});
  assert.equal(scoped.rows.length,1);
  assert.equal(scoped.rows[0].setting_value.tenant,org);
  const page = read('../src/app/studio/website/page.tsx');
  assert.ok(page.includes('if (!loaded.ok) return'));
  assert.ok(page.includes('storageLabel'));
  assert.ok(!page.includes('getPublicSiteSettings()'));
  assert.ok(read('../src/lib/studio-website.ts').includes("requireIdentity('cms:publish')"));
  console.log('Studio controls: roles, validation, tenant reads, status transitions, stale/no-op, inactive unit and atomic audit rollback PASS');
} finally { await db.close(); }
