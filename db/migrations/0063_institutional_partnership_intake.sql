-- Public institutional partnership intake and internal triage.
-- An inquiry is a prospect, never an active partner or an external portal account.
CREATE SEQUENCE IF NOT EXISTS v9.partnership_inquiry_reference_seq;

CREATE TABLE IF NOT EXISTS v9.partnership_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reference_no text NOT NULL UNIQUE DEFAULT (
    'KMI-' || to_char(current_date,'YYYY') || '-' ||
    lpad(nextval('v9.partnership_inquiry_reference_seq')::text,6,'0')
  ),
  institution_name text NOT NULL,
  institution_type text NOT NULL
    CHECK (institution_type IN ('government','ngo_foundation','company','buyer','academic','cooperative','community','individual','other')),
  government_level text
    CHECK (government_level IS NULL OR government_level IN ('national','province','regency_city','district','village')),
  country text NOT NULL DEFAULT 'Indonesia',
  coverage_scope text NOT NULL
    CHECK (coverage_scope IN ('international','national','province','regency_city','district','village','multi_region')),
  coverage_description text NOT NULL,
  contact_name text NOT NULL,
  contact_role text NOT NULL,
  email text NOT NULL,
  email_token_hash char(64),
  email_token_expires_at timestamptz,
  email_verification_sent_at timestamptz,
  email_verified_at timestamptz,
  phone text,
  website text,
  cooperation_area text NOT NULL
    CHECK (cooperation_area IN ('program_support','funding','technical_assistance','market_access','product_purchase','training','research','certification','policy_coordination','other')),
  cooperation_title text NOT NULL,
  cooperation_summary text NOT NULL,
  contribution_offer text,
  requested_support text,
  expected_beneficiaries text,
  assigned_unit text NOT NULL DEFAULT 'secretariat'
    CHECK (assigned_unit IN ('secretariat','organisasi','pertanian','pelatihan','usaha')),
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','under_review','needs_information','qualified','proposal','negotiation','converted','declined','closed')),
  review_note text,
  next_action text,
  next_action_date date,
  due_diligence_basis text,
  due_diligence_verified_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  due_diligence_verified_at timestamptz,
  business_partner_id uuid UNIQUE REFERENCES v9.business_partners(id) ON DELETE RESTRICT,
  converted_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  converted_at timestamptz,
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL,
  source_label text NOT NULL DEFAULT 'website',
  created_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  CHECK (length(btrim(institution_name)) BETWEEN 2 AND 240),
  CHECK (
    (institution_type = 'government' AND government_level IS NOT NULL)
    OR (institution_type <> 'government' AND government_level IS NULL)
  ),
  CHECK (length(btrim(country)) BETWEEN 2 AND 120),
  CHECK (length(btrim(coverage_description)) BETWEEN 5 AND 1500),
  CHECK (length(btrim(contact_name)) BETWEEN 3 AND 160),
  CHECK (length(btrim(contact_role)) BETWEEN 2 AND 160),
  CHECK (length(btrim(email)) BETWEEN 5 AND 254),
  CHECK (phone IS NULL OR length(btrim(phone)) BETWEEN 8 AND 40),
  CHECK (website IS NULL OR length(btrim(website)) <= 500),
  CHECK (length(btrim(cooperation_title)) BETWEEN 3 AND 240),
  CHECK (length(btrim(cooperation_summary)) BETWEEN 10 AND 5000),
  CHECK (contribution_offer IS NULL OR length(contribution_offer) <= 3000),
  CHECK (requested_support IS NULL OR length(requested_support) <= 3000),
  CHECK (expected_beneficiaries IS NULL OR length(expected_beneficiaries) <= 1500),
  CHECK (review_note IS NULL OR length(review_note) <= 3000),
  CHECK (next_action IS NULL OR length(next_action) <= 1000),
  CHECK ((email_token_hash IS NULL) = (email_token_expires_at IS NULL)),
  CHECK (email_token_hash IS NULL OR email_token_hash ~ '^[a-f0-9]{64}
  CHECK (due_diligence_basis IS NULL OR length(btrim(due_diligence_basis)) BETWEEN 12 AND 3000),
  CHECK ((due_diligence_verified_at IS NULL AND due_diligence_basis IS NULL) OR (due_diligence_verified_at IS NOT NULL AND due_diligence_basis IS NOT NULL)),
  CHECK (
    (status = 'converted' AND business_partner_id IS NOT NULL AND converted_by IS NOT NULL AND converted_at IS NOT NULL)
    OR (status <> 'converted' AND business_partner_id IS NULL AND converted_by IS NULL AND converted_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS partnership_inquiries_org_status_idx
  ON v9.partnership_inquiries (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS partnership_inquiries_org_unit_status_idx
  ON v9.partnership_inquiries (organization_id, assigned_unit, status, created_at DESC);
CREATE INDEX IF NOT EXISTS partnership_inquiries_email_created_idx
  ON v9.partnership_inquiries (organization_id, lower(email), created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS partnership_inquiries_email_token_hash_uq
  ON v9.partnership_inquiries (email_token_hash)
  WHERE email_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS partnership_inquiries_next_action_idx
  ON v9.partnership_inquiries (organization_id, next_action_date)
  WHERE status NOT IN ('converted','declined','closed');

GRANT SELECT, INSERT, UPDATE ON v9.partnership_inquiries TO v9_app;
GRANT USAGE, SELECT ON SEQUENCE v9.partnership_inquiry_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0063_institutional_partnership_intake.sql', 'sha256:institutional-partnership-intake-v2-email-verification')
ON CONFLICT (name) DO NOTHING;
),
  CHECK (email_verified_at IS NULL OR (email_token_hash IS NULL AND email_token_expires_at IS NULL)),
  CHECK (email_verification_sent_at IS NULL OR email_verification_sent_at <= now() + interval '5 minutes'),
  CHECK ((due_diligence_verified_by IS NULL) = (due_diligence_verified_at IS NULL)),
  CHECK (due_diligence_basis IS NULL OR length(btrim(due_diligence_basis)) BETWEEN 12 AND 3000),
  CHECK ((due_diligence_verified_at IS NULL AND due_diligence_basis IS NULL) OR (due_diligence_verified_at IS NOT NULL AND due_diligence_basis IS NOT NULL)),
  CHECK (
    (status = 'converted' AND business_partner_id IS NOT NULL AND converted_by IS NOT NULL AND converted_at IS NOT NULL)
    OR (status <> 'converted' AND business_partner_id IS NULL AND converted_by IS NULL AND converted_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS partnership_inquiries_org_status_idx
  ON v9.partnership_inquiries (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS partnership_inquiries_org_unit_status_idx
  ON v9.partnership_inquiries (organization_id, assigned_unit, status, created_at DESC);
CREATE INDEX IF NOT EXISTS partnership_inquiries_email_created_idx
  ON v9.partnership_inquiries (organization_id, lower(email), created_at DESC);
CREATE INDEX IF NOT EXISTS partnership_inquiries_next_action_idx
  ON v9.partnership_inquiries (organization_id, next_action_date)
  WHERE status NOT IN ('converted','declined','closed');

GRANT SELECT, INSERT, UPDATE ON v9.partnership_inquiries TO v9_app;
GRANT USAGE, SELECT ON SEQUENCE v9.partnership_inquiry_reference_seq TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0063_institutional_partnership_intake.sql', 'sha256:institutional-partnership-intake-v1')
ON CONFLICT (name) DO NOTHING;
