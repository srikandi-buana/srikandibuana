import { Badge, Card, CardHeader, EmptyState, Notice } from "@/components/ui";
import { closeFinanceBooks, reopenFinanceBooks } from "@/app/actions/finance-book-closing";

export interface BookClosingCandidate {
  ratification_id: string;
  reference_no: string;
  title: string;
  date_start: string;
  date_end: string;
}

export interface BookClosingRow {
  id: string;
  reference_no: string;
  ratification_reference: string;
  title: string;
  date_start: string;
  date_end: string;
  status: "closed" | "reopened";
  close_note: string;
  closed_by_name: string;
  closed_at: string;
  reopen_note: string | null;
  reopened_by_name: string | null;
  reopened_at: string | null;
}

/**
 * Tutup buku per periode yang dilaporkan (langkah 23). Penutupan berjangkar
 * pada laporan yang telah disahkan dengan rentang tanggal persis sama; buku
 * yang ditutup mengunci laporan tersebut dan membekukan jurnal pada rentang
 * itu. Pembukaan kembali memerlukan alasan dan dicatat sebagai riwayat.
 */
export function FinanceBookClosing({
  canClose,
  candidates,
  closings,
}: {
  canClose: boolean;
  candidates: BookClosingCandidate[];
  closings: BookClosingRow[];
}) {
  return (
    <Card className="mt-4">
      <CardHeader
        title="Tutup buku & penguncian laporan"
        subtitle="Tersedia untuk laporan yang telah disahkan — buku yang ditutup mengunci laporan dan membekukan jurnal pada rentang yang sama"
      />
      <div className="space-y-4 p-4">
        <Notice tone="info" title="Aturan tutup buku">
          Penutupan hanya untuk periode yang dilaporkan: laporan (LPJ) harus sudah berstatus Sah dengan
          rentang tanggal yang persis sama, dan seluruh jurnal di dalam rentang harus sudah terposting.
          Setelah buku ditutup, laporan dikunci — tidak ada laporan baru yang dapat dibuat atau disahkan
          untuk rentang tersebut, dan jurnal tidak lagi dapat berubah. Buku dapat dibuka kembali dengan
          alasan; penutupan ulang dicatat sebagai riwayat baru (TB-YYYY-NNNNNN).
        </Notice>

        {canClose && candidates.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-[11.5px] font-semibold text-ink">Laporan siap ditutup buku</h3>
            {candidates.map((candidate) => (
              <form
                key={candidate.ratification_id}
                action={closeFinanceBooks}
                className="rounded-lg border border-line bg-paper p-3"
              >
                <input type="hidden" name="ratification_id" value={candidate.ratification_id} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-ink">
                    {candidate.reference_no} · {candidate.title}
                  </span>
                  <Badge tone="neutral">{candidate.date_start} — {candidate.date_end}</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="flex-1 text-[10px] text-ink2">
                    Alasan penutupan
                    <input
                      className="sb-input mt-1 !py-1.5 text-[10.5px]"
                      name="close_note"
                      required
                      minLength={3}
                      maxLength={1000}
                      placeholder="Contoh: Laporan Juni 2026 telah disahkan dan ditandatangani lengkap"
                    />
                  </label>
                  <button type="submit" className="sb-btn sb-btn-primary !h-8 text-[10.5px]">
                    Tutup buku periode ini
                  </button>
                </div>
              </form>
            ))}
          </div>
        ) : canClose ? (
          <p className="text-[11px] text-muted">
            Tidak ada laporan sah yang menunggu penutupan buku. Ajukan dan sahkan laporan (LPJ) terlebih
            dahulu pada bagian Pengesahan formal.
          </p>
        ) : null}

        {closings.length === 0 ? (
          <EmptyState
            title="Belum ada buku yang ditutup"
            body="Riwayat penutupan buku periode yang dilaporkan akan tampil di sini beserta status penguncian laporannya."
          />
        ) : (
          <ul className="divide-y divide-line">
            {closings.map((closing) => (
              <li key={closing.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[11.5px] font-semibold text-ink">
                    {closing.reference_no} · {closing.title}
                  </h3>
                  <Badge tone={closing.status === "closed" ? "warning" : "neutral"}>
                    {closing.status === "closed" ? "Buku ditutup · laporan dikunci" : "Dibuka kembali"}
                  </Badge>
                  <Badge tone="neutral">{closing.date_start} — {closing.date_end}</Badge>
                </div>
                <p className="text-[10.5px] text-muted">
                  Laporan {closing.ratification_reference} · ditutup oleh {closing.closed_by_name} pada {closing.closed_at}
                </p>
                <p className="text-[10.5px] text-ink2">Alasan penutupan: {closing.close_note}</p>
                {closing.reopen_note ? (
                  <p className="text-[10.5px] text-ink2">
                    Dibuka kembali oleh {closing.reopened_by_name} pada {closing.reopened_at} — {closing.reopen_note}
                  </p>
                ) : null}
                {canClose && closing.status === "closed" ? (
                  <form action={reopenFinanceBooks} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="closing_id" value={closing.id} />
                    <label className="flex-1 text-[10px] text-ink2">
                      Alasan pembukaan kembali
                      <input
                        className="sb-input mt-1 !py-1.5 text-[10.5px]"
                        name="reopen_note"
                        required
                        minLength={3}
                        maxLength={1000}
                      />
                    </label>
                    <button type="submit" className="sb-btn sb-btn-outline !h-8 text-[10.5px]">
                      Buka kembali buku
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
