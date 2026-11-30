-- v9chunk:2
-- ==== 0012_training_empowerment_operations.sql ====
-- Training and empowerment operations: sessions, participants, attendance,
-- assessment results and controlled certificate records. No sample data is seeded.

CREATE SEQUENCE IF NOT EXISTS v9.training_session_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.training_certificate_reference_seq;

CREATE TABLE IF NOT EXISTS v9.training_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pelatihan' CHECK (field_key = 'pelatihan'),
  program_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'LAT-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.training_session_reference_seq')::text, 6, '0')
  ),
  title text NOT NULL,
  topic text,
  session_date date NOT NULL,
  start_time time,
  end_time time,
  location text,
  trainer_label text,
  max_participants integer,
  description text,
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned','registration_open','in_progress','completed','cancelled')),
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
  CHECK (topic IS NULL OR length(btrim(topic)) <= 240),
  CHECK (end_time IS NULL OR start_time IS NULL OR end_time > start_time),
  CHECK (location IS NULL OR length(btrim(location)) <= 300),
  CHECK (trainer_label IS NULL OR length(btrim(trainer_label)) <= 160),
  CHECK (max_participants IS NULL OR max_participants BETWEEN 1 AND 50000),
  CHECK (description IS NULL OR length(description) <= 5000),
  CHECK ((status='completed' AND completed_at IS NOT NULL) OR (status<>'completed' AND completed_at IS NULL)),
  CHECK ((status='cancelled' AND cancelled_at IS NOT NULL) OR (status<>'cancelled' AND cancelled_at IS NULL))
);

CREATE INDEX IF NOT EXISTS training_sessions_org_date_idx
  ON v9.training_sessions (organization_id, session_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS training_sessions_org_status_date_idx
  ON v9.training_sessions (organization_id, status, session_date);

CREATE TABLE IF NOT EXISTS v9.training_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pelatihan' CHECK (field_key = 'pelatihan'),
  session_id uuid NOT NULL,
  membership_id uuid,
  participant_name text NOT NULL,
  affiliation_label text,
  registration_status text NOT NULL DEFAULT 'registered'
    CHECK (registration_status IN ('registered','confirmed','waitlisted','cancelled')),
  attendance_status text NOT NULL DEFAULT 'not_marked'
    CHECK (attendance_status IN ('not_marked','hadir','izin','sakit','alpa')),
  registered_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  attendance_recorded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  attendance_recorded_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (session_id, organization_id, field_key)
    REFERENCES v9.training_sessions(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(participant_name)) BETWEEN 2 AND 160),
  CHECK (affiliation_label IS NULL OR length(btrim(affiliation_label)) <= 160),
  CHECK (note IS NULL OR length(note) <= 1000),
  CHECK (
    (attendance_status='not_marked' AND attendance_recorded_at IS NULL)
    OR (attendance_status<>'not_marked' AND attendance_recorded_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS training_enrollments_member_session_uq
  ON v9.training_enrollments (session_id, membership_id)
  WHERE membership_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS training_enrollments_guest_session_uq
  ON v9.training_enrollments (session_id, lower(btrim(participant_name)))
  WHERE membership_id IS NULL;

CREATE INDEX IF NOT EXISTS training_enrollments_session_status_idx
  ON v9.training_enrollments (session_id, registration_status, attendance_status);

CREATE INDEX IF NOT EXISTS training_enrollments_org_member_idx
  ON v9.training_enrollments (organization_id, membership_id, registered_at DESC);

CREATE TABLE IF NOT EXISTS v9.training_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pelatihan' CHECK (field_key = 'pelatihan'),
  enrollment_id uuid NOT NULL,
  assessment_type text NOT NULL CHECK (assessment_type IN ('pre','post')),
  score numeric(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  assessment_note text,
  assessed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  assessed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, assessment_type),
  FOREIGN KEY (enrollment_id, organization_id, field_key)
    REFERENCES v9.training_enrollments(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (assessment_note IS NULL OR length(assessment_note) <= 2000)
);

CREATE INDEX IF NOT EXISTS training_assessments_org_type_idx
  ON v9.training_assessments (organization_id, assessment_type, assessed_at DESC);

CREATE TABLE IF NOT EXISTS v9.training_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'pelatihan' CHECK (field_key = 'pelatihan'),
  enrollment_id uuid NOT NULL,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'SRT-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.training_certificate_reference_seq')::text, 6, '0')
  ),
  issue_date date NOT NULL,
  issuer_label text NOT NULL,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','revoked')),
  issued_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revocation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id),
  FOREIGN KEY (enrollment_id, organization_id, field_key)
    REFERENCES v9.training_enrollments(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(issuer_label)) BETWEEN 2 AND 160),
  CHECK (revocation_note IS NULL OR length(revocation_note) <= 1000),
  CHECK ((status='revoked' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL) OR (status='issued' AND revoked_by IS NULL AND revoked_at IS NULL))
);

CREATE INDEX IF NOT EXISTS training_certificates_org_issue_date_idx
  ON v9.training_certificates (organization_id, issue_date DESC, status);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0012_training_empowerment_operations.sql', 'sha256:initial-v9-training-empowerment-operations')
ON CONFLICT (name) DO NOTHING;
-- ==== 0013_training_capacity_counter.sql ====
-- Keep enrollment capacity atomic under concurrent registrations.
ALTER TABLE v9.training_sessions
  ADD COLUMN IF NOT EXISTS registered_count integer NOT NULL DEFAULT 0;

ALTER TABLE v9.training_sessions
  ADD CONSTRAINT training_sessions_registered_count_check
  CHECK (registered_count >= 0);

UPDATE v9.training_sessions AS session
SET registered_count = (
  SELECT count(*)::int
  FROM v9.training_enrollments AS enrollment
  WHERE enrollment.session_id = session.id
    AND enrollment.registration_status IN ('registered','confirmed')
);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0013_training_capacity_counter.sql', 'sha256:initial-v9-training-capacity-counter')
ON CONFLICT (name) DO NOTHING;
-- ==== 0014_business_partnerships_crm.sql ====
-- Business & Partnerships domain: partner register, market/cooperation
-- opportunities, agreements, and traceable milestones. No demo partners or deals.

CREATE SEQUENCE IF NOT EXISTS v9.business_partner_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_opportunity_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_agreement_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_milestone_reference_seq;

CREATE TABLE IF NOT EXISTS v9.business_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'MIT-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_partner_reference_seq')::text,6,'0')
  ),
  partner_name text NOT NULL,
  partner_type text NOT NULL
    CHECK (partner_type IN ('pemerintah','ngo','swasta','koperasi','akademik','komunitas','perorangan','lainnya')),
  status text NOT NULL DEFAULT 'prospect'
    CHECK (status IN ('prospect','active','inactive','ended')),
  contact_name text,
  contact_role text,
  phone text,
  email text,
  website text,
  address text,
  relationship_summary text,
  source_label text,
  owner_label text,
  since_date date,
  next_review_date date,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(partner_name)) BETWEEN 2 AND 240),
  CHECK (contact_name IS NULL OR length(btrim(contact_name)) <= 160),
  CHECK (contact_role IS NULL OR length(btrim(contact_role)) <= 160),
  CHECK (phone IS NULL OR length(btrim(phone)) <= 60),
  CHECK (email IS NULL OR length(btrim(email)) <= 254),
  CHECK (website IS NULL OR length(btrim(website)) <= 500),
  CHECK (address IS NULL OR length(btrim(address)) <= 1000),
  CHECK (relationship_summary IS NULL OR length(relationship_summary) <= 5000),
  CHECK (source_label IS NULL OR length(btrim(source_label)) <= 160),
  CHECK (owner_label IS NULL OR length(btrim(owner_label)) <= 160),
  CHECK (next_review_date IS NULL OR since_date IS NULL OR next_review_date >= since_date)
);

CREATE INDEX IF NOT EXISTS business_partners_org_status_idx
  ON v9.business_partners (organization_id, status, partner_name);

CREATE INDEX IF NOT EXISTS business_partners_org_type_idx
  ON v9.business_partners (organization_id, partner_type, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.business_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  partner_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'PLG-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_opportunity_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  opportunity_type text NOT NULL
    CHECK (opportunity_type IN ('akses_pasar','pengadaan','hibah','pelatihan','riset','program','lainnya')),
  stage text NOT NULL DEFAULT 'lead'
    CHECK (stage IN ('lead','qualified','proposal','negotiation','won','lost','on_hold')),
  estimated_value numeric(18,2),
  currency_code char(3) NOT NULL DEFAULT 'IDR',
  expected_decision_date date,
  next_action text,
  next_action_date date,
  owner_label text,
  description text,
  outcome_note text,
  won_at timestamptz,
  lost_at timestamptz,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (id, partner_id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (partner_id, organization_id, field_key)
    REFERENCES v9.business_partners(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (estimated_value IS NULL OR estimated_value >= 0),
  CHECK (currency_code ~ '^[A-Z]{3}$'),
  CHECK (next_action IS NULL OR length(next_action) <= 1000),
  CHECK (owner_label IS NULL OR length(btrim(owner_label)) <= 160),
  CHECK (description IS NULL OR length(description) <= 5000),
  CHECK (outcome_note IS NULL OR length(outcome_note) <= 3000),
  CHECK ((stage='won' AND won_at IS NOT NULL) OR (stage<>'won' AND won_at IS NULL)),
  CHECK ((stage='lost' AND lost_at IS NOT NULL) OR (stage<>'lost' AND lost_at IS NULL))
);

CREATE INDEX IF NOT EXISTS business_opportunities_org_stage_idx
  ON v9.business_opportunities (organization_id, stage, created_at DESC);

CREATE INDEX IF NOT EXISTS business_opportunities_partner_idx
  ON v9.business_opportunities (partner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS business_opportunities_next_action_idx
  ON v9.business_opportunities (organization_id, next_action_date)
  WHERE stage NOT IN ('won','lost','on_hold');

CREATE TABLE IF NOT EXISTS v9.business_agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  partner_id uuid NOT NULL,
  opportunity_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'KSM-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_agreement_reference_seq')::text,6,'0')
  ),
  external_reference text,
  agreement_type text NOT NULL
    CHECK (agreement_type IN ('mou','pks','kontrak','loi','nota_kesepahaman','lainnya')),
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','signed','active','expired','terminated')),
  start_date date,
  end_date date,
  signatory_label text,
  responsible_label text,
  notes text,
  approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (id, partner_id, organization_id, field_key),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (partner_id, organization_id, field_key)
    REFERENCES v9.business_partners(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (opportunity_id, partner_id, organization_id, field_key)
    REFERENCES v9.business_opportunities(id, partner_id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (external_reference IS NULL OR length(btrim(external_reference)) <= 120),
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date),
  CHECK (signatory_label IS NULL OR length(btrim(signatory_label)) <= 160),
  CHECK (responsible_label IS NULL OR length(btrim(responsible_label)) <= 160),
  CHECK (notes IS NULL OR length(notes) <= 5000),
  CHECK (
    (status IN ('signed','active','expired') AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    OR (status IN ('draft','review','terminated'))
  )
);

CREATE INDEX IF NOT EXISTS business_agreements_org_status_idx
  ON v9.business_agreements (organization_id, status, start_date DESC);

CREATE INDEX IF NOT EXISTS business_agreements_partner_idx
  ON v9.business_agreements (partner_id, start_date DESC);

CREATE TABLE IF NOT EXISTS v9.business_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  partner_id uuid NOT NULL,
  opportunity_id uuid,
  agreement_id uuid,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'MLS-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_milestone_reference_seq')::text,6,'0')
  ),
  title text NOT NULL,
  due_date date,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_progress','completed','blocked','cancelled')),
  completion_note text,
  completed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (partner_id, organization_id, field_key)
    REFERENCES v9.business_partners(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (opportunity_id, partner_id, organization_id, field_key)
    REFERENCES v9.business_opportunities(id, partner_id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (agreement_id, partner_id, organization_id, field_key)
    REFERENCES v9.business_agreements(id, partner_id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK ((opportunity_id IS NOT NULL) <> (agreement_id IS NOT NULL)),
  CHECK (length(btrim(title)) BETWEEN 3 AND 300),
  CHECK (completion_note IS NULL OR length(completion_note) <= 3000),
  CHECK ((status='completed' AND completed_at IS NOT NULL AND completed_by IS NOT NULL)
    OR (status<>'completed' AND completed_at IS NULL AND completed_by IS NULL))
);

CREATE INDEX IF NOT EXISTS business_milestones_org_status_due_idx
  ON v9.business_milestones (organization_id, status, due_date);

CREATE INDEX IF NOT EXISTS business_milestones_partner_idx
  ON v9.business_milestones (partner_id, due_date);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0014_business_partnerships_crm.sql', 'sha256:initial-v9-business-partnerships-crm')
ON CONFLICT (name) DO NOTHING;
-- ==== 0015_business_catalog_inventory.sql ====
-- Business catalog and inventory: products, warehouses, stock balances,
-- and append-only inventory movements. No product, warehouse, or stock is seeded.

CREATE SEQUENCE IF NOT EXISTS v9.business_product_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_warehouse_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_stock_movement_reference_seq;

CREATE TABLE IF NOT EXISTS v9.business_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'PRD-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_product_reference_seq')::text,6,'0')
  ),
  sku text NOT NULL,
  slug text NOT NULL,
  product_name text NOT NULL,
  category_label text,
  product_kind text NOT NULL DEFAULT 'physical'
    CHECK (product_kind IN ('physical','service')),
  unit_label text NOT NULL,
  selling_price numeric(18,2) NOT NULL DEFAULT 0,
  cost_estimate numeric(18,2),
  description text,
  producer_label text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','active','inactive','archived')),
  publication_status text NOT NULL DEFAULT 'private'
    CHECK (publication_status IN ('private','published','hidden')),
  track_stock boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  published_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (organization_id, sku),
  UNIQUE (organization_id, slug),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(sku)) BETWEEN 2 AND 80),
  CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND length(slug) <= 180),
  CHECK (length(btrim(product_name)) BETWEEN 2 AND 240),
  CHECK (category_label IS NULL OR length(btrim(category_label)) <= 120),
  CHECK (length(btrim(unit_label)) BETWEEN 1 AND 80),
  CHECK (selling_price >= 0),
  CHECK (cost_estimate IS NULL OR cost_estimate >= 0),
  CHECK (description IS NULL OR length(description) <= 5000),
  CHECK (producer_label IS NULL OR length(btrim(producer_label)) <= 160),
  CHECK (product_kind = 'physical' OR track_stock = false),
  CHECK (
    (publication_status = 'published' AND published_by IS NOT NULL AND published_at IS NOT NULL AND status = 'active')
    OR (publication_status <> 'published' AND published_at IS NULL AND published_by IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS business_products_org_status_idx
  ON v9.business_products (organization_id, status, product_name);

CREATE INDEX IF NOT EXISTS business_products_public_idx
  ON v9.business_products (organization_id, publication_status, product_name)
  WHERE publication_status = 'published' AND status = 'active';

CREATE TABLE IF NOT EXISTS v9.business_warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'GDG-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_warehouse_reference_seq')::text,6,'0')
  ),
  warehouse_code text NOT NULL,
  warehouse_name text NOT NULL,
  location_note text,
  responsible_label text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','inactive','archived')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  UNIQUE (organization_id, warehouse_code),
  FOREIGN KEY (field_key, organization_id)
    REFERENCES v9.field_applications(field_key, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(warehouse_code)) BETWEEN 2 AND 60),
  CHECK (length(btrim(warehouse_name)) BETWEEN 2 AND 180),
  CHECK (location_note IS NULL OR length(location_note) <= 1000),
  CHECK (responsible_label IS NULL OR length(btrim(responsible_label)) <= 160)
);

CREATE INDEX IF NOT EXISTS business_warehouses_org_status_idx
  ON v9.business_warehouses (organization_id, status, warehouse_name);

CREATE TABLE IF NOT EXISTS v9.business_product_stock (
  product_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  on_hand numeric(14,3) NOT NULL DEFAULT 0,
  reserved numeric(14,3) NOT NULL DEFAULT 0,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (product_id, warehouse_id),
  FOREIGN KEY (product_id, organization_id, field_key)
    REFERENCES v9.business_products(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (warehouse_id, organization_id, field_key)
    REFERENCES v9.business_warehouses(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (on_hand >= 0),
  CHECK (reserved >= 0),
  CHECK (reserved <= on_hand)
);

CREATE INDEX IF NOT EXISTS business_product_stock_org_idx
  ON v9.business_product_stock (organization_id, field_key, warehouse_id);

CREATE TABLE IF NOT EXISTS v9.business_inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'STK-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_stock_movement_reference_seq')::text,6,'0')
  ),
  product_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  movement_type text NOT NULL
    CHECK (movement_type IN ('receipt','adjustment_in','adjustment_out','return_in')),
  quantity numeric(14,3) NOT NULL,
  on_hand_before numeric(14,3) NOT NULL,
  on_hand_delta numeric(14,3) NOT NULL,
  on_hand_after numeric(14,3) NOT NULL,
  source_reference text,
  note text,
  recorded_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (product_id, organization_id, field_key)
    REFERENCES v9.business_products(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (warehouse_id, organization_id, field_key)
    REFERENCES v9.business_warehouses(id, organization_id, field_key) ON DELETE RESTRICT,
  CHECK (quantity > 0),
  CHECK (on_hand_before >= 0),
  CHECK (on_hand_after >= 0),
  CHECK (on_hand_delta <> 0),
  CHECK (on_hand_before + on_hand_delta = on_hand_after),
  CHECK (
    (movement_type IN ('receipt','adjustment_in','return_in') AND on_hand_delta = quantity)
    OR (movement_type = 'adjustment_out' AND on_hand_delta = -quantity)
  ),
  CHECK (source_reference IS NULL OR length(btrim(source_reference)) <= 120),
  CHECK (note IS NULL OR length(note) <= 3000)
);

CREATE INDEX IF NOT EXISTS business_inventory_movements_org_date_idx
  ON v9.business_inventory_movements (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS business_inventory_movements_product_idx
  ON v9.business_inventory_movements (product_id, warehouse_id, created_at DESC);

CREATE OR REPLACE FUNCTION v9.prevent_business_inventory_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Inventory movements are immutable. Record a correcting movement instead.';
END;
$$;

DROP TRIGGER IF EXISTS business_inventory_movements_immutable
  ON v9.business_inventory_movements;

CREATE TRIGGER business_inventory_movements_immutable
BEFORE UPDATE OR DELETE ON v9.business_inventory_movements
FOR EACH ROW EXECUTE FUNCTION v9.prevent_business_inventory_movement_mutation();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0015_business_catalog_inventory.sql', 'sha256:initial-v9-business-catalog-inventory')
ON CONFLICT (name) DO NOTHING;
-- ==== 0016_business_sales_orders.sql ====
-- Operational sales orders: customer register, order headers, and immutable order snapshots.
-- Reservation and fulfillment are transactional and remain separate from accounting.

CREATE SEQUENCE IF NOT EXISTS v9.business_customer_reference_seq;
CREATE SEQUENCE IF NOT EXISTS v9.business_order_reference_seq;

CREATE TABLE IF NOT EXISTS v9.business_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK(field_key='usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'PLG-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_customer_reference_seq')::text,6,'0')
  ),
  customer_type text NOT NULL DEFAULT 'individual'
    CHECK(customer_type IN ('individual','business','cooperative','government','ngo','other')),
  customer_name text NOT NULL,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,organization_id,field_key),
  FOREIGN KEY(field_key,organization_id)
    REFERENCES v9.field_applications(field_key,organization_id) ON DELETE RESTRICT,
  CHECK(length(btrim(customer_name)) BETWEEN 2 AND 240),
  CHECK(contact_name IS NULL OR length(btrim(contact_name))<=160),
  CHECK(phone IS NULL OR length(btrim(phone))<=60),
  CHECK(email IS NULL OR length(btrim(email))<=254),
  CHECK(address IS NULL OR length(address)<=1000),
  CHECK(notes IS NULL OR length(notes)<=3000)
);

CREATE INDEX IF NOT EXISTS business_customers_org_status_idx
  ON v9.business_customers(organization_id,status,customer_name);

CREATE TABLE IF NOT EXISTS v9.business_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK(field_key='usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'ORD-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.business_order_reference_seq')::text,6,'0')
  ),
  customer_id uuid NOT NULL,
  customer_name_snapshot text NOT NULL,
  customer_contact_snapshot text,
  customer_phone_snapshot text,
  customer_email_snapshot text,
  warehouse_id uuid,
  order_channel text NOT NULL DEFAULT 'internal'
    CHECK(order_channel IN ('internal','whatsapp','mitra','website','pos')),
  order_date date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','confirmed','processing','ready','fulfilled','cancelled')),
  currency_code char(3) NOT NULL DEFAULT 'IDR',
  subtotal numeric(18,2) NOT NULL DEFAULT 0,
  delivery_fee numeric(18,2) NOT NULL DEFAULT 0,
  total_amount numeric(18,2) NOT NULL DEFAULT 0,
  delivery_note text,
  customer_note text,
  internal_note text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  confirmed_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  confirmed_at timestamptz,
  fulfilled_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  fulfilled_at timestamptz,
  cancelled_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,organization_id,field_key),
  FOREIGN KEY(field_key,organization_id)
    REFERENCES v9.field_applications(field_key,organization_id) ON DELETE RESTRICT,
  FOREIGN KEY(customer_id,organization_id,field_key)
    REFERENCES v9.business_customers(id,organization_id,field_key) ON DELETE RESTRICT,
  FOREIGN KEY(warehouse_id,organization_id,field_key)
    REFERENCES v9.business_warehouses(id,organization_id,field_key) ON DELETE RESTRICT,
  CHECK(length(btrim(customer_name_snapshot)) BETWEEN 2 AND 240),
  CHECK(customer_contact_snapshot IS NULL OR length(btrim(customer_contact_snapshot))<=160),
  CHECK(customer_phone_snapshot IS NULL OR length(btrim(customer_phone_snapshot))<=60),
  CHECK(customer_email_snapshot IS NULL OR length(btrim(customer_email_snapshot))<=254),
  CHECK(currency_code ~ '^[A-Z]{3}$'),
  CHECK(subtotal>=0 AND delivery_fee>=0 AND total_amount>=0),
  CHECK(total_amount=subtotal+delivery_fee),
  CHECK(delivery_note IS NULL OR length(delivery_note)<=1000),
  CHECK(customer_note IS NULL OR length(customer_note)<=3000),
  CHECK(internal_note IS NULL OR length(internal_note)<=3000),
  CHECK((status IN ('confirmed','processing','ready','fulfilled') AND confirmed_at IS NOT NULL AND confirmed_by IS NOT NULL)
    OR (status IN ('draft','cancelled'))),
  CHECK((status='fulfilled' AND fulfilled_at IS NOT NULL AND fulfilled_by IS NOT NULL)
    OR (status<>'fulfilled' AND fulfilled_at IS NULL AND fulfilled_by IS NULL)),
  CHECK((status='cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)
    OR (status<>'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL))
);

CREATE INDEX IF NOT EXISTS business_orders_org_status_date_idx
  ON v9.business_orders(organization_id,status,order_date DESC,created_at DESC);
CREATE INDEX IF NOT EXISTS business_orders_customer_date_idx
  ON v9.business_orders(customer_id,order_date DESC);
CREATE INDEX IF NOT EXISTS business_orders_warehouse_status_idx
  ON v9.business_orders(warehouse_id,status,order_date DESC);

CREATE TABLE IF NOT EXISTS v9.business_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  field_key text NOT NULL DEFAULT 'usaha' CHECK(field_key='usaha'),
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  sku_snapshot text NOT NULL,
  product_name_snapshot text NOT NULL,
  unit_snapshot text NOT NULL,
  quantity numeric(14,3) NOT NULL,
  unit_price numeric(18,2) NOT NULL,
  line_total numeric(18,2) NOT NULL,
  stock_reserved numeric(14,3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(order_id,product_id),
  FOREIGN KEY(order_id,organization_id,field_key)
    REFERENCES v9.business_orders(id,organization_id,field_key) ON DELETE RESTRICT,
  FOREIGN KEY(product_id,organization_id,field_key)
    REFERENCES v9.business_products(id,organization_id,field_key) ON DELETE RESTRICT,
  CHECK(length(btrim(sku_snapshot)) BETWEEN 2 AND 80),
  CHECK(length(btrim(product_name_snapshot)) BETWEEN 2 AND 240),
  CHECK(length(btrim(unit_snapshot)) BETWEEN 1 AND 80),
  CHECK(quantity>0 AND unit_price>=0 AND line_total>=0),
  CHECK(stock_reserved>=0 AND stock_reserved<=quantity),
  CHECK(line_total=round(quantity*unit_price,2))
);

CREATE INDEX IF NOT EXISTS business_order_items_order_idx
  ON v9.business_order_items(order_id,created_at);
CREATE INDEX IF NOT EXISTS business_order_items_product_idx
  ON v9.business_order_items(product_id,created_at DESC);

-- Sale is the only new on-hand movement introduced by this order workflow.
ALTER TABLE v9.business_inventory_movements
  DROP CONSTRAINT business_inventory_movements_movement_type_check;
ALTER TABLE v9.business_inventory_movements
  ADD CONSTRAINT business_inventory_movements_movement_type_check
  CHECK(movement_type IN ('receipt','adjustment_in','adjustment_out','return_in','sale'));

ALTER TABLE v9.business_inventory_movements
  DROP CONSTRAINT business_inventory_movements_check1;
ALTER TABLE v9.business_inventory_movements
  ADD CONSTRAINT business_inventory_movements_check1
  CHECK(
    (movement_type IN ('receipt','adjustment_in','return_in') AND on_hand_delta=quantity)
    OR (movement_type IN ('adjustment_out','sale') AND on_hand_delta=-quantity)
  );

INSERT INTO v9.schema_migrations(name,checksum)
VALUES('0016_business_sales_orders.sql','sha256:initial-v9-business-sales-orders')
ON CONFLICT(name) DO NOTHING;
-- ==== 0017_native_finance_journal_core.sql ====
-- Native finance core: chart of accounts, double-entry journals, review and posting.
-- No opening balances or example transactions are inserted by this migration.

CREATE SEQUENCE IF NOT EXISTS v9.finance_journal_reference_seq;

CREATE TABLE IF NOT EXISTS v9.finance_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  account_code text NOT NULL,
  account_name text NOT NULL,
  account_type text NOT NULL
    CHECK (account_type IN ('aset','kewajiban','ekuitas','pendapatan','beban')),
  normal_balance text NOT NULL
    CHECK (normal_balance IN ('debit','credit')),
  group_label text NOT NULL,
  parent_id uuid,
  is_postable boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','active','archived')),
  note text,
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, account_code),
  FOREIGN KEY (parent_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (account_code ~ '^[0-9]+-[0-9]{3,6}$' AND length(account_code) <= 32),
  CHECK (length(btrim(account_name)) BETWEEN 2 AND 180),
  CHECK (length(btrim(group_label)) BETWEEN 2 AND 120),
  CHECK (note IS NULL OR length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS finance_accounts_org_type_status_idx
  ON v9.finance_accounts (organization_id, account_type, status, account_code);

CREATE TABLE IF NOT EXISTS v9.finance_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'JU/' || to_char(current_date,'YYYY') || '/' ||
    lpad(nextval('v9.finance_journal_reference_seq')::text,6,'0')
  ),
  journal_date date NOT NULL,
  description text NOT NULL,
  source_type text NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual','cash','bank','contribution','grant','purchase','sale','adjustment','reversal')),
  source_reference text,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','posted','rejected')),
  total_debit numeric(18,2) NOT NULL DEFAULT 0,
  total_credit numeric(18,2) NOT NULL DEFAULT 0,
  review_note text,
  reversal_of_id uuid,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  submitted_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  submitted_at timestamptz,
  approved_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  approved_at timestamptz,
  rejected_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  rejected_at timestamptz,
  posted_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, idempotency_key),
  UNIQUE (reversal_of_id),
  FOREIGN KEY (reversal_of_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(description)) BETWEEN 3 AND 500),
  CHECK (source_reference IS NULL OR length(btrim(source_reference)) <= 160),
  CHECK (length(btrim(idempotency_key)) BETWEEN 8 AND 160),
  CHECK (total_debit >= 0 AND total_credit >= 0),
  CHECK (
    (status IN ('submitted','approved','posted','rejected')
      AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL)
    OR status = 'draft'
  ),
  CHECK (
    (status IN ('approved','posted') AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    OR status NOT IN ('approved','posted')
  ),
  CHECK (
    (status = 'rejected' AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL
      AND review_note IS NOT NULL AND length(btrim(review_note)) >= 3)
    OR status <> 'rejected'
  ),
  CHECK (
    (status = 'posted' AND posted_by IS NOT NULL AND posted_at IS NOT NULL)
    OR status <> 'posted'
  )
);

CREATE INDEX IF NOT EXISTS finance_journals_org_date_status_idx
  ON v9.finance_journals (organization_id, journal_date DESC, status, created_at DESC);

CREATE INDEX IF NOT EXISTS finance_journals_org_source_idx
  ON v9.finance_journals (organization_id, source_type, source_reference);

CREATE TABLE IF NOT EXISTS v9.finance_journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  journal_id uuid NOT NULL,
  account_id uuid NOT NULL,
  line_number smallint NOT NULL,
  memo text,
  debit numeric(18,2) NOT NULL DEFAULT 0,
  credit numeric(18,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journal_id, line_number),
  FOREIGN KEY (journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (account_id, organization_id)
    REFERENCES v9.finance_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (line_number BETWEEN 1 AND 100),
  CHECK (debit >= 0 AND credit >= 0),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)),
  CHECK (memo IS NULL OR length(memo) <= 500)
);

CREATE INDEX IF NOT EXISTS finance_journal_lines_journal_idx
  ON v9.finance_journal_lines (organization_id, journal_id, line_number);

CREATE INDEX IF NOT EXISTS finance_journal_lines_account_idx
  ON v9.finance_journal_lines (organization_id, account_id, journal_id);

CREATE OR REPLACE FUNCTION v9.protect_finance_account()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance accounts are not deleted; archive an unused account instead.';
  END IF;

  IF (
    NEW.account_code IS DISTINCT FROM OLD.account_code
    OR NEW.account_type IS DISTINCT FROM OLD.account_type
    OR NEW.normal_balance IS DISTINCT FROM OLD.normal_balance
    OR NEW.is_postable IS DISTINCT FROM OLD.is_postable
  ) AND EXISTS (
    SELECT 1 FROM v9.finance_journal_lines line
    WHERE line.account_id = OLD.id
      AND line.organization_id = OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'Account structure is locked after it has been used by a journal.';
  END IF;

  IF NEW.status = 'archived' AND OLD.status <> 'archived'
     AND EXISTS (
       SELECT 1 FROM v9.finance_journal_lines line
       INNER JOIN v9.finance_journals journal
         ON journal.id = line.journal_id
         AND journal.organization_id = line.organization_id
       WHERE line.account_id = OLD.id
         AND line.organization_id = OLD.organization_id
         AND journal.status = 'posted'
     ) THEN
    RAISE EXCEPTION 'An account with posted journal history cannot be archived.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_accounts_guard ON v9.finance_accounts;
CREATE TRIGGER finance_accounts_guard
BEFORE UPDATE OR DELETE ON v9.finance_accounts
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_account();

CREATE OR REPLACE FUNCTION v9.protect_finance_journal_lines()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_journal_id uuid;
  target_organization_id uuid;
  journal_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_journal_id := OLD.journal_id;
    target_organization_id := OLD.organization_id;
  ELSE
    target_journal_id := NEW.journal_id;
    target_organization_id := NEW.organization_id;
  END IF;

  SELECT status INTO journal_status
  FROM v9.finance_journals
  WHERE id = target_journal_id
    AND organization_id = target_organization_id
  FOR UPDATE;

  IF journal_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Journal lines can only be changed while the journal is a draft.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journal_lines_guard ON v9.finance_journal_lines;
CREATE TRIGGER finance_journal_lines_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.finance_journal_lines
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_journal_lines();

CREATE OR REPLACE FUNCTION v9.protect_finance_journal_header()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  line_count integer;
  debit_sum numeric(18,2);
  credit_sum numeric(18,2);
  invalid_account_count integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Finance journals are retained permanently; use a reversal journal for corrections.';
  END IF;

  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted journals are immutable; create a reversal journal for corrections.';
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.journal_date IS DISTINCT FROM OLD.journal_date
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.source_type IS DISTINCT FROM OLD.source_type
    OR NEW.source_reference IS DISTINCT FROM OLD.source_reference
    OR NEW.total_debit IS DISTINCT FROM OLD.total_debit
    OR NEW.total_credit IS DISTINCT FROM OLD.total_credit
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
  ) THEN
    RAISE EXCEPTION 'Only draft journals may change their accounting content.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT (
      (OLD.status = 'draft' AND NEW.status = 'submitted')
      OR (OLD.status = 'submitted' AND NEW.status IN ('approved','rejected'))
      OR (OLD.status = 'rejected' AND NEW.status = 'draft')
      OR (OLD.status = 'approved' AND NEW.status = 'posted')
    ) THEN
      RAISE EXCEPTION 'Invalid finance journal status transition.';
    END IF;
  END IF;

  IF NEW.status IN ('submitted','posted') AND NEW.status IS DISTINCT FROM OLD.status THEN
    SELECT
      count(*)::int,
      COALESCE(sum(line.debit),0)::numeric(18,2),
      COALESCE(sum(line.credit),0)::numeric(18,2),
      count(*) FILTER (WHERE account.status <> 'active' OR account.is_postable = false)::int
    INTO line_count,debit_sum,credit_sum,invalid_account_count
    FROM v9.finance_journal_lines AS line
    INNER JOIN v9.finance_accounts AS account
      ON account.id = line.account_id
      AND account.organization_id = line.organization_id
    WHERE line.journal_id = NEW.id
      AND line.organization_id = NEW.organization_id;

    IF line_count < 2 OR debit_sum <= 0 OR debit_sum <> credit_sum OR invalid_account_count > 0 THEN
      RAISE EXCEPTION 'A journal must have at least two lines, active postable accounts, and equal positive debit and credit totals.';
    END IF;

    IF NEW.total_debit <> debit_sum OR NEW.total_credit <> credit_sum THEN
      RAISE EXCEPTION 'Stored journal totals do not match its journal lines.';
    END IF;
  END IF;

  IF NEW.status = 'approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.approved_by = NEW.created_by THEN
      RAISE EXCEPTION 'Approval requires a separate authorized reviewer.';
    END IF;
  END IF;

  IF NEW.status = 'posted' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'approved' OR NEW.posted_by IS NULL OR NEW.posted_at IS NULL THEN
      RAISE EXCEPTION 'Only an approved journal can be posted.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_journals_guard ON v9.finance_journals;
CREATE TRIGGER finance_journals_guard
BEFORE UPDATE OR DELETE ON v9.finance_journals
FOR EACH ROW EXECUTE FUNCTION v9.protect_finance_journal_header();

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0017_native_finance_journal_core.sql', 'sha256:initial-v9-native-finance-journal-core')
ON CONFLICT (name) DO NOTHING;
