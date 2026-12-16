"use client";

import { useState } from "react";
import { Badge, Notice } from "@/components/ui";
import {
  cancelFinanceReportRatification,
  createFinanceReportRatification,
  signFinanceReportRatification,
} from "@/app/actions/finance-report-ratification";

export interface ReportSignerSeat {
  position: number;
  role_label: string;
  signer_user_id: string;
  signer_name: string;
}

export interface ReportSignatureRow {
  position: number;
  role_label: string;
  signer_name: string;
  signed_at: string;
}

export interface ReportRatificationRow {
  id: string;
  reference_no: string;
  title: string;
  date_start: string;
  date_end: string;
  status: "collecting" | "ratified" | "cancelled";
  created_by_name: string;
  created_at: string;
  ratified_at: string | null;
  cancel_note: string | null;
  locked_reference: string | null;
  snapshot_summary: {
    revenue_total: string;
    expense_total: string;
    surplus: string;
    posted_journal_count: number;
  };
  snapshot_revenues: { account_code: string; account_name: string; balance: string }[];
  snapshot_expenses: { account_code: string; account_name: string; balance: string }[];
  signatures: ReportSignatureRow[];
}

const statusLabel: Record<ReportRatificationRow["status"], string> = {
  collecting: "Menunggu tanda tangan",
  ratified: "Sah — terkumpul",
  cancelled: "Dibatalkan",
};

const statusTone: Record<ReportRatificationRow["status"], "warning" | "success" | "neutral"> = {
  collecting: "warning",
  ratified: "success",
  cancelled: "neutral",
};

function rupiah(value: string | number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export function FinanceReportRatification({
  canPrepare,
  currentUserId,
  signers,
  ratifications,
}: {
  canPrepare: boolean;
  currentUserId: string;
  signers: ReportSignerSeat[];
  ratifications: ReportRatificationRow[];
}) {
  const [cancelFor, setCancelFor] = useState("");
  const [cancelNote, setCancelNote] = useState("");
  const [title, setTitle] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  return (
    <div className="mt-4 space-y-4">
      {signers.length === 0 ? (
        <Notice tone="warning" title="Pengesahan formal belum ditetapkan (Bab 28)">
          Siapa penandatangan laporan keuangan formal adalah keputusan kebijakan organisasi (Bab 28)
          yang belum ditetapkan. Pengurus mengisi konfigurasi penandatangan pada halaman
          Kontrol Akuntansi; setelah dikonfigurasi, laporan dapat diajukan untuk pengesahan.
        </Notice>
      ) : (
        <Notice tone="info" title="Pengesahan formal laporan keuangan">
          Laporan diajukan dengan angka yang dibekukan sebagai snapshot, lalu ditandatangani oleh
          penandatangan yang dikonfigurasi pengurus. Setelah seluruh tanda tangan terkumpul,
          laporan berstatus sah dan angkanya tidak lagi berubah.
        </Notice>
      )}

      {canPrepare && signers.length > 0 ? (
        <form action={createFinanceReportRatification} className="rounded-lg border border-line bg-paper p-4">
          <h3 className="text-[11.5px] font-semibold text-ink">Ajukan laporan untuk pengesahan</h3>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="lpj-title" className="mb-1 block text-[10px] font-semibold text-ink2">Judul laporan</label>
              <input
                id="lpj-title"
                name="title"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Contoh: Laporan Keuangan Desember 2026"
                className="sb-input !w-[240px] !py-1.5 text-[10.5px]"
              />
            </div>
            <div>
              <label htmlFor="lpj-start" className="mb-1 block text-[10px] font-semibold text-ink2">Dari tanggal</label>
              <input
                id="lpj-start"
                name="date_start"
                type="date"
                required
                value={dateStart}
                onChange={(event) => setDateStart(event.target.value)}
                className="sb-input !w-[150px] !py-1.5 text-[10.5px]"
              />
            </div>
            <div>
              <label htmlFor="lpj-end" className="mb-1 block text-[10px] font-semibold text-ink2">Sampai tanggal</label>
              <input
                id="lpj-end"
                name="date_end"
                type="date"
                required
                value={dateEnd}
                onChange={(event) => setDateEnd(event.target.value)}
                className="sb-input !w-[150px] !py-1.5 text-[10.5px]"
              />
            </div>
            <button type="submit" className="sb-btn-primary !px-3 !py-1.5 text-[10.5px]">Ajukan</button>
          </div>
          <p className="mt-2 text-[10px] text-muted2">
            Angka laporan (pendapatan, beban, surplus, posisi neraca) dibekukan saat pengajuan.
          </p>
        </form>
      ) : null}

      {ratifications.length === 0 ? (
        <div className="rounded-lg border border-line px-4 py-5 text-[11px] text-muted2">
          Belum ada laporan yang diajukan untuk pengesahan formal.
        </div>
      ) : (
        ratifications.map((item) => {
          const signedPositions = new Set(item.signatures.map((signature) => signature.position));
          return (
            <article key={item.id} className="rounded-lg border border-line">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold text-muted2">{item.reference_no}</span>
                    <Badge tone={statusTone[item.status]}>{statusLabel[item.status]}</Badge>
                    {item.locked_reference ? (
                      <Badge tone="warning">Dikunci · buku ditutup ({item.locked_reference})</Badge>
                    ) : null}
                  </div>
                  <h3 className="mt-1 text-[12.5px] font-semibold text-ink">{item.title}</h3>
                  <div className="mt-0.5 text-[10px] text-muted2">
                    Periode {item.date_start} s.d. {item.date_end} · diajukan {item.created_by_name} · {item.created_at}
                    {item.ratified_at ? ` · disahkan ${item.ratified_at}` : ""}
                  </div>
                  {item.cancel_note ? (
                    <div className="mt-0.5 text-[10px] text-muted2">Alasan pembatalan: {item.cancel_note}</div>
                  ) : null}
                </div>
                <div className="text-right text-[10.5px] tabular-nums">
                  <div>Surplus: <span className="font-semibold text-ink">{rupiah(item.snapshot_summary.surplus)}</span></div>
                  <div className="text-muted2">Pendapatan {rupiah(item.snapshot_summary.revenue_total)}</div>
                  <div className="text-muted2">Beban {rupiah(item.snapshot_summary.expense_total)}</div>
                  <div className="text-muted2">{item.snapshot_summary.posted_journal_count} jurnal terposting</div>
                </div>
              </div>

              <div className="px-4 py-3">
                <h4 className="text-[10.5px] font-semibold text-ink2">Tanda tangan pengesahan</h4>
                <ul className="mt-2 space-y-1.5">
                  {signers.map((seat) => {
                    const signature = item.signatures.find((row) => row.position === seat.position);
                    const canSign = item.status === "collecting" && seat.signer_user_id === currentUserId && !signature;
                    return (
                      <li key={seat.position} className="flex flex-wrap items-center gap-2 text-[10.5px]">
                        <span className="w-[110px] font-semibold text-ink2">{seat.role_label}</span>
                        {signature ? (
                          <span className="text-primary-700">
                            ✓ {signature.signer_name} · {signature.signed_at}
                          </span>
                        ) : (
                          <span className="text-muted2">
                            {seat.signer_name} — menunggu
                            {canSign ? (
                              <form action={signFinanceReportRatification} className="ml-2 inline">
                                <input type="hidden" name="ratification_id" value={item.id} />
                                <input type="hidden" name="position" value={seat.position} />
                                <button type="submit" className="sb-btn-primary !px-2 !py-0.5 text-[10px]">
                                  Tandatangani
                                </button>
                              </form>
                            ) : null}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {item.status === "collecting" && signedPositions.size > 0 ? (
                  <div className="mt-1.5 text-[10px] text-muted2">
                    {signedPositions.size} dari {signers.length} tanda tangan terkumpul.
                  </div>
                ) : null}
              </div>

              <details className="border-t border-line">
                <summary className="cursor-pointer px-4 py-2.5 text-[10.5px] font-semibold text-primary-800">
                  Rincian angka laporan (snapshot)
                </summary>
                <div className="grid gap-3 border-t border-line px-4 py-3 md:grid-cols-2">
                  <div>
                    <h5 className="text-[10px] font-bold uppercase tracking-wide text-muted">Pendapatan</h5>
                    <ul className="mt-1.5 space-y-1">
                      {item.snapshot_revenues.length ? item.snapshot_revenues.map((row) => (
                        <li key={row.account_code} className="flex justify-between gap-2 text-[10.5px] tabular-nums">
                          <span className="text-ink2">{row.account_code} · {row.account_name}</span>
                          <span>{rupiah(row.balance)}</span>
                        </li>
                      )) : <li className="text-[10.5px] text-muted2">Tidak ada.</li>}
                    </ul>
                  </div>
                  <div>
                    <h5 className="text-[10px] font-bold uppercase tracking-wide text-muted">Beban</h5>
                    <ul className="mt-1.5 space-y-1">
                      {item.snapshot_expenses.length ? item.snapshot_expenses.map((row) => (
                        <li key={row.account_code} className="flex justify-between gap-2 text-[10.5px] tabular-nums">
                          <span className="text-ink2">{row.account_code} · {row.account_name}</span>
                          <span>{rupiah(row.balance)}</span>
                        </li>
                      )) : <li className="text-[10.5px] text-muted2">Tidak ada.</li>}
                    </ul>
                  </div>
                </div>
              </details>

              {item.status === "collecting" && canPrepare ? (
                <div className="border-t border-line px-4 py-3">
                  {cancelFor === item.id ? (
                    <form action={cancelFinanceReportRatification} className="flex flex-wrap items-center gap-1.5">
                      <input type="hidden" name="ratification_id" value={item.id} />
                      <input
                        name="cancel_note"
                        required
                        minLength={3}
                        maxLength={500}
                        value={cancelNote}
                        onChange={(event) => setCancelNote(event.target.value)}
                        placeholder="Alasan pembatalan"
                        className="sb-input !w-[240px] !py-1 text-[10.5px]"
                      />
                      <button type="submit" className="sb-btn-primary !px-2 !py-1 text-[10px]">Simpan</button>
                      <button type="button" className="sb-btn-ghost !px-2 !py-1 text-[10px]" onClick={() => setCancelFor("")}>Batal</button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="sb-btn-ghost !px-2 !py-1 text-[10px]"
                      onClick={() => { setCancelFor(item.id); setCancelNote(""); }}
                    >
                      Batalkan pengajuan
                    </button>
                  )}
                </div>
              ) : null}
            </article>
          );
        })
      )}
    </div>
  );
}
