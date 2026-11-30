-- v9chunk:1
-- ==== 0001_v9_identity_and_membership.sql ====
-- V9.1 operational foundation
-- Scope: isolated schema; does not alter the existing public schema or legacy databases.
-- Run only against the dedicated V9 development branch first.

CREATE SCHEMA IF NOT EXISTS v9;

CREATE TABLE IF NOT EXISTS v9.schema_migrations (
  name text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS v9.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  legal_name text NOT NULL,
  short_name text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'archived')),
  timezone text NOT NULL DEFAULT 'Asia/Jakarta',
  address text,
  legal_status text NOT NULL DEFAULT 'Belum ditetapkan',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS v9.organization_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  parent_id uuid,
  unit_key text NOT NULL,
  name text NOT NULL,
  unit_type text NOT NULL CHECK (unit_type IN ('executive', 'secretariat', 'finance', 'field', 'support')),
  mandate text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, unit_key),
  UNIQUE (id, organization_id),
  FOREIGN KEY (parent_id, organization_id)
    REFERENCES v9.organization_units(id, organization_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS v9.field_applications (
  field_key text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL,
  name text NOT NULL,
  short_name text NOT NULL,
  route text NOT NULL UNIQUE,
  mandate text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, unit_id),
  FOREIGN KEY (unit_id, organization_id)
    REFERENCES v9.organization_units(id, organization_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS v9.people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  preferred_name text,
  phone text,
  email text,
  address text,
  village text,
  district text,
  regency text,
  province text,
  country text NOT NULL DEFAULT 'Indonesia',
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'deceased', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS v9.user_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id uuid UNIQUE REFERENCES v9.people(id) ON DELETE RESTRICT,
  email text NOT NULL,
  password_hash text NOT NULL,
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'active', 'suspended', 'disabled')),
  email_verified_at timestamptz,
  must_change_password boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  password_changed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email = lower(btrim(email)))
);

CREATE UNIQUE INDEX IF NOT EXISTS user_accounts_email_uq
  ON v9.user_accounts (lower(email));

CREATE TABLE IF NOT EXISTS v9.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  person_id uuid NOT NULL REFERENCES v9.people(id) ON DELETE RESTRICT,
  unit_id uuid,
  member_number text,
  position_title text,
  valid_from date,
  valid_until date,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'inactive', 'left', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (unit_id, organization_id)
    REFERENCES v9.organization_units(id, organization_id) ON DELETE RESTRICT,
  CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS memberships_member_number_uq
  ON v9.memberships (organization_id, member_number)
  WHERE member_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS memberships_person_current_uq
  ON v9.memberships (organization_id, person_id)
  WHERE status IN ('pending', 'active');

CREATE TABLE IF NOT EXISTS v9.role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE CASCADE,
  role_key text NOT NULL CHECK (role_key IN (
    'platform_admin', 'organization_admin', 'chair', 'secretary', 'treasurer',
    'field_coordinator', 'field_staff', 'cashier', 'member',
    'government_viewer', 'ngo_viewer', 'partner_viewer'
  )),
  scope_kind text NOT NULL DEFAULT 'organization'
    CHECK (scope_kind IN ('organization', 'unit', 'self')),
  scope_unit_id uuid,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(conditions) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (scope_kind = 'unit' AND scope_unit_id IS NOT NULL)
    OR (scope_kind <> 'unit' AND scope_unit_id IS NULL)
  ),
  FOREIGN KEY (scope_unit_id, organization_id)
    REFERENCES v9.organization_units(id, organization_id) ON DELETE RESTRICT,
  CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS role_assignments_active_uq
  ON v9.role_assignments (
    organization_id, user_id, role_key, scope_kind, COALESCE(scope_unit_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS role_assignments_user_active_idx
  ON v9.role_assignments (user_id, organization_id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS v9.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  ip_hash char(64),
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_user_live_idx
  ON v9.sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE SEQUENCE IF NOT EXISTS v9.membership_interest_reference_seq;

CREATE TABLE IF NOT EXISTS v9.membership_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'MGB-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.membership_interest_reference_seq')::text, 6, '0')
  ),
  applicant_name text NOT NULL,
  phone text NOT NULL,
  address text NOT NULL,
  interest_area text,
  message text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected', 'withdrawn')),
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  source text NOT NULL DEFAULT 'website',
  reviewed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(btrim(applicant_name)) >= 3),
  CHECK (length(btrim(phone)) >= 8),
  CHECK (length(btrim(address)) >= 5)
);

CREATE INDEX IF NOT EXISTS membership_interests_status_created_idx
  ON v9.membership_interests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS membership_interests_phone_idx
  ON v9.membership_interests (phone);

CREATE TABLE IF NOT EXISTS v9.login_rate_limits (
  subject_hash char(64) NOT NULL,
  ip_hash char(64) NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_hash, ip_hash)
);

CREATE TABLE IF NOT EXISTS v9.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  request_id text,
  before_state jsonb,
  after_state jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_events_org_time_idx
  ON v9.audit_events (organization_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS audit_events_entity_idx
  ON v9.audit_events (entity_type, entity_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS v9.system_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  setting_key text NOT NULL,
  setting_value jsonb NOT NULL,
  visibility text NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('public', 'internal', 'private')),
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, setting_key)
);

CREATE TABLE IF NOT EXISTS v9.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  event_type text NOT NULL,
  dedupe_key text NOT NULL UNIQUE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS outbox_events_pending_idx
  ON v9.outbox_events (next_attempt_at, created_at)
  WHERE status IN ('pending', 'failed');

INSERT INTO v9.organizations (slug, legal_name, short_name, address)
VALUES (
  'srikandi-buana',
  'Kelompok Wanita Tani Srikandi Buana',
  'Srikandi Buana',
  'Desa Ngadimulyo, Kecamatan Kedu, Kabupaten Temanggung, Jawa Tengah, Indonesia'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO v9.organization_units (organization_id, unit_key, name, unit_type, sort_order)
SELECT id, 'pengurus-harian', 'Pengurus Harian', 'executive', 10
FROM v9.organizations WHERE slug = 'srikandi-buana'
ON CONFLICT (organization_id, unit_key) DO NOTHING;

INSERT INTO v9.organization_units (organization_id, unit_key, name, unit_type, sort_order)
SELECT id, 'sekretariat', 'Sekretariat', 'secretariat', 20
FROM v9.organizations WHERE slug = 'srikandi-buana'
ON CONFLICT (organization_id, unit_key) DO NOTHING;

INSERT INTO v9.organization_units (organization_id, unit_key, name, unit_type, sort_order)
SELECT id, 'keuangan', 'Keuangan & Akuntansi', 'finance', 30
FROM v9.organizations WHERE slug = 'srikandi-buana'
ON CONFLICT (organization_id, unit_key) DO NOTHING;

INSERT INTO v9.organization_units (organization_id, unit_key, name, unit_type, sort_order)
SELECT id, seed.unit_key, seed.name, 'field', seed.display_order
FROM v9.organizations org
CROSS JOIN (VALUES
  ('organisasi', 'Bidang Organisasi & Keanggotaan', 40),
  ('pertanian', 'Bidang Pertanian & Produksi', 50),
  ('pelatihan', 'Bidang Pemberdayaan & Pelatihan', 60),
  ('usaha', 'Bidang Usaha & Kemitraan', 70)
) AS seed(unit_key, name, display_order)
WHERE org.slug = 'srikandi-buana'
ON CONFLICT (organization_id, unit_key) DO NOTHING;

INSERT INTO v9.field_applications (field_key, organization_id, unit_id, name, short_name, route, mandate, display_order)
SELECT seed.field_key, org.id, unit.id, seed.name, seed.short_name, seed.route, seed.mandate, seed.display_order
FROM v9.organizations org
CROSS JOIN (VALUES
  ('organisasi', 'Bidang Organisasi & Keanggotaan', 'Organisasi & Keanggotaan', '/app/bidang/organisasi',
   'Mengelola partisipasi, komunikasi, penguatan organisasi, kaderisasi, kebutuhan anggota, dan koordinasi internal.', 10),
  ('pertanian', 'Bidang Pertanian & Produksi', 'Pertanian & Produksi', '/app/bidang/pertanian',
   'Mengelola lahan/petak, komoditas, kalender tanam, budidaya, kunjungan lapangan, produksi, panen, pascapanen, kualitas, dan sarana pertanian.', 20),
  ('pelatihan', 'Bidang Pemberdayaan & Pelatihan', 'Pemberdayaan & Pelatihan', '/app/bidang/pelatihan',
   'Merencanakan dan mengukur peningkatan pengetahuan, keterampilan, dan kapasitas anggota melalui pelatihan, asesmen, evaluasi, dan tindak lanjut.', 30),
  ('usaha', 'Bidang Usaha & Kemitraan', 'Usaha & Kemitraan', '/app/bidang/usaha',
   'Mengembangkan usaha dan mengelola produk, produsen, HPP, katalog, stok, pesanan, pasar, mitra, proposal, perjanjian, dan milestone kerja sama.', 40)
) AS seed(field_key, name, short_name, route, mandate, display_order)
JOIN v9.organization_units unit
  ON unit.organization_id = org.id AND unit.unit_key = seed.field_key
WHERE org.slug = 'srikandi-buana'
ON CONFLICT (field_key) DO NOTHING;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0001_v9_identity_and_membership.sql', 'sha256:initial-v9-identity-membership')
ON CONFLICT (name) DO NOTHING;
-- ==== 0002_membership_interest_context.sql ====
-- Add structured context captured by the V9 public membership-interest form.
-- Safe additive migration; existing submissions remain valid.

ALTER TABLE v9.membership_interests
  ADD COLUMN IF NOT EXISTS experience_level text;

ALTER TABLE v9.membership_interests
  ADD CONSTRAINT membership_interests_experience_level_check
  CHECK (
    experience_level IS NULL
    OR experience_level IN ('baru', '1-3', '4-10', '10+')
  );

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0002_membership_interest_context.sql', 'sha256:initial-v9-membership-interest-context')
ON CONFLICT (name) DO NOTHING;
-- ==== 0003_first_admin_bootstrap.sql ====
-- One-time bootstrap latch for the first organization administrator.
-- The table starts empty. The CLI claims its singleton row inside one SQL statement;
-- failed account creation rolls the claim back with the statement.

CREATE TABLE IF NOT EXISTS v9.bootstrap_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  completed_at timestamptz,
  completed_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT
);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0003_first_admin_bootstrap.sql', 'sha256:initial-v9-first-admin-bootstrap')
ON CONFLICT (name) DO NOTHING;
-- ==== 0004_membership_interest_org_scope.sql ====
-- Scope public membership-interest submissions and review queues to an organization.
-- Existing records are assigned to the single seeded Srikandi Buana organization.

ALTER TABLE v9.membership_interests
  ADD COLUMN IF NOT EXISTS organization_id uuid;

UPDATE v9.membership_interests
SET organization_id = (
  SELECT id FROM v9.organizations
  WHERE slug = 'srikandi-buana'
  LIMIT 1
)
WHERE organization_id IS NULL;

ALTER TABLE v9.membership_interests
  ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE v9.membership_interests
  ADD CONSTRAINT membership_interests_organization_id_fkey
  FOREIGN KEY (organization_id)
  REFERENCES v9.organizations(id)
  ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS membership_interests_org_status_created_idx
  ON v9.membership_interests (organization_id, status, created_at DESC);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0004_membership_interest_org_scope.sql', 'sha256:initial-v9-membership-interest-org-scope')
ON CONFLICT (name) DO NOTHING;
-- ==== 0005_secretariat_letters.sql ====
-- Secretariat incoming/outgoing letter register.
-- "number" is the external letter number supplied or confirmed by Secretariat.
-- It is deliberately nullable: the app does not invent an official numbering policy.

CREATE SEQUENCE IF NOT EXISTS v9.secretariat_letter_reference_seq;

CREATE TABLE IF NOT EXISTS v9.secretariat_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'REG-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.secretariat_letter_reference_seq')::text, 6, '0')
  ),
  direction text NOT NULL CHECK (direction IN ('masuk', 'keluar')),
  number text,
  subject text NOT NULL,
  counterpart text NOT NULL,
  letter_date date NOT NULL,
  status text NOT NULL DEFAULT 'baru'
    CHECK (status IN ('baru', 'diproses', 'selesai')),
  assignee_label text NOT NULL,
  assigned_to_user_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(btrim(subject)) BETWEEN 3 AND 300),
  CHECK (length(btrim(counterpart)) BETWEEN 2 AND 200),
  CHECK (length(btrim(assignee_label)) BETWEEN 2 AND 120),
  CHECK (number IS NULL OR length(btrim(number)) BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_letters_org_direction_number_uq
  ON v9.secretariat_letters (organization_id, direction, number)
  WHERE number IS NOT NULL;

CREATE INDEX IF NOT EXISTS secretariat_letters_org_direction_date_idx
  ON v9.secretariat_letters (organization_id, direction, letter_date DESC);

CREATE INDEX IF NOT EXISTS secretariat_letters_org_status_idx
  ON v9.secretariat_letters (organization_id, status, created_at DESC);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0005_secretariat_letters.sql', 'sha256:initial-v9-secretariat-letters')
ON CONFLICT (name) DO NOTHING;
-- ==== 0006_secretariat_meetings_minutes_attendance.sql ====
-- Secretariat meetings, immutable minute revisions, decisions and attendance.
-- No demo meetings, minutes or attendance rows are seeded.

CREATE SEQUENCE IF NOT EXISTS v9.secretariat_meeting_reference_seq;

CREATE TABLE IF NOT EXISTS v9.secretariat_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'RPT-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.secretariat_meeting_reference_seq')::text, 6, '0')
  ),
  title text NOT NULL,
  meeting_type text NOT NULL
    CHECK (meeting_type IN ('pengurus', 'bidang', 'anggota')),
  meeting_date date NOT NULL,
  time_label text,
  location text,
  description text,
  unit_id uuid,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  open_to_public boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (unit_id, organization_id)
    REFERENCES v9.organization_units(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (time_label IS NULL OR length(btrim(time_label)) <= 80),
  CHECK (location IS NULL OR length(btrim(location)) <= 300),
  CHECK (description IS NULL OR length(btrim(description)) <= 4000),
  CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL)
  ),
  CHECK (
    (status = 'cancelled' AND cancelled_at IS NOT NULL)
    OR (status <> 'cancelled' AND cancelled_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS secretariat_meetings_org_date_idx
  ON v9.secretariat_meetings (organization_id, meeting_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS secretariat_meetings_org_status_date_idx
  ON v9.secretariat_meetings (organization_id, status, meeting_date);

CREATE TABLE IF NOT EXISTS v9.secretariat_minutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES v9.secretariat_meetings(id) ON DELETE RESTRICT,
  revision_no integer NOT NULL DEFAULT 1 CHECK (revision_no > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final')),
  opening_notes text,
  discussion_notes text,
  closing_notes text,
  prepared_by_label text,
  prepared_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  finalized_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, revision_no),
  CHECK (opening_notes IS NULL OR length(opening_notes) <= 10000),
  CHECK (discussion_notes IS NULL OR length(discussion_notes) <= 30000),
  CHECK (closing_notes IS NULL OR length(closing_notes) <= 10000),
  CHECK (prepared_by_label IS NULL OR length(btrim(prepared_by_label)) <= 160),
  CHECK (
    (status = 'final' AND finalized_by IS NOT NULL AND finalized_at IS NOT NULL)
    OR (status = 'draft' AND finalized_by IS NULL AND finalized_at IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_minutes_one_draft_per_meeting_uq
  ON v9.secretariat_minutes (meeting_id)
  WHERE status = 'draft';

CREATE INDEX IF NOT EXISTS secretariat_minutes_meeting_revision_idx
  ON v9.secretariat_minutes (meeting_id, revision_no DESC);

CREATE TABLE IF NOT EXISTS v9.secretariat_meeting_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  minutes_id uuid NOT NULL REFERENCES v9.secretariat_minutes(id) ON DELETE RESTRICT,
  order_no integer NOT NULL CHECK (order_no > 0),
  decision_text text NOT NULL,
  responsible_label text,
  due_date date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (minutes_id, order_no),
  CHECK (length(btrim(decision_text)) BETWEEN 3 AND 3000),
  CHECK (responsible_label IS NULL OR length(btrim(responsible_label)) <= 160)
);

CREATE INDEX IF NOT EXISTS secretariat_meeting_decisions_minutes_idx
  ON v9.secretariat_meeting_decisions (minutes_id, order_no);

CREATE TABLE IF NOT EXISTS v9.secretariat_meeting_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES v9.secretariat_meetings(id) ON DELETE RESTRICT,
  person_id uuid REFERENCES v9.people(id) ON DELETE RESTRICT,
  membership_id uuid REFERENCES v9.memberships(id) ON DELETE RESTRICT,
  display_name text NOT NULL,
  role_label text,
  attendance_status text NOT NULL DEFAULT 'hadir'
    CHECK (attendance_status IN ('hadir', 'izin', 'sakit', 'alpa')),
  attendance_note text,
  signature_recorded boolean NOT NULL DEFAULT false,
  recorded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(btrim(display_name)) BETWEEN 2 AND 160),
  CHECK (role_label IS NULL OR length(btrim(role_label)) <= 160),
  CHECK (attendance_note IS NULL OR length(attendance_note) <= 1000),
  CHECK (membership_id IS NULL OR person_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_meeting_attendance_person_uq
  ON v9.secretariat_meeting_attendance (meeting_id, person_id)
  WHERE person_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_meeting_attendance_guest_name_uq
  ON v9.secretariat_meeting_attendance (meeting_id, lower(btrim(display_name)))
  WHERE person_id IS NULL;

CREATE INDEX IF NOT EXISTS secretariat_meeting_attendance_meeting_status_idx
  ON v9.secretariat_meeting_attendance (meeting_id, attendance_status);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0006_secretariat_meetings_minutes_attendance.sql', 'sha256:initial-v9-secretariat-meetings-minutes-attendance')
ON CONFLICT (name) DO NOTHING;
-- ==== 0007_secretariat_attendance_upsert_key.sql ====
-- Give every attendee a stable per-meeting key:
-- person UUID for registered members, normalized name for external guests.

ALTER TABLE v9.secretariat_meeting_attendance
  ADD COLUMN IF NOT EXISTS attendee_key text
  GENERATED ALWAYS AS (
    CASE
      WHEN person_id IS NOT NULL THEN 'person:' || person_id::text
      ELSE 'guest:' || lower(btrim(display_name))
    END
  ) STORED;

DROP INDEX IF EXISTS v9.secretariat_meeting_attendance_person_uq;
DROP INDEX IF EXISTS v9.secretariat_meeting_attendance_guest_name_uq;

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_meeting_attendance_attendee_key_uq
  ON v9.secretariat_meeting_attendance (meeting_id, attendee_key);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0007_secretariat_attendance_upsert_key.sql', 'sha256:initial-v9-secretariat-attendance-upsert-key')
ON CONFLICT (name) DO NOTHING;
-- ==== 0008_secretariat_document_register_and_files.sql ====
-- Secretariat document register with revisioned file payloads.
-- Files are stored in the isolated V9 PostgreSQL schema; no demo documents are seeded.
-- Maximum file size is enforced at 3 MiB by both the application and database.

CREATE SEQUENCE IF NOT EXISTS v9.secretariat_document_reference_seq;

CREATE TABLE IF NOT EXISTS v9.secretariat_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'DOC-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.secretariat_document_reference_seq')::text, 6, '0')
  ),
  number text,
  title text NOT NULL,
  category text NOT NULL
    CHECK (category IN ('SK', 'Laporan', 'SOP', 'Surat', 'Notulen', 'Publikasi')),
  document_date date NOT NULL,
  owner_label text NOT NULL,
  visibility text NOT NULL DEFAULT 'internal'
    CHECK (visibility IN ('publik', 'internal', 'terbatas')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'final', 'arsip')),
  description text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  finalized_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  finalized_at timestamptz,
  archived_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (number IS NULL OR length(btrim(number)) BETWEEN 1 AND 100),
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (length(btrim(owner_label)) BETWEEN 2 AND 160),
  CHECK (description IS NULL OR length(description) <= 4000),
  CHECK (
    (status = 'draft' AND archived_at IS NULL)
    OR (status = 'final' AND finalized_by IS NOT NULL AND finalized_at IS NOT NULL AND archived_at IS NULL)
    OR (status = 'arsip' AND archived_by IS NOT NULL AND archived_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS secretariat_documents_org_number_uq
  ON v9.secretariat_documents (organization_id, number)
  WHERE number IS NOT NULL;

CREATE INDEX IF NOT EXISTS secretariat_documents_org_status_date_idx
  ON v9.secretariat_documents (organization_id, status, document_date DESC);

CREATE INDEX IF NOT EXISTS secretariat_documents_org_visibility_status_idx
  ON v9.secretariat_documents (organization_id, visibility, status);

CREATE TABLE IF NOT EXISTS v9.secretariat_document_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES v9.secretariat_documents(id) ON DELETE RESTRICT,
  revision_no integer NOT NULL CHECK (revision_no > 0),
  file_name text NOT NULL,
  mime_type text NOT NULL
    CHECK (mime_type IN (
      'application/pdf',
      'image/jpeg',
      'image/png',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    )),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 3145728),
  sha256 char(64) NOT NULL,
  file_data bytea NOT NULL,
  uploaded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, revision_no),
  CHECK (length(btrim(file_name)) BETWEEN 1 AND 180),
  CHECK (sha256 ~ '^[a-f0-9]{64}$')
);

CREATE INDEX IF NOT EXISTS secretariat_document_files_latest_idx
  ON v9.secretariat_document_files (document_id, revision_no DESC);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0008_secretariat_document_register_and_files.sql', 'sha256:initial-v9-secretariat-document-register-files')
ON CONFLICT (name) DO NOTHING;
-- ==== 0009_field_applications_operational_core.sql ====
-- Shared operational core for the four official V9 field applications.
-- No demo workplans, programs, activities, indicators or tasks are seeded.
-- Every record is bound to the organization's approved field application.

ALTER TABLE v9.field_applications
  ADD CONSTRAINT field_applications_key_org_uq UNIQUE (field_key, organization_id);

CREATE SEQUENCE IF NOT EXISTS v9.field_workplan_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.field_program_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.field_activity_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.field_task_reference_seq;

CREATE TABLE IF NOT EXISTS v9.field_workplans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'RKT-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.field_workplan_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  objective text,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','active','completed','cancelled')),
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (objective IS NULL OR length(objective) <= 5000),
  CHECK (period_end >= period_start),
  CHECK (
    (status IN ('approved','active','completed') AND approved_at IS NOT NULL AND approved_by IS NOT NULL)
    OR (status IN ('draft','submitted','cancelled'))
  )
);

CREATE INDEX IF NOT EXISTS field_workplans_org_field_period_idx
  ON v9.field_workplans (organization_id, field_key, period_start DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS field_workplans_org_status_idx
  ON v9.field_workplans (organization_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.field_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  workplan_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'PRG-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.field_program_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  objective text,
  period_start date,
  period_end date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','planned','active','completed','paused','cancelled')),
  budget_request numeric(18,2),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (workplan_id, organization_id, field_key)
    REFERENCES v9.field_workplans(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (objective IS NULL OR length(objective) <= 5000),
  CHECK (
    period_start IS NULL OR period_end IS NULL OR period_end >= period_start
  ),
  CHECK (budget_request IS NULL OR budget_request >= 0)
);

CREATE INDEX IF NOT EXISTS field_programs_org_field_status_idx
  ON v9.field_programs (organization_id, field_key, status, created_at DESC);
CREATE INDEX IF NOT EXISTS field_programs_workplan_idx
  ON v9.field_programs (workplan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.field_program_indicators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  program_id uuid NOT NULL,
  indicator_label text NOT NULL,
  target_value numeric(18,4),
  actual_value numeric(18,4),
  unit_label text,
  note text,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (program_id, organization_id, field_key)
    REFERENCES v9.field_programs(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(indicator_label)) BETWEEN 2 AND 240),
  CHECK (target_value IS NULL OR target_value >= 0),
  CHECK (actual_value IS NULL OR actual_value >= 0),
  CHECK (unit_label IS NULL OR length(btrim(unit_label)) <= 60),
  CHECK (note IS NULL OR length(note) <= 1000)
);

CREATE INDEX IF NOT EXISTS field_program_indicators_program_idx
  ON v9.field_program_indicators (program_id, sort_order);

CREATE TABLE IF NOT EXISTS v9.field_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  program_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'KGT-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.field_activity_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  activity_date date NOT NULL,
  start_time time,
  end_time time,
  location text,
  description text,
  responsible_label text,
  responsible_user_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','in_progress','completed','cancelled')),
  open_to_public boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (program_id, organization_id, field_key)
    REFERENCES v9.field_programs(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (location IS NULL OR length(btrim(location)) <= 300),
  CHECK (description IS NULL OR length(description) <= 5000),
  CHECK (responsible_label IS NULL OR length(btrim(responsible_label)) <= 160),
  CHECK (end_time IS NULL OR start_time IS NULL OR end_time > start_time),
  CHECK ((status='completed' AND completed_at IS NOT NULL) OR (status<>'completed' AND completed_at IS NULL)),
  CHECK ((status='cancelled' AND cancelled_at IS NOT NULL) OR (status<>'cancelled' AND cancelled_at IS NULL))
);

CREATE INDEX IF NOT EXISTS field_activities_org_field_date_idx
  ON v9.field_activities (organization_id, field_key, activity_date DESC);
CREATE INDEX IF NOT EXISTS field_activities_org_field_status_idx
  ON v9.field_activities (organization_id, field_key, status, activity_date);

CREATE TABLE IF NOT EXISTS v9.field_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  program_id uuid,
  activity_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'TSK-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.field_task_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  description text,
  assignee_label text,
  assigned_to_user_id uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  due_date date,
  priority text NOT NULL DEFAULT 'sedang'
    CHECK (priority IN ('tinggi','sedang','rendah')),
  status text NOT NULL DEFAULT 'belum'
    CHECK (status IN ('belum','proses','selesai','dibatalkan')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (program_id, organization_id, field_key)
    REFERENCES v9.field_programs(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (activity_id, organization_id, field_key)
    REFERENCES v9.field_activities(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (description IS NULL OR length(description) <= 5000),
  CHECK (assignee_label IS NULL OR length(btrim(assignee_label)) <= 160),
  CHECK ((status='selesai' AND completed_at IS NOT NULL) OR (status<>'selesai' AND completed_at IS NULL))
);

CREATE INDEX IF NOT EXISTS field_tasks_org_field_status_due_idx
  ON v9.field_tasks (organization_id, field_key, status, due_date);
CREATE INDEX IF NOT EXISTS field_tasks_assignee_status_idx
  ON v9.field_tasks (assigned_to_user_id, status, due_date);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0009_field_applications_operational_core.sql', 'sha256:initial-v9-field-applications-operational-core')
ON CONFLICT (name) DO NOTHING;
-- ==== 0010_field_team_assignments.sql ====
-- Formal field team assignments are distinct from membership in a field unit.
-- Proposals do not activate system roles; organization leadership approves appointments.

CREATE TABLE IF NOT EXISTS v9.field_team_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL,
  membership_id uuid NOT NULL,
  role_label text NOT NULL,
  scope_label text,
  appointment_reference text,
  appointed_on date,
  valid_from date NOT NULL,
  valid_until date,
  status text NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed','active','ended','cancelled')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  approved_at timestamptz,
  ended_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(role_label)) BETWEEN 2 AND 160),
  CHECK (scope_label IS NULL OR length(btrim(scope_label)) <= 300),
  CHECK (appointment_reference IS NULL OR length(btrim(appointment_reference)) <= 100),
  CHECK (valid_until IS NULL OR valid_until >= valid_from),
  CHECK (
    (status = 'active' AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    OR (status <> 'active' AND approved_by IS NULL AND approved_at IS NULL)
  ),
  CHECK (
    (status = 'ended' AND ended_by IS NOT NULL AND ended_at IS NOT NULL)
    OR (status <> 'ended' AND ended_by IS NULL AND ended_at IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS field_team_assignments_open_membership_uq
  ON v9.field_team_assignments (organization_id, field_key, membership_id)
  WHERE status IN ('proposed','active');

CREATE INDEX IF NOT EXISTS field_team_assignments_scope_status_idx
  ON v9.field_team_assignments (organization_id, field_key, status, valid_from DESC);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0010_field_team_assignments.sql', 'sha256:initial-v9-field-team-assignments')
ON CONFLICT (name) DO NOTHING;
-- ==== 0011_agriculture_production_records.sql ====
-- Agriculture & Production field records for land plots, cultivation cycles,
-- field visits, and harvest entries. No sample plot or harvest data is seeded.

CREATE TABLE IF NOT EXISTS v9.agriculture_plots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pertanian' CHECK (field_key = 'pertanian'),
  plot_code text NOT NULL,
  owner_membership_id uuid,
  owner_label text NOT NULL,
  hamlet text,
  village text NOT NULL,
  commodity text NOT NULL,
  land_use text,
  area_ha numeric(12,4) NOT NULL,
  location_note text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','paused','archived')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (organization_id, field_key, plot_code),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (owner_membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(plot_code)) BETWEEN 2 AND 60),
  CHECK (length(btrim(owner_label)) BETWEEN 2 AND 160),
  CHECK (length(btrim(village)) BETWEEN 2 AND 120),
  CHECK (hamlet IS NULL OR length(btrim(hamlet)) <= 120),
  CHECK (length(btrim(commodity)) BETWEEN 2 AND 120),
  CHECK (land_use IS NULL OR length(btrim(land_use)) <= 120),
  CHECK (area_ha > 0 AND area_ha <= 100000),
  CHECK (location_note IS NULL OR length(location_note) <= 1000)
);

CREATE INDEX IF NOT EXISTS agriculture_plots_org_status_idx
  ON v9.agriculture_plots (organization_id, status, village, created_at DESC);

CREATE INDEX IF NOT EXISTS agriculture_plots_owner_idx
  ON v9.agriculture_plots (owner_membership_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.agriculture_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pertanian' CHECK (field_key = 'pertanian'),
  plot_id uuid NOT NULL,
  crop_name text NOT NULL,
  variety text,
  season_label text,
  planting_date date,
  planned_harvest_date date,
  harvested_on date,
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','planted','growing','harvested','cancelled')),
  notes text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key, plot_id),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (plot_id, organization_id, field_key)
    REFERENCES v9.agriculture_plots(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(crop_name)) BETWEEN 2 AND 120),
  CHECK (variety IS NULL OR length(btrim(variety)) <= 120),
  CHECK (season_label IS NULL OR length(btrim(season_label)) <= 100),
  CHECK (notes IS NULL OR length(notes) <= 3000),
  CHECK (planned_harvest_date IS NULL OR planting_date IS NULL OR planned_harvest_date >= planting_date),
  CHECK (harvested_on IS NULL OR planting_date IS NULL OR harvested_on >= planting_date),
  CHECK (
    (status = 'harvested' AND harvested_on IS NOT NULL)
    OR (status <> 'harvested' AND harvested_on IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS agriculture_cycles_plot_status_idx
  ON v9.agriculture_cycles (plot_id, status, planting_date DESC);

CREATE INDEX IF NOT EXISTS agriculture_cycles_org_status_idx
  ON v9.agriculture_cycles (organization_id, status, planned_harvest_date);

CREATE TABLE IF NOT EXISTS v9.agriculture_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pertanian' CHECK (field_key = 'pertanian'),
  plot_id uuid NOT NULL,
  cycle_id uuid,
  visit_date date NOT NULL,
  visit_type text NOT NULL
    CHECK (visit_type IN ('monitoring','budidaya','hama_penyakit','sarana','panen','lainnya')),
  observer_label text NOT NULL,
  findings text,
  recommendations text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plot_id, organization_id, field_key)
    REFERENCES v9.agriculture_plots(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (cycle_id, organization_id, field_key, plot_id)
    REFERENCES v9.agriculture_cycles(id, organization_id, field_key, plot_id) ON DELETE RESTRICT,
  CHECK (length(btrim(observer_label)) BETWEEN 2 AND 160),
  CHECK (findings IS NULL OR length(findings) <= 5000),
  CHECK (recommendations IS NULL OR length(recommendations) <= 3000)
);

CREATE INDEX IF NOT EXISTS agriculture_visits_plot_date_idx
  ON v9.agriculture_visits (plot_id, visit_date DESC);

CREATE INDEX IF NOT EXISTS agriculture_visits_org_date_idx
  ON v9.agriculture_visits (organization_id, visit_date DESC);

CREATE TABLE IF NOT EXISTS v9.agriculture_harvests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pertanian' CHECK (field_key = 'pertanian'),
  plot_id uuid NOT NULL,
  cycle_id uuid NOT NULL,
  harvest_date date NOT NULL,
  commodity text NOT NULL,
  weight_kg numeric(14,3) NOT NULL,
  quality_grade text,
  moisture_percent numeric(5,2),
  recorded_by_label text NOT NULL,
  note text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plot_id, organization_id, field_key)
    REFERENCES v9.agriculture_plots(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (cycle_id, organization_id, field_key, plot_id)
    REFERENCES v9.agriculture_cycles(id, organization_id, field_key, plot_id) ON DELETE RESTRICT,
  CHECK (length(btrim(commodity)) BETWEEN 2 AND 120),
  CHECK (weight_kg > 0 AND weight_kg <= 100000000),
  CHECK (quality_grade IS NULL OR length(btrim(quality_grade)) <= 60),
  CHECK (moisture_percent IS NULL OR moisture_percent BETWEEN 0 AND 100),
  CHECK (length(btrim(recorded_by_label)) BETWEEN 2 AND 160),
  CHECK (note IS NULL OR length(note) <= 3000)
);

CREATE INDEX IF NOT EXISTS agriculture_harvests_plot_date_idx
  ON v9.agriculture_harvests (plot_id, harvest_date DESC);

CREATE INDEX IF NOT EXISTS agriculture_harvests_org_date_idx
  ON v9.agriculture_harvests (organization_id, harvest_date DESC);

CREATE INDEX IF NOT EXISTS agriculture_harvests_cycle_idx
  ON v9.agriculture_harvests (cycle_id, harvest_date DESC);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0011_agriculture_production_records.sql', 'sha256:initial-v9-agriculture-production-records')
ON CONFLICT (name) DO NOTHING;
