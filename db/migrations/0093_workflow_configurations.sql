-- Pembuat Alur Kerja (Workflow Studio): penyimpanan konfigurasi workflow
-- generik per alur operasional. Empat alur yang dipantau halaman /studio/workflow
-- (jurnal keuangan, minat keanggotaan, rencana kerja bidang, pesanan usaha) kini
-- memiliki konfigurasi tersimpan: role penyetuju & cadangan, urutan tahapan,
-- ambang nilai, jam SLA, dan sakelar pengingat. Transisi status tetap
-- dijalankan oleh server action domain masing-masing — tabel ini kebijakan
-- pemantauan, bukan mesin transisi.

CREATE TABLE IF NOT EXISTS v9.workflow_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE CASCADE,
  workflow_kind text NOT NULL
    CHECK (workflow_kind IN ('jurnal-keuangan', 'minat-keanggotaan', 'rencana-kerja', 'pesanan-usaha')),
  approver_role text NOT NULL
    CHECK (approver_role IN ('super_admin', 'platform_admin', 'organization_admin', 'field_coordinator',
      'treasurer', 'secretary', 'member', 'government_viewer', 'ngo_viewer', 'partner_viewer')),
  delegate_role text
    CHECK (delegate_role IS NULL OR delegate_role IN ('super_admin', 'platform_admin', 'organization_admin',
      'field_coordinator', 'treasurer', 'secretary', 'member', 'government_viewer', 'ngo_viewer', 'partner_viewer')),
  stages jsonb NOT NULL CHECK (jsonb_typeof(stages) = 'array'),
  sla_hours integer NOT NULL CHECK (sla_hours BETWEEN 1 AND 720),
  value_threshold numeric(18,2) NOT NULL DEFAULT 0 CHECK (value_threshold >= 0),
  notifications_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES v9.user_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, workflow_kind)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON v9.workflow_configurations TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0093_workflow_configurations.sql','sha256:workflow-configurations-20261130')
ON CONFLICT (name) DO NOTHING;
