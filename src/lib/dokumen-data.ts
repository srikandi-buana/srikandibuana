import { getV9Sql, rowsFromResult } from "@/lib/db";

/**
 * loadDokumenPublik — satu-satunya API daftar dokumen final/publik (2026-12-09).
 * Kueri kanonik: dokumen sekretariat berstatus final + visibilitas publik,
 * lengkap dengan berkas terbaru (revisi tertinggi). Ruang kerja pengurus memakai
 * loader ini agar kolom, urutan, dan penyaring kategori konsisten dari satu
 * sumber. (Katalog dokumen publik lama tetap memegang kuerinya sendiri sebagai
 * pin kontrak; kolom & urutannya identik dengan loader ini.)
 */
export interface DokumenPublikItem {
  id: string;
  reference_no: string;
  number: string | null;
  title: string;
  category: string;
  document_date: string;
  owner_label: string;
  file_name: string;
  size_bytes: number;
}

/** `kategori` = '' (semua) atau kategori huruf kecil ("laporan", "sk", ...). */
export async function loadDokumenPublik(kategori: string): Promise<DokumenPublikItem[]> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT
      document.id::text AS id,
      document.reference_no,
      document.number,
      document.title,
      document.category,
      document.document_date::text AS document_date,
      document.owner_label,
      latest_file.file_name,
      latest_file.size_bytes
    FROM v9.secretariat_documents AS document
    INNER JOIN LATERAL (
      SELECT file.file_name, file.size_bytes
      FROM v9.secretariat_document_files AS file
      WHERE file.document_id = document.id
      ORDER BY file.revision_no DESC
      LIMIT 1
    ) AS latest_file ON true
    WHERE document.status = 'final'
      AND document.visibility = 'publik'
      AND (
        ${kategori} = ''
        OR lower(document.category) = ${kategori}
      )
    ORDER BY document.document_date DESC, document.created_at DESC
    LIMIT 200
  `;
  return rowsFromResult<DokumenPublikItem>(result);
}
