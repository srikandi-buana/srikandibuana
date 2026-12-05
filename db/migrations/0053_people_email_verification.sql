-- Alur pendaftaran ber-email: email pendaftar yang terverifikasi dibawa ke v9.people
-- sehingga undangan portal dapat dikirim OTOMATIS tanpa input petugas.
ALTER TABLE v9.people ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

-- Backfill dari pendaftaran yang sudah diverifikasi (cocok nama+telepon dalam satu organisasi).
UPDATE v9.people AS person
SET email = interest.email,
    email_verified_at = interest.email_verified_at,
    updated_at = now()
FROM v9.membership_interests AS interest
WHERE interest.email IS NOT NULL
  AND interest.email_verified_at IS NOT NULL
  AND lower(person.full_name) = lower(interest.applicant_name)
  AND person.phone = interest.phone
  AND EXISTS (
    SELECT 1 FROM v9.memberships AS membership
    WHERE membership.person_id = person.id
      AND membership.organization_id = interest.organization_id
  )
  AND (person.email_verified_at IS NULL OR person.email_verified_at < interest.email_verified_at);

GRANT SELECT, UPDATE ON v9.people TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0053_people_email_verification.sql','sha256:v9-people-email-verification-20261202')
ON CONFLICT (name) DO NOTHING;
