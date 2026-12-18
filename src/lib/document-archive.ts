/**
 * Arsip Dokumen terpusat (langkah 34) — indeks + pencarian lintas sumber:
 *   1. Dokumen  — v9.secretariat_documents (+ jumlah berkas revisi)
 *   2. Surat    — v9.secretariat_letters (masuk/keluar)
 *   3. Notulen  — v9.secretariat_minutes × v9.secretariat_meetings
 *   4. Berkas   — v9.file_assets (Pusat Berkas, scope kewenangan seperti
 *                 halaman /app/berkas; berkas yang melekat pada dokumen non-
 *                 publik/non-final/non-revisi-terakhir tidak dihitung di sini).
 * Semua kueri tercakup organisasi; pencarian ILIKE pada judul/nomor/referensi/
 * keterangan; filter jenis + tahun; hasil digabung, diurut tanggal terbaru.
 */

export interface QueryExecutor {
  (strings: TemplateStringsArray, ...params: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export type ArchiveKind = "dokumen" | "surat" | "notulen" | "berkas";

export interface ArchiveRow {
  kind: ArchiveKind;
  referenceNo: string | null;
  title: string;
  category: string;
  date: string;
  owner: string;
  status: string;
  meta: string;
  targetId: string | null;
  fileCount: number;
}

export interface ArchiveInput {
  organizationId: string;
  q: string;
  kind: ArchiveKind | "";
  year: number | null;
}

export interface ArchiveAccess {
  userId: string;
  field: string | null;
  filesRead: boolean;
  filesManage: boolean;
}

export interface ArchiveResult {
  rows: ArchiveRow[];
  truncated: boolean;
  counts: Record<ArchiveKind, number>;
}

/** Pola ILIKE aman: % dan _ milik pengguna di-escape agar dicari literal. */
export function archiveLikePattern(q: string): string {
  const trimmed = q.trim().replace(/[%_\\]/g, "\\$&");
  return trimmed ? `%${trimmed}%` : "%";
}

function toText(value: unknown): string {
  return value == null ? "" : String(value);
}

function toInt(value: unknown): number {
  return Number(value ?? 0) || 0;
}

const ARCHIVE_LIMIT = 100;

/**
 * Memuat indeks arsip terpusat. `access` menentukan cabang berkas:
 * tanpa `filesRead` baris berkas tidak ikut (dokumen/surat/notulen tetap).
 */
export async function loadDocumentArchive(
  executor: QueryExecutor,
  input: ArchiveInput,
  access: ArchiveAccess,
): Promise<ArchiveResult> {
  const pattern = archiveLikePattern(input.q);
  const tahun = input.year == null || !Number.isFinite(input.year) ? null : Math.trunc(input.year);
  const jenis = input.kind ?? "";

  const { rows } = await executor`
    WITH gabungan AS (
      SELECT
        'dokumen'::text AS jenis,
        dokumen.reference_no AS reference_no,
        dokumen.title AS judul,
        dokumen.category AS kategori,
        dokumen.document_date::text AS tanggal,
        dokumen.owner_label AS pemilik,
        dokumen.status AS status,
        concat_ws(' · ', dokumen.visibility, NULLIF(dokumen.number, '')) AS meta,
        dokumen.id::text AS target_id,
        (SELECT count(*)::int FROM v9.secretariat_document_files AS file WHERE file.document_id = dokumen.id) AS file_count
      FROM v9.secretariat_documents AS dokumen
      WHERE dokumen.organization_id = ${input.organizationId}
        AND (dokumen.title ILIKE ${pattern} OR dokumen.number ILIKE ${pattern}
          OR dokumen.reference_no ILIKE ${pattern} OR dokumen.description ILIKE ${pattern})
        AND (${tahun}::int IS NULL OR EXTRACT(YEAR FROM dokumen.document_date)::int = ${tahun}::int)

      UNION ALL

      SELECT
        'surat'::text,
        surat.reference_no,
        surat.subject,
        initcap(surat.direction),
        surat.letter_date::text,
        surat.assignee_label,
        surat.status,
        concat_ws(' · ', surat.counterpart, NULLIF(surat.number, '')),
        surat.id::text,
        0
      FROM v9.secretariat_letters AS surat
      WHERE surat.organization_id = ${input.organizationId}
        AND (surat.subject ILIKE ${pattern} OR surat.number ILIKE ${pattern}
          OR surat.reference_no ILIKE ${pattern} OR surat.counterpart ILIKE ${pattern})
        AND (${tahun}::int IS NULL OR EXTRACT(YEAR FROM surat.letter_date)::int = ${tahun}::int)

      UNION ALL

      SELECT
        'notulen'::text,
        rapat.reference_no,
        rapat.title,
        rapat.meeting_type,
        rapat.meeting_date::text,
        COALESCE(notulen.prepared_by_label, ''),
        notulen.status,
        concat_ws(' · ', NULLIF(rapat.location, ''), NULLIF(rapat.time_label, '')),
        notulen.id::text,
        0
      FROM v9.secretariat_minutes AS notulen
      INNER JOIN v9.secretariat_meetings AS rapat
        ON rapat.id = notulen.meeting_id
       AND rapat.organization_id = ${input.organizationId}
      WHERE (rapat.title ILIKE ${pattern} OR rapat.reference_no ILIKE ${pattern}
          OR notulen.opening_notes ILIKE ${pattern} OR notulen.discussion_notes ILIKE ${pattern}
          OR notulen.closing_notes ILIKE ${pattern})
        AND (${tahun}::int IS NULL OR EXTRACT(YEAR FROM rapat.meeting_date)::int = ${tahun}::int)

      UNION ALL

      SELECT
        'berkas'::text,
        NULL::text,
        berkas.file_name,
        COALESCE(berkas.category, 'Berkas'),
        berkas.created_at::date::text,
        COALESCE(akun.email, ''),
        berkas.status,
        concat_ws(' · ', berkas.mime_type, (berkas.size_bytes / 1024) || ' KiB'),
        berkas.id::text,
        0
      FROM v9.file_assets AS berkas
      LEFT JOIN v9.user_accounts AS akun ON akun.id = berkas.uploaded_by
      WHERE berkas.organization_id = ${input.organizationId}
        AND berkas.status = 'active'
        AND ${access.filesRead ? 1 : 0} = 1
        AND (
          berkas.uploaded_by = ${access.userId}
          OR (${access.filesManage ? 1 : 0} = 1)
          OR (berkas.scope_kind = 'organization' AND ${access.filesRead ? 1 : 0} = 1)
          OR (berkas.scope_kind = 'field' AND berkas.scope_ref = ${access.field})
        )
        AND (${tahun}::int IS NULL OR EXTRACT(YEAR FROM berkas.created_at)::int = ${tahun}::int)
        AND NOT EXISTS (
          SELECT 1 FROM v9.secretariat_document_files AS file
          INNER JOIN v9.secretariat_documents AS dokumen ON dokumen.id = file.document_id
          WHERE file.asset_id = berkas.id
            AND (
              dokumen.status <> 'final'
              OR dokumen.visibility <> 'publik'
              OR file.revision_no <> (
                SELECT max(latest.revision_no)
                FROM v9.secretariat_document_files AS latest
                WHERE latest.document_id = file.document_id
              )
            )
        )
        AND (berkas.file_name ILIKE ${pattern} OR berkas.category ILIKE ${pattern})
    )
    SELECT jenis, reference_no, judul, kategori, tanggal, pemilik, status, meta, target_id, file_count
    FROM gabungan
    WHERE (${jenis} = '' OR jenis = ${jenis})
    ORDER BY tanggal DESC, jenis, judul
    LIMIT ${ARCHIVE_LIMIT + 1}
  `;

  const truncated = rows.length > ARCHIVE_LIMIT;
  const terpakai = truncated ? rows.slice(0, ARCHIVE_LIMIT) : rows;
  const mapped: ArchiveRow[] = terpakai.map((row) => ({
    kind: toText(row.jenis) as ArchiveKind,
    referenceNo: row.reference_no == null ? null : toText(row.reference_no),
    title: toText(row.judul),
    category: toText(row.kategori),
    date: toText(row.tanggal),
    owner: toText(row.pemilik),
    status: toText(row.status),
    meta: toText(row.meta),
    targetId: row.target_id == null ? null : toText(row.target_id),
    fileCount: toInt(row.file_count),
  }));

  const counts: Record<ArchiveKind, number> = { dokumen: 0, surat: 0, notulen: 0, berkas: 0 };
  for (const row of mapped) counts[row.kind] += 1;

  return { rows: mapped, truncated, counts };
}

/** Tautan tujuan tiap baris arsip ke halaman sumbernya. */
export function archiveHref(row: ArchiveRow): string {
  switch (row.kind) {
    case "dokumen":
      return row.targetId ? `/app/sekretariat/dokumen/${row.targetId}` : "/app/sekretariat/dokumen";
    case "surat":
      return "/app/sekretariat/ekspedisi";
    case "notulen":
      return "/app/sekretariat/notulen";
    case "berkas":
      return row.targetId ? `/app/berkas/${row.targetId}` : "/app/berkas";
    default:
      return "/app";
  }
}
