import Link from "next/link";
import type { Metadata } from "next";
import { Download, FileText, FolderOpen, Printer, HardDrive, ShieldCheck, UploadCloud, FileImage, FileSpreadsheet, File as FileIcon } from "lucide-react";
import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { AppBanner } from "@/components/dash-kit";
import { FileUploadField } from "@/components/file-upload-field";
import { FileShareButton } from "@/components/file-share-button";
import { FileReviewActions } from "@/components/file-review-actions";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  documentClassLabel, fileAssetsHasDocumentCenterColumns, fileAssetsHasReviewColumns,
  reviewStatusLabel,
} from "@/lib/dokumen-center";
import {
  availableYears, filterDocuments, FORMAT_FILTER_OPTIONS, matchesKelas,
  mimeFormatLabel, normalizeFilterState,
} from "@/lib/dokumen-filter";

export const metadata: Metadata = { title: "Pusat Berkas" };

interface FileRow {
  id: string;
  uploaded_by: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  category: string;
  scope_kind: "organization" | "field" | "self";
  created_at: string;
  // Kolom migrasi 0133 — NULL bila belum terklasifikasi / belum diterapkan.
  document_class?: string | null;
  title?: string | null;
  description?: string | null;
  publisher_label?: string | null;
  // Kolom migrasi 0134 — NULL bila di luar alur review / belum diterapkan.
  review_status?: string | null;
}

const KELAS_FILTERS = [
  { key: "", label: "Semua" },
  { key: "publik", label: "Publik" },
  { key: "anggota", label: "Anggota" },
  { key: "internal", label: "Arsip Internal" },
  { key: "belum", label: "Belum terklasifikasi" },
  { key: "review", label: "Menunggu review" },
] as const;

function sizeLabel(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB` : `${Math.ceil(bytes / 1024)} KiB`;
}

export default async function FileManagerPage({
  searchParams,
}: { searchParams: Promise<{ result?: string; kelas?: string; format?: string; tahun?: string; q?: string }> }) {
  const identity = await requireIdentity("files:read");
  const { result: actionResult, kelas: kelasParam, format: formatParam, tahun: tahunParam, q: qParam } = await searchParams;
  const sql = getV9Sql();
  // Kompatibilitas penerapan: kolom klasifikasi (migrasi 0133) mungkin belum ada
  // di produksi sampai diterapkan dengan izin — mode lama tetap berjalan jujur.
  const documentColumnsReady = await fileAssetsHasDocumentCenterColumns(sql);
  const reviewColumnsReady = documentColumnsReady && await fileAssetsHasReviewColumns(sql);
  const semuaFiles = documentColumnsReady && reviewColumnsReady
    ? rowsFromResult<FileRow>(await sql`
        SELECT asset.id::text AS id, asset.uploaded_by::text AS uploaded_by, asset.file_name,
          COALESCE(asset.mime_type, 'application/octet-stream') AS mime_type,
          asset.size_bytes::int AS size_bytes, asset.category, asset.scope_kind,
          asset.created_at::text AS created_at,
          asset.document_class, asset.title, asset.description, asset.review_status
        FROM v9.file_assets AS asset
        WHERE asset.organization_id = ${identity.organizationId}
          AND asset.status = 'active'
          AND (
            asset.uploaded_by = ${identity.userId}
            OR (${can(identity, "files:manage")} = true)
            OR (asset.scope_kind = 'organization' AND ${can(identity, "files:read")} = true)
            OR (asset.scope_kind = 'field' AND asset.scope_ref = ${identity.field ?? null})
          )
          AND NOT EXISTS (
            SELECT 1 FROM v9.secretariat_document_files AS file
            INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
            WHERE file.asset_id = asset.id
              AND (
                document.status <> 'final'
                OR document.visibility <> 'publik'
                OR file.revision_no <> (
                  SELECT max(latest.revision_no)
                  FROM v9.secretariat_document_files AS latest
                  WHERE latest.document_id = file.document_id
                )
              )
          )
        ORDER BY asset.created_at DESC
        LIMIT 200
      `)
    : documentColumnsReady
    ? rowsFromResult<FileRow>(await sql`
        SELECT asset.id::text AS id, asset.uploaded_by::text AS uploaded_by, asset.file_name,
          COALESCE(asset.mime_type, 'application/octet-stream') AS mime_type,
          asset.size_bytes::int AS size_bytes, asset.category, asset.scope_kind,
          asset.created_at::text AS created_at,
          asset.document_class, asset.title, asset.description
        FROM v9.file_assets AS asset
        WHERE asset.organization_id = ${identity.organizationId}
          AND asset.status = 'active'
          AND (
            asset.uploaded_by = ${identity.userId}
            OR (${can(identity, "files:manage")} = true)
            OR (asset.scope_kind = 'organization' AND ${can(identity, "files:read")} = true)
            OR (asset.scope_kind = 'field' AND asset.scope_ref = ${identity.field ?? null})
          )
          AND NOT EXISTS (
            SELECT 1 FROM v9.secretariat_document_files AS file
            INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
            WHERE file.asset_id = asset.id
              AND (
                document.status <> 'final'
                OR document.visibility <> 'publik'
                OR file.revision_no <> (
                  SELECT max(latest.revision_no)
                  FROM v9.secretariat_document_files AS latest
                  WHERE latest.document_id = file.document_id
                )
              )
          )
        ORDER BY asset.created_at DESC
        LIMIT 200
      `)
    : rowsFromResult<FileRow>(await sql`
        SELECT asset.id::text AS id, asset.uploaded_by::text AS uploaded_by, asset.file_name,
          COALESCE(asset.mime_type, 'application/octet-stream') AS mime_type,
          asset.size_bytes::int AS size_bytes, asset.category, asset.scope_kind,
          asset.created_at::text AS created_at
        FROM v9.file_assets AS asset
        WHERE asset.organization_id = ${identity.organizationId}
          AND asset.status = 'active'
          AND (
            asset.uploaded_by = ${identity.userId}
            OR (${can(identity, "files:manage")} = true)
            OR (asset.scope_kind = 'organization' AND ${can(identity, "files:read")} = true)
            OR (asset.scope_kind = 'field' AND asset.scope_ref = ${identity.field ?? null})
          )
          AND NOT EXISTS (
            SELECT 1 FROM v9.secretariat_document_files AS file
            INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
            WHERE file.asset_id = asset.id
              AND (
                document.status <> 'final'
                OR document.visibility <> 'publik'
                OR file.revision_no <> (
                  SELECT max(latest.revision_no)
                  FROM v9.secretariat_document_files AS latest
                  WHERE latest.document_id = file.document_id
                )
              )
          )
        ORDER BY asset.created_at DESC
        LIMIT 200
      `);

  // T4 (mandat §D §G): pencarian + filter kelas/format/tahun — SEMUA disaring
  // SETELAH query berlingkup oleh modul murni teruji `dokumen-filter` — tidak
  // pernah melebarkan akses atau membocorkan berkas di luar lingkup.
  const filterState = normalizeFilterState(
    { kelas: kelasParam, format: formatParam, tahun: tahunParam, q: qParam },
    { documentColumnsReady, reviewColumnsReady },
  );
  const kelas = filterState.kelas;
  const files = filterDocuments(semuaFiles, filterState);
  const kelasCount = (key: string) => key === ""
    ? semuaFiles.length
    : semuaFiles.filter((file) => matchesKelas(file, key)).length;
  // Filter "Menunggu review" hanya bermakna bila kolom review ada — jangan tampilkan yang kosong-nyata.
  const kelasFilters = KELAS_FILTERS.filter((item) => item.key !== "review" || reviewColumnsReady);
  const tahunTersedia = availableYears(semuaFiles);
  const filterAktif = !!(filterState.kelas || filterState.format || filterState.tahun || filterState.q);
  // Nama pengunggah (mandat §D "pemilik") — satu query tambahan, tanpa kolom baru.
  const uploaderIds = [...new Set(semuaFiles.map((file) => file.uploaded_by).filter(Boolean))];
  const namaPengunggah = new Map<string, string>();
  if (uploaderIds.length) {
    const namaRows = rowsFromResult<{ id: string; name: string }>(await sql`
      SELECT account.id::text AS id, COALESCE(person.full_name, account.email) AS name
      FROM v9.user_accounts AS account
      LEFT JOIN v9.people AS person ON person.id = account.person_id
      WHERE account.id IN (
        SELECT asset.uploaded_by FROM v9.file_assets AS asset
        WHERE asset.organization_id = ${identity.organizationId}
          AND asset.uploaded_by IS NOT NULL
      )
      LIMIT 1000
    `);
    for (const row of namaRows) namaPengunggah.set(row.id, row.name);
  }
  const queryLink = (overrides: Partial<{ kelas: string; format: string; tahun: string; q: string }>) => {
    const next = { kelas: filterState.kelas, format: filterState.format, tahun: filterState.tahun, q: qParam ?? "", ...overrides };
    const params = new URLSearchParams();
    if (next.kelas) params.set("kelas", next.kelas);
    if (next.format) params.set("format", next.format);
    if (next.tahun) params.set("tahun", next.tahun);
    if (next.q) params.set("q", String(next.q));
    const text = params.toString();
    return text ? `/app/berkas?${text}` : "/app/berkas";
  };

  const totalBytes = files.reduce((sum, file) => sum + file.size_bytes, 0);
  const privateFiles = files.filter((file) => file.scope_kind === "self").length;
  const sharedFiles = files.filter((file) => file.scope_kind !== "self").length;

  return (
    <div className="space-y-5 pb-8">
      <AppBanner
        eyebrow="Ruang dokumen organisasi"
        title="Pusat Berkas"
        lead="Pusat dokumen organisasi: simpan, klasifikasikan, temukan, buka, dan unduh dokumen sesuai lingkup kewenangan — gambar dan video dikelola terpisah melalui Galeri."
        image="/images/komunitas.jpg"
        imageAlt="Anggota organisasi mengelola catatan dan dokumen bersama"
        facts={[`${files.length} berkas dapat diakses`, "Dokumen: PDF/Office/ODF/CSV/ZIP", "Akses dibatasi per akun dan lingkup"]}
        badge={<Badge tone="neutral">Pusat dokumen</Badge>}
      />

      {actionResult === "uploaded" ? (
        <Notice tone="success" title="Berkas tersimpan">Berkas berhasil diunggah ke penyimpanan organisasi.</Notice>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Berkas tersedia</span><FileText size={16} className="text-primary-700" /></div>
          <div className="mt-2 text-[26px] font-bold leading-none tabular-nums text-ink">{files.length}</div>
          <div className="mt-1 text-[10.5px] text-muted">Terbaru · maksimum 200 item</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Ukuran total</span><HardDrive size={16} className="text-primary-700" /></div>
          <div className="mt-2 text-[26px] font-bold leading-none tabular-nums text-ink">{(totalBytes / 1024 / 1024).toFixed(1)} <span className="text-[13px] font-semibold text-muted">MiB</span></div>
          <div className="mt-1 text-[10.5px] text-muted">Akumulasi berkas dalam daftar</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Lingkup akses</span><ShieldCheck size={16} className="text-primary-700" /></div>
          <div className="mt-2 text-[26px] font-bold leading-none tabular-nums text-ink">{privateFiles} <span className="text-[13px] font-semibold text-muted">pribadi</span></div>
          <div className="mt-1 text-[10.5px] text-muted">{sharedFiles} berkas bidang/organisasi</div>
        </Card>
      </div>

      {can(identity, "files:upload") ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
          <Card>
            <CardHeader title="Tambahkan dokumen" subtitle="Unggah dokumen ke ruang pribadi akun Anda, lalu pilih klasifikasinya." action={<UploadCloud size={17} className="text-primary-700" />} />
            <div className="p-4">
              <div className="rounded-[14px] border border-dashed border-[var(--sb-primary-200)] bg-[var(--sb-primary-50)] p-4 sm:p-5">
                <FileUploadField name="asset_id" label="Pilih dokumen" scopeKind="self" category="document" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.odt,.ods,.odp,.zip" documentCenter refreshOnSuccess />
                <p className="mt-2 text-[10px] text-muted2">Maksimal 3 MiB per berkas · PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ODT/ODS/ODP, CSV, atau ZIP. Gambar dan video dikelola melalui Galeri / Media Center. Setiap kontainer ZIP diperiksa strukturnya (path traversal, ZIP bomb, executable, arsip bersarang) — validasi struktur, bukan antivirus. Berkas identik (sha256) terdeteksi sebagai duplikat.</p>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-[12px] font-bold text-ink"><ShieldCheck size={16} className="text-primary-700" /> Perlindungan dokumen</div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">Berkas disimpan secara privat. Tautan unduhan tidak membuka akses umum; sistem memeriksa akun, organisasi, serta lingkup berkas ketika diminta.</p>
            <div className="mt-4 space-y-2 border-t border-line pt-3 text-[10.5px] text-muted2">
              <div className="flex items-center justify-between"><span>Ruang pribadi</span><Badge tone="neutral">Pemilik akun</Badge></div>
              <div className="flex items-center justify-between"><span>Ruang bidang</span><Badge tone="neutral">Anggota bidang</Badge></div>
              <div className="flex items-center justify-between"><span>Ruang organisasi</span><Badge tone="neutral">Hak pengelola</Badge></div>
            </div>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader title="Daftar dokumen" subtitle={filterAktif
          ? `${files.length} dari ${semuaFiles.length} berkas cocok dengan pencarian/filter · diurutkan dari unggahan terbaru`
          : `${files.length} item yang dapat Anda akses · diurutkan dari unggahan terbaru`} action={<Badge tone="neutral">Penyimpanan privat</Badge>} />
        <form method="get" action="/app/berkas" className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-2.5 sm:px-4">
          {filterState.kelas ? <input type="hidden" name="kelas" value={filterState.kelas} /> : null}
          <div className="min-w-[180px] flex-1">
            <label htmlFor="cari-dokumen" className="mb-1 block text-[10px] font-semibold text-ink2">Cari dokumen</label>
            <input id="cari-dokumen" type="search" name="q" defaultValue={qParam ?? ""} maxLength={100} placeholder="Judul, nama berkas, deskripsi, atau penerbit…" className="sb-input w-full text-[11px]" />
          </div>
          <div>
            <label htmlFor="filter-format" className="mb-1 block text-[10px] font-semibold text-ink2">Format</label>
            <select id="filter-format" name="format" defaultValue={filterState.format} className="sb-input text-[11px]">
              {FORMAT_FILTER_OPTIONS.map((item) => <option key={item.key || "semua"} value={item.key}>{item.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="filter-tahun" className="mb-1 block text-[10px] font-semibold text-ink2">Tahun</label>
            <select id="filter-tahun" name="tahun" defaultValue={filterState.tahun} className="sb-input text-[11px]">
              <option value="">Semua tahun</option>
              {tahunTersedia.map((tahun) => <option key={tahun} value={tahun}>{tahun}</option>)}
            </select>
          </div>
          <button type="submit" className="h-9 rounded-lg border border-[var(--sb-primary-300)] bg-[var(--sb-primary-50)] px-3 text-[11px] font-semibold text-primary-800 transition hover:bg-white">Terapkan</button>
          {filterAktif ? <Link href="/app/berkas" className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-[11px] font-semibold text-muted transition hover:text-ink2">Atur ulang</Link> : null}
        </form>
        {documentColumnsReady ? (
          <nav aria-label="Filter klasifikasi dokumen" className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2.5 sm:px-4">
            {kelasFilters.map((item) => {
              const active = kelas === item.key;
              return (
                <Link key={item.key || "semua"} href={queryLink({ kelas: item.key })} aria-current={active ? "true" : undefined} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${active ? "border-[var(--sb-primary-300)] bg-[var(--sb-primary-50)] text-primary-800" : "border-line text-muted hover:border-[var(--sb-primary-200)] hover:text-ink2"}`}>
                  {item.label}
                  <span className="rounded-full bg-white px-1.5 text-[9.5px] tabular-nums text-muted2">{kelasCount(item.key)}</span>
                </Link>
              );
            })}
          </nav>
        ) : (
          <div className="border-b border-line px-3 py-2.5 sm:px-4">
            <p className="text-[10.5px] text-muted2">Klasifikasi dokumen aktif setelah migrasi 0133 diterapkan dengan izin administrator — daftar berjalan dalam mode kompatibilitas.</p>
          </div>
        )}
        {files.length ? (
          <div className="grid gap-2 p-3 sm:p-4">
            {files.map((file) => {
              const canShare = file.uploaded_by === identity.userId || can(identity, "files:manage");
              const mimeType = file.mime_type || "application/octet-stream";
              const printable = mimeType === "application/pdf" || mimeType.startsWith("image/");
              const ImageType = mimeType.startsWith("image/") ? FileImage : mimeType.includes("spreadsheet") ? FileSpreadsheet : FileIcon;
              return (
                <article key={file.id} className="group flex min-w-0 flex-col gap-3 rounded-[13px] border border-line bg-white p-3 transition hover:border-[var(--sb-primary-200)] hover:shadow-[0_8px_24px_-20px_rgba(12,49,27,.45)] sm:flex-row sm:items-center sm:justify-between sm:p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><ImageType size={18} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="break-words text-[12px] font-semibold text-ink">{file.title || file.file_name}</div>
                      {file.description ? <p className="mt-0.5 line-clamp-1 break-words text-[10.5px] text-muted">{file.description}</p> : null}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted2">
                        {documentColumnsReady ? (
                          <Badge tone={file.document_class === "publik" ? "info" : file.document_class === "internal" ? "warning" : "neutral"}>
                            {documentClassLabel(file.document_class)}
                          </Badge>
                        ) : null}
                        {reviewStatusLabel(file.review_status) ? (
                          <Badge tone={file.review_status === "ditolak" ? "danger" : file.review_status === "terbit" ? "success" : "warning"}>
                            {reviewStatusLabel(file.review_status)}
                          </Badge>
                        ) : null}
                        <Badge tone="neutral">{mimeFormatLabel(mimeType)}</Badge>
                        <span>{sizeLabel(file.size_bytes)}</span>
                        <span>{new Date(file.created_at).toLocaleDateString("id-ID")}</span>
                        <span>{new Date(file.created_at).getFullYear()}</span>
                        <span>{file.scope_kind === "self" ? "Pribadi" : file.scope_kind === "field" ? "Bidang" : "Organisasi"}</span>
                        {namaPengunggah.get(file.uploaded_by) ? <span>Diunggah {namaPengunggah.get(file.uploaded_by)}</span> : null}
                        {file.publisher_label ? <span>Penerbit {file.publisher_label}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <Link href={`/api/files/${file.id}`} aria-label={`Unduh ${file.file_name}`} title="Unduh" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink2 transition hover:border-primary-300 hover:bg-[var(--sb-primary-50)] hover:text-primary-800"><Download size={14} /></Link>
                    {printable ? (
                      <Link href={`/app/berkas/${file.id}`} aria-label={`Buka atau cetak ${file.file_name}`} title="Buka / cetak" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink2 transition hover:border-primary-300 hover:bg-[var(--sb-primary-50)] hover:text-primary-800"><Printer size={14} /></Link>
                    ) : null}
                    {canShare ? <FileShareButton fileId={file.id} /> : null}
                  </div>
                  {reviewColumnsReady && file.document_class === "publik" &&
                   file.review_status && file.review_status !== "terbit" &&
                   file.uploaded_by !== identity.userId &&
                   can(identity, "document_center:review") ? (
                    <FileReviewActions fileId={file.id} reviewStatus={file.review_status} />
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-5 py-14 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><FolderOpen size={25} /></div>
            <h2 className="mt-4 text-[14px] font-semibold text-ink">{filterAktif ? "Tidak ada dokumen yang cocok" : "Belum ada berkas"}</h2>
            <p className="mx-auto mt-1 max-w-md text-[11.5px] leading-relaxed text-muted">{filterAktif
              ? "Tidak ada berkas dalam lingkup akses Anda yang cocok dengan pencarian/filter ini. Berkas di luar lingkup Anda memang tidak pernah ditampilkan."
              : "Berkas yang Anda unggah atau lampiran yang dibagikan kepada lingkup Anda akan muncul di sini."}</p>
            {filterAktif ? <Link href="/app/berkas" className="mt-3 inline-flex h-9 items-center rounded-lg border border-line px-3 text-[11px] font-semibold text-ink2 transition hover:border-[var(--sb-primary-300)]">Atur ulang filter</Link> : null}
          </div>
        )}
      </Card>
    </div>
  );
}
