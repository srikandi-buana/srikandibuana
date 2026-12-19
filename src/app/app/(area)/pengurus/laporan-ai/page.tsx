import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { konfigurasiLLM } from "@/lib/llm";
import { formatDateID } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";
import { DrafPanel } from "./draf-panel";

export const metadata: Metadata = { title: "Penyusun Laporan (AI)" };

/**
 * Bantuan AI untuk penyusunan laporan (langkah 45) — draf narasi laporan
 * organisasi disusun dari ringkasan data nyata, lalu disunting petugas.
 *
 * Kejujuran: angka berasal dari basis data (bukan karangan AI); kegagalan
 * layanan AI tercatat apa adanya pada draf (`ai_status`); draf wajib ditinjau.
 */
export default async function PenyusunLaporanPage() {
  const identity = await requireIdentity("organization:read");
  const sql = getV9Sql();
  const sekarang = new Date();

  const riwayat = rowsFromResult<{
    id: string;
    title: string;
    period_label: string;
    ai_status: string;
    ai_detail: string | null;
    updated_at: string;
  }>(await sql`
    SELECT id::text AS id, title, period_label, ai_status, ai_detail,
      to_char(updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at
    FROM v9.report_drafts
    WHERE organization_id = ${identity.organizationId} AND user_id = ${identity.userId}
    ORDER BY updated_at DESC
    LIMIT 5
  `);

  const aiReady = konfigurasiLLM() !== null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Kecerdasan (AI)"
        title="Penyusun Laporan (AI)"
        description="Susun draf laporan organisasi dari ringkasan data sistem (anggota, kegiatan, keuangan, panen), lalu sunting sebelum digunakan. AI hanya merangkai angka yang ada — tidak mengarang."
      />

      {!aiReady ? (
        <div className="mb-5">
          <Notice tone="warning" title="Asisten AI belum dikonfigurasi">
            Penyusunan draf memerlukan AI_API_KEY di server. Sebelum dikonfigurasi, setiap percobaan dilaporkan
            sebagai tidak tersedia — bukan draf karangan.
          </Notice>
        </div>
      ) : null}

      <DrafPanel bulanAwal={sekarang.getUTCMonth() + 1} tahunAwal={sekarang.getUTCFullYear()} />

      <div className="mt-5">
        <Card>
          <CardHeader title="Draf terakhir" subtitle="Lima draf yang Anda susun — status AI tercatat apa adanya." />
          {riwayat.length === 0 ? (
            <EmptyState
              icon={<FileText size={20} aria-hidden />}
              title="Belum ada draf laporan"
              body="Pilih periode pada panel di atas lalu susun draf dengan AI untuk memulai."
            />
          ) : (
            <ul className="flex flex-col gap-2 px-4 pb-4">
              {riwayat.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line px-3.5 py-2.5">
                  <Badge tone={r.ai_status === "sent" ? "success" : r.ai_status === "failed" ? "danger" : "warning"}>
                    {r.ai_status === "sent" ? "Disusun AI" : r.ai_status === "failed" ? "AI gagal" : "AI tidak tersedia"}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-ink">{r.title}</span>
                  <span className="text-[11px] text-muted2">{r.period_label}</span>
                  <span className="text-[11px] text-muted2">{formatDateID(r.updated_at)}</span>
                  {r.ai_detail ? <span className="w-full text-[11px] text-amber-700">{r.ai_detail}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
