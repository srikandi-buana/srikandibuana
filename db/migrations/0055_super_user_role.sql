-- Super user (pendiri) — membuka semua fitur.
-- Amandemen sadar Gap G1: wildcard "*" hanya boleh dipegang oleh kunci
-- 'super_admin', dan kunci itu TIDAK termasuk ASSIGNMENT_ROLE_KEYS sehingga
-- tidak dapat diangkat lewat form penugasan — hanya lewat migrasi bootstrap
-- pendiri ini. Guard G3 (pengaju ≠ penyetuju) tetap berlaku di SQL untuk
-- semua peran, termasuk super user.

ALTER TABLE v9.role_assignments
  DROP CONSTRAINT IF EXISTS role_assignments_role_key_check;
ALTER TABLE v9.role_assignments
  ADD CONSTRAINT role_assignments_role_key_check CHECK (role_key IN (
    'super_admin',
    'platform_admin', 'organization_admin', 'chair', 'secretary', 'treasurer',
    'field_coordinator', 'field_staff', 'cashier', 'member',
    'government_viewer', 'ngo_viewer', 'partner_viewer'
  ));

-- Grant khusus pendiri (latch idempoten — aman dijalankan berulang).
INSERT INTO v9.role_assignments (organization_id, user_id, role_key, scope_kind, conditions)
SELECT
  '608ca078-8e53-40c3-aa90-bc32c2bf5757'::uuid,
  'e9bdf031-515b-41ce-b3e2-570bdfe4291e'::uuid,
  'super_admin',
  'organization',
  jsonb_build_object(
    'catatan', 'Peran super user pendiri — diberikan lewat migrasi bootstrap, bukan form penugasan.',
    'source', 'migration_0055'
  )
WHERE EXISTS (
  SELECT 1 FROM v9.organizations AS org
  WHERE org.id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'::uuid
    AND org.status = 'active'
)
AND EXISTS (
  SELECT 1 FROM v9.user_accounts AS acc
  WHERE acc.id = 'e9bdf031-515b-41ce-b3e2-570bdfe4291e'::uuid
    AND lower(acc.email) = 'kwt.srikandibuana@gmail.com'
)
AND NOT EXISTS (
  SELECT 1 FROM v9.role_assignments AS ra
  WHERE ra.organization_id = '608ca078-8e53-40c3-aa90-bc32c2bf5757'::uuid
    AND ra.user_id = 'e9bdf031-515b-41ce-b3e2-570bdfe4291e'::uuid
    AND ra.role_key = 'super_admin'
    AND ra.is_active = true
);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0055_super_user_role.sql', 'sha256:v9-super-user-role-20261202')
ON CONFLICT (name) DO NOTHING;
