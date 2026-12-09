import type { Metadata } from "next";
import Link from "next/link";
import { Download, FileCheck2, FolderOpen } from "lucide-react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { formatDateID } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dokumen" };

interface PengurusDocument {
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

const categories = [
  { value: "", label: "Semua" },
  { value: "laporan", label: "Laporan" },
  { value: "sk", label: "SK" },
  { value: "sop", label: "SOP" },
  { value: "surat", label: "Surat" },
  { value: "notulen", label: "Notulen" },
  { value: "publikasi", label: "Publikasi" },
];

function sizeLabel(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Halaman Dokumen publik — pindah ke lingkup dashboard (pengurus) per
 * permintaan 2026-12-09. Menampilkan dokumen resmi yang sudah final dan
 * diklasifikasikan publik; pengelolaan penuh (draf, revisi, arsip) tetap di
 * aplikasi Sekretariat.
 */
export default async function DokumenPengurusPage({
  searchParams,
}: {
  searchParams: Promise<{ kategori?: string }>;
}) {
  await requireIdentity("secretariat:read");
  const { kategori } = await searchParams;
  const selectedCategory = categories.some((item) => item.value === kategori) ? (kategori ?? "") : "";

  const sql = getV9Sql();
  const documents = rowsFromResult<PengurusDocument>(await sql`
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
        ${selectedCategory} = ''
        OR lower(document.category) = ${selectedCategory}
      )
    ORDER BY document.document_date DESC, document.created_at DESC
    LIMIT 200
  `);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Aplikasi"
        title="Dokumen"
        description="Dokumen resmi yang sudah final dan diklasifikasikan untuk publik — kini berada di lingkup dashboard (pengurus). Pengelolaan draf, revisi, dan arsip tetap di aplikasi Sekretariat."
      />

      <div className="mt-1 flex flex-wrap gap-2">
        {categories.map((item) => (
          <Link
            key={item.value || "all"}
            href={item.value ? `/app/dokumen?kategori=${item.value}` : "/app/dokumen"}
            className={`sb-chip ${selectedCategory === item.value ? "!border-primary-600 !bg-primary-50 !text-primary-800" : ""}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <Card className="mt-5">
        <CardHeader
          title="Daftar dokumen"
          subtitle={`${documents.length} dokumen final & publik tersedia`}
          action={<Badge tone="success"><FileCheck2 size={11} className="mr-1 inline align-[-1px]" /> Final & publik</Badge>}
        />
        {documents.length ? (
          <div className="sb-scroll">
            <table className="sb-table min-w-[760px]">
              <thead>
                <tr>
                  <th>Nomor / referensi</th>
                  <th>Judul</th>
                  <th>Kategori</th>
                  <th>Tanggal</th>
                  <th>Berkas</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => (
                  <tr key={document.id}>
                    <td>
                      <div className="font-mono text-[11px] text-muted">{document.number ?? "—"}</div>
                      <div className="mt-1 font-mono text-[9.5px] text-muted2">{document.reference_no}</div>
                    </td>
                    <td>
                      <div className="font-medium text-ink">{document.title}</div>
                      <div className="mt-1 text-[10.5px] text-muted">Pemilik: {document.owner_label}</div>
                    </td>
                    <td><Badge tone="neutral">{document.category}</Badge></td>
                    <td className="whitespace-nowrap text-muted">{formatDateID(document.document_date)}</td>
                    <td>
                      <Link
                        href={`/api/secretariat/documents/${document.id}/file`}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary-700"
                      >
                        <Download size={12} /> Unduh
                      </Link>
                      <div className="mt-1 text-[10px] text-muted2">{document.file_name} · {sizeLabel(document.size_bytes)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-12">
            <EmptyState
              icon={<FolderOpen size={22} />}
              title="Belum ada dokumen publik"
              body="Dokumen tampil setelah Sekretariat memfinalkan dan membukanya untuk publik melalui aplikasi Sekretariat."
            />
          </div>
        )}
      </Card>

      <div className="mt-5">
        <Notice tone="info" title="Kelas dokumen">
          Dokumen internal dan terbatas tidak ditampilkan di halaman ini — aksesnya tetap
          diatur per dokumen pada aplikasi Sekretariat.
        </Notice>
      </div>
    </div>
  );
}
