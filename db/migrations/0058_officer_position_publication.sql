-- Publication consent for officer names on the public profile.
-- Appointing an officer records an internal position; showing the name and
-- position on /profil#struktur additionally requires explicit approval by a
-- holder of organization:tasks:write. Privacy by default: every name stays
-- private until the publication toggle is pressed.
--
-- Note: parameters inside jsonb_build_object need explicit casts (PG 42P18).

ALTER TABLE v9.memberships
  ADD COLUMN position_public boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN v9.memberships.position_public IS
  'Approved for publication on the public profile (officer name + position). Requires an appointed position_title.';

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0058_officer_position_publication.sql', 'sha256:v9-officer-position-publication-20261202')
ON CONFLICT (name) DO NOTHING;
