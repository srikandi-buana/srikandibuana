import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const db = new PGlite();

const ORG = '608ca078-8e53-40c3-aa90-bc32c2bf5757';
const USER = 'e9bdf031-515b-41ce-b3e2-570bdfe4291e';

try {
  await db.exec('CREATE ROLE v9_app');
  await db.exec(read('../db/migrations/0001_v9_identity_and_membership.sql'));

  // Fixture persis UUID pendiri agar grant migrasi ikut teruji nyata.
  await db.query(
    "INSERT INTO v9.organizations(id,slug,legal_name,short_name) VALUES($1,'org-pendiri','Yayasan Srikandi Buana','Srikandi Buana')",
    [ORG],
  );
  await db.query(
    "INSERT INTO v9.user_accounts(id,email,password_hash,status) VALUES($1,'kwt.srikandibuana@gmail.com','x','active')",
    [USER],
  );

  // Migrasi 0055: CHECK baru + grant super_admin pendiri.
  await db.exec(read('../db/migrations/0055_super_user_role.sql'));
  let rows = (await db.query(
    "SELECT role_key, scope_kind FROM v9.role_assignments WHERE user_id=$1 AND is_active = true",
    [USER],
  )).rows;
  assert.equal(rows.length, 1, 'founder receives exactly one active binding');
  assert.equal(rows[0].role_key, 'super_admin', 'the binding is super_admin');
  assert.equal(rows[0].scope_kind, 'organization', 'organization scope');

  // Idempoten: migrasi dijalankan ulang tanpa baris ganda.
  await db.exec(read('../db/migrations/0055_super_user_role.sql'));
  rows = (await db.query(
    "SELECT count(*)::int AS n FROM v9.role_assignments WHERE user_id=$1 AND role_key='super_admin' AND is_active = true",
    [USER],
  )).rows;
  assert.equal(rows[0].n, 1, 're-running the migration is idempotent');

  // CHECK menerima kunci resmi lain, menolak kunci asing.
  await db.query(
    "INSERT INTO v9.role_assignments(organization_id,user_id,role_key) VALUES($1,$2,'chair')",
    [ORG, USER],
  );
  await assert.rejects(
    () => db.query(
      "INSERT INTO v9.role_assignments(organization_id,user_id,role_key) VALUES($1,$2,'hacker')",
      [ORG, USER],
    ),
    /role_assignments_role_key_check/,
    'unknown role keys are still rejected',
  );

  // Indeks unik parsial: penugasan aktif kembar ditolak; riwayat nonaktif boleh.
  await assert.rejects(
    () => db.query(
      "INSERT INTO v9.role_assignments(organization_id,user_id,role_key,is_active) VALUES($1,$2,'super_admin',true)",
      [ORG, USER],
    ),
    /role_assignments_active_uq|duplicate key/,
    'a second active super_admin binding is refused',
  );
  await db.query(
    "INSERT INTO v9.role_assignments(organization_id,user_id,role_key,is_active) VALUES($1,$2,'super_admin',false)",
    [ORG, USER],
  );

  console.log('test-super-user PASS: CHECK super_admin + grant pendiri + idempoten + penolakan kunci asing + unik-aktif');
} finally {
  await db.close();
}
