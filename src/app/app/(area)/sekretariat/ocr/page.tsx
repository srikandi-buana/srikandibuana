import type { Metadata } from "next";
import { FileScan } from "lucide-react";
import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { konfigurasiLLM } from "@/lib/llm";
import { formatDateID } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";
import { OcrPanel } from "./ocr-panel";

export const metadata: Metadata = { title: "OCR Dokumen (KTP/Akta)" };

/**
 * OCR dokumen KTP/Akta (langkah 44) — unggah foto, ekstraksi AI, tinjau,
 * simpan sebagai data orang secara otomatis.
 *
 * Kejujuran: kolom tak terbaca dibiarkan kosong (bukan ditebak); setiap
 * ekstraksi tercatat di `v9.document_ocr_runs` dengan status apa adanya;
 * penyimpanan tetap melalui tinjauan petugas.
 */
export default async function OcrDokumenPage() {
  const identity = await requireIdentity("secretariat:read");
  const sql = getV9Sql();

  const riwayat = rowsFromResult<{
    id: string;
    document_kind: string;
    file_name: string;
    status: string;
    detail: string | null;
    person_id: string | null;
    created_at: string;
  }>(await sql`
    SELECT id::text AS id, document_kind, file_name, status, detail,
      person_id::text AS person_id, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
    FROM v9.document_ocr_runs
    WHERE organization_id = ${identity.organizationId}
    ORDER BY created_at DESC
    LIMIT 6
  `);

  const aiReady = konfigurasiLLM() !== null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="OCR Dokumen (KTP/Akta)"
        description="Unggah foto KTP atau Akta Kelahiran untuk mengisi data secara otomatis. Hasil ekstraksi AI wajib ditinjau petugas — kolom yang tidak terbaca dibiarkan kosong, tidak ditebak."
      />

      {!aiReady ? (
        <div className="mb-5">
          <Notice tone="warning" title="Asisten AI belum dikonfigurasi">
            Ekstraksi OCR memerlukan layanan AI ber-visi (AI_API_KEY). Sebelum dikonfigurasi, setiap percobaan akan
            dilaporkan sebagai tidak tersedia — bukan hasil karangan.
          </Notice>
        </div>
      ) : null}

      <OcrPanel dapatSimpan={can(identity, "membership:activate")} />

      <div className="mt-5">
        <Card>
          <CardHeader title="Riwayat ekstraksi" subtitle="Enam percobaan terakhir — status tercatat apa adanya." />
          {riwayat.length === 0 ? (
            <EmptyState
              icon={<FileScan size={20} aria-hidden />}
              title="Belum ada percobaan ekstraksi"
              body="Unggah foto KTP atau Akta Kelahiran pada panel di atas untuk memulai."
            />
          ) : (
            <ul className="flex flex-col gap-2 px-4 pb-4">
              {riwayat.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line px-3.5 py-2.5">
                  <Badge tone={r.status === "sent" ? "success" : r.status === "failed" ? "danger" : "warning"}>
                    {r.status === "sent" ? "Berhasil" : r.status === "failed" ? "Gagal" : "Tidak tersedia"}
                  </Badge>
                  <span className="text-[12px] font-semibold text-ink">{r.document_kind.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{r.file_name}</span>
                  <span className="text-[11px] text-muted2">{formatDateID(r.created_at)}</span>
                  {r.person_id ? <Badge tone="accent">Diterapkan ke data orang</Badge> : null}
                  {r.detail ? <span className="w-full text-[11px] text-amber-700">{r.detail}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
