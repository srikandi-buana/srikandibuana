import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const db = new PGlite();
const org = '10000000-0000-4000-8000-000000000001';
const otherOrg = '10000000-0000-4000-8000-000000000002';
const user = '20000000-0000-4000-8000-000000000001';
const otherUser = '20000000-0000-4000-8000-000000000002';
const task = '30000000-0000-4000-8000-000000000001';
const foreignTask = '30000000-0000-4000-8000-000000000002';
const values = { 'identity.organizationId': org, 'identity.userId': user, id: task,
  'scope.organization': false, 'scope.field': null, 'can(identity, "member:self")': true };

// Execute the actual application SQL, not a separately maintained query copy.
function queryFrom(path, context = values) {
  const source = read(path);
  const template = source.match(/await sql`([\s\S]*?)`/);
  assert.ok(template, `Missing application query: ${path}`);
  const params = [];
  const text = template[1].replace(/\$\{([^}]+)\}/g, (_, expression) => {
    assert.ok(Object.hasOwn(context, expression), `Unexpected parameter ${expression}`);
    params.push(context[expression]);
    return `$${params.length}`;
  });
  return db.query(text, params);
}

try {
  await db.exec(`CREATE SCHEMA v9; CREATE ROLE v9_app;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY, checksum text);
    CREATE TABLE v9.field_tasks(id uuid PRIMARY KEY, organization_id uuid, assigned_to_user_id uuid,
      field_key text, title text, reference_no text, due_date date, priority text, status text,
      created_at timestamptz DEFAULT now());
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      organization_id uuid, actor_user_id uuid, action text, entity_type text, entity_id text);
  `);
  await db.query('INSERT INTO v9.organizations VALUES ($1), ($2)', [org, otherOrg]);
  await db.query('INSERT INTO v9.user_accounts VALUES ($1), ($2)', [user, otherUser]);
  const migration = read('../db/migrations/0044_task_notification_reads.sql');
  await db.exec(migration);
  await db.exec(migration); // Re-runnable migration.
  await db.query(`INSERT INTO v9.field_tasks
    (id, organization_id, assigned_to_user_id, field_key, title, reference_no, due_date, priority, status)
    VALUES ($1,$2,$3,'pertanian','Own task','T-1',current_date - 1,'tinggi','belum'),
           ($4,$5,$3,'pertanian','Other tenant','T-2',current_date,'sedang','belum')`,
    [task, org, user, foreignTask, otherOrg]);
  const inbox = () => queryFrom('../src/lib/notifications.ts');
  let result = await inbox();
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].id, task);
  assert.equal(result.rows[0].overdue, true);
  assert.equal(result.rows[0].read_at, null);
  const action = '../src/app/actions/notifications.ts';
  assert.equal((await queryFrom(action, { ...values, id: foreignTask })).rows.length, 0);
  assert.equal((await queryFrom(action, { ...values, 'identity.userId': otherUser })).rows.length, 0);
  assert.equal((await queryFrom(action, { ...values, 'can(identity, "member:self")': false })).rows.length, 0);
  assert.equal((await queryFrom(action)).rows.length, 1);
  assert.equal((await queryFrom(action)).rows.length, 0); // Idempotent retry, no duplicate audit.
  assert.ok((await inbox()).rows[0].read_at);
  assert.equal((await db.query('SELECT * FROM v9.audit_events')).rows.length, 1);
  await db.query("UPDATE v9.field_tasks SET status = 'selesai' WHERE id = $1", [task]);
  assert.equal((await inbox()).rows.length, 0);
  assert.equal((await queryFrom(action)).rows.length, 0);
  // Read receipt and audit must roll back together when audit persistence fails.
  await db.query("UPDATE v9.field_tasks SET status = 'proses' WHERE id = $1", [task]);
  await db.exec("DELETE FROM v9.task_notification_reads; ALTER TABLE v9.audit_events ADD CHECK (action <> 'notification.read') NOT VALID;");
  await assert.rejects(queryFrom(action));
  assert.equal((await db.query('SELECT * FROM v9.task_notification_reads')).rows.length, 0);
  console.log('Task notification PostgreSQL integration: PASS (scope, assignee, read persistence, retry, closed tasks, atomic audit rollback)');
} finally {
  await db.close();
}
