-- 0050_secretariat_document_dual_signatures.sql
-- Fitur Tanda Tangan Digital Ganda (pesan 8):
-- Setiap dokumen resmi ditandatangani dua kali secara berurutan —
--   1) Sekretaris sebagai Penyusun (receipt signer_role='secretary'),
--   2) Ketua sebagai Penanggung Jawab (receipt signer_role='chair', sekaligus finalisasi).
-- Aturan lama yang hanya mengizinkan receipt 'secretary' pada dokumen 'routine'
-- digantikan kebijakan berbasis peran di kode (src/lib/document-endorsement-policy.ts):
-- hanya pemegang penugasan peran aktif 'secretary'/'chair' (Struktur organisasi →
-- Peran akun) yang dapat menandatangani, dan keduanya wajib untuk setiap dokumen.

ALTER TABLE v9.secretariat_document_endorsements
  DROP CONSTRAINT IF EXISTS secretariat_document_endorsements_check;

INSERT INTO v9.schema_migrations(name,checksum) VALUES('0050_secretariat_document_dual_signatures.sql','sha256:dual-signatures-v1') ON CONFLICT DO NOTHING;
