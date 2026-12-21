-- 0068 — Zona wadah Komunitas: pengumuman resmi, agenda kegiatan, + bootstrap peran.
--
-- Pembagian fungsi (docs/ARSITEKTUR-KOMUNITAS.md §7): Komunitas = wadahnya
-- orang (identitas, keanggotaan, agenda, pengumuman resmi); Forum = ruang
-- percakapannya (sudah ada di skema ini, migrasi 0067). Pengumuman hanya
-- dikelola Pengelola/Moderator — jelas berbeda dari diskusi forum.

CREATE TABLE komunitas.pengumuman (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  penulis_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  judul text NOT NULL,
  isi text NOT NULL,
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pengumuman_terbaru_idx ON komunitas.pengumuman (dibuat_pada DESC) WHERE aktif;

CREATE TABLE komunitas.agenda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  penulis_id uuid NOT NULL REFERENCES v9.user_accounts (id) ON DELETE CASCADE,
  judul text NOT NULL,
  deskripsi text,
  lokasi text,
  mulai_pada timestamptz NOT NULL,
  selesai_pada timestamptz,
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agenda_mendatang_idx ON komunitas.agenda (mulai_pada ASC) WHERE aktif;

-- Bootstrap peran pengelola: 2 anggota komunitas pertama menjadi Pengelola
-- awal agar panel bisa dikelola sejak hari pertama (ubah ulang lewat panel
-- Kelola Komunitas → Anggota).
UPDATE komunitas.anggota_komunitas
SET peran = 'pengelola'
WHERE user_id IN (
  SELECT user_id FROM komunitas.anggota_komunitas
  ORDER BY bergabung_pada ASC
  LIMIT 2
);

-- Hak akses tabel baru otomatis tercakup ALTER DEFAULT PRIVILEGES (migrasi 0067).

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0068_community_announcements_agenda.sql', 'sha256:komunitas-announcements-agenda-20261208')
ON CONFLICT (name) DO NOTHING;
