-- Penambahan pengurus langsung (ketua, sekretaris, dst.): undangan aktivasi membawa
-- payload penugasan + isian SK (Lampiran C) yang DIBUAT SAAT penugasan dicatat petugas.
-- Saat pemilik email mengaktifkan akun, penugasan menjadi aktif otomatis — tanpa
-- mengubah aturan "tanpa SK tercatat, penugasan tidak boleh diaktifkan".
ALTER TABLE v9.member_portal_invitations
  ADD COLUMN IF NOT EXISTS pending_assignment jsonb;

GRANT SELECT, INSERT, UPDATE ON v9.member_portal_invitations TO v9_app;

INSERT INTO v9.schema_migrations(name, checksum)
VALUES ('0054_member_pending_assignment.sql','sha256:v9-member-pending-assignment-20261202')
ON CONFLICT (name) DO NOTHING;
