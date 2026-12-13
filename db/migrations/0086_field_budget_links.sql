-- Anggaran formal & realisasi bidang — dua relasi terstruktur:
-- 1) v9.field_budget_links: tautan eksplisit anggaran (v9.finance_budgets)
--    ke bidang, mengikuti pola v9.field_document_links. Tanpa tautan ini,
--    seksi Anggaran & Realisasi sebuah bidang tidak menampilkan anggaran
--    organisasi (kontrak pemisahan akses yang sama dengan dokumen).
-- 2) v9.field_budget_line_programs: pemetaan baris anggaran ke program
--    bidang, sehingga realisasi (jurnal yang diposting) dapat diturunkan
--    per program. Satu baris dipetakan paling banyak ke satu program.
CREATE TABLE IF NOT EXISTS v9.field_budget_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  field_key text NOT NULL,
  budget_id uuid NOT NULL REFERENCES v9.finance_budgets(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_budget_links_field_budget_uq
    UNIQUE (organization_id, field_key, budget_id),
  CONSTRAINT field_budget_links_note_len
    CHECK (char_length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS field_budget_links_budget_idx
  ON v9.field_budget_links (budget_id, organization_id);

CREATE INDEX IF NOT EXISTS field_budget_links_field_idx
  ON v9.field_budget_links (organization_id, field_key, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.field_budget_line_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  budget_line_id uuid NOT NULL REFERENCES v9.finance_budget_lines(id) ON DELETE CASCADE,
  field_program_id uuid NOT NULL REFERENCES v9.field_programs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES v9.user_accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_budget_line_programs_line_uq
    UNIQUE (organization_id, budget_line_id)
);

CREATE INDEX IF NOT EXISTS field_budget_line_programs_program_idx
  ON v9.field_budget_line_programs (field_program_id, organization_id);

GRANT SELECT, INSERT, DELETE ON v9.field_budget_links TO v9_app;
GRANT SELECT, INSERT, DELETE ON v9.field_budget_line_programs TO v9_app;

INSERT INTO v9.schema_migrations(name,checksum)
VALUES ('0086_field_budget_links.sql','sha256:field-budget-links-v1')
ON CONFLICT (name) DO NOTHING;
