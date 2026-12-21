-- Publish the organisation's official contact channel.
-- The secretariat Gmail account is already the sender of every system email
-- (SMTP GMAIL_USER) and the office login, so it is the honest public contact
-- address. Phone, WhatsApp and office hours stay empty until the organisation
-- records them; the public contact page keeps its honest empty state for those.
--
-- Guarded so it never overwrites a value that has already been filled in.

UPDATE v9.system_settings
SET setting_value = jsonb_set(
      setting_value::jsonb,
      '{contact,email}',
      to_jsonb('kwt.srikandibuana@gmail.com'::text),
      true
    ),
    updated_at = now()
WHERE setting_key = 'public_site'
  AND setting_value::jsonb #>> '{contact,email}' IS NOT DISTINCT FROM '';

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0057_public_contact_email.sql', 'sha256:v9-public-contact-email-20261202')
ON CONFLICT (name) DO NOTHING;
