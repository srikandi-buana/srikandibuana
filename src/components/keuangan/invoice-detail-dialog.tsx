'use client';

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { batalkanInvoice, bayarTerminInvoice } from "@/app/actions/finance-invoices";
import type { InvoiceTampil } from "@/lib/invoice-aging";
import { formatDateID, formatIDR } from "@/lib/format";

const labelStatus: Record<InvoiceTampil["status"], string> = {
  terbuka: "Terbuka",
  lunas: "Lunas",
  batal: "Batal",
};

const kelasStatus: Record<InvoiceTampil["status"], string> = {
  terbuka: "bg-[var(--sb-data-gold-soft)] text-[var(--sb-accent-700)]",
  lunas: "bg-[var(--sb-success-bg)] text-success",
  batal: "bg-[var(--sb-danger-bg)] text-danger",
};

export function InvoiceDetailDialog({
  invoice,
  canManage,
  onTutup,
}: {
  invoice: InvoiceTampil;
  canManage: boolean;
  onTutup: () => void;
}) {
  const router = useRouter();
  const [bayarState, bayarAction, memprosesBayar] = useActionState(bayarTerminInvoice, { ok: false, message: "" });
  const [batalState, batalAction, memprosesBatal] = useActionState(batalkanInvoice, { ok: false, message: "" });

  useEffect(() => {
    if (bayarState.ok || batalState.ok) router.refresh();
  }, [bayarState, batalState, router]);

  const adaTerminDibayar = invoice.terms.some((term) => term.paidAt);
  const status = invoice.status;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="invoice-detail-title">
      <div className="flex h-dvh w-full max-w-none flex-col overflow-hidden rounded-none border border-line bg-white shadow-2xl sm:h-auto sm:max-h-[85dvh] sm:max-w-3xl sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="invoice-detail-title" className="text-[13px] font-semibold text-ink">Faktur {invoice.invoiceNo}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${kelasStatus[status]}`}>{labelStatus[status]}</span>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              {invoice.direction === "piutang" ? "Piutang" : "Utang"} · {invoice.counterparty} · {formatDateID(invoice.invoiceDate)}
            </p>
          </div>
          <button type="button" onClick={onTutup} aria-label="Tutup rincian faktur" className="min-h-11 min-w-11 rounded-full text-muted transition hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {!bayarState.ok && bayarState.message ? (
            <p role="alert" className="mb-3 text-[11.5px] text-danger">{bayarState.message}</p>
          ) : null}
          {!batalState.ok && batalState.message ? (
            <p role="alert" className="mb-3 text-[11.5px] text-danger">{batalState.message}</p>
          ) : null}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <dt className="text-[10.5px] font-semibold text-muted">Total</dt>
              <dd className="text-[12px] font-semibold text-ink">{formatIDR(invoice.total)}</dd>
            </div>
            <div>
              <dt className="text-[10.5px] font-semibold text-muted">Sisa tagihan</dt>
              <dd className="text-[12px] font-semibold text-ink">{formatIDR(invoice.sisa)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10.5px] font-semibold text-muted">Catatan</dt>
              <dd className="text-[11px] text-ink2">{invoice.description}</dd>
            </div>
          </dl>

          <section className="mt-5">
            <h3 className="text-[12.5px] font-semibold text-ink">Rincian baris ({invoice.lines.length})</h3>
            <div className="sb-scroll mt-2">
              <table className="sb-table min-w-[520px]">
                <thead>
                  <tr><th>#</th><th>Uraian</th><th className="num">Jumlah</th><th className="num">Harga satuan</th><th className="num">Nilai</th></tr>
                </thead>
                <tbody>
                  {invoice.lines.map((baris) => (
                    <tr key={baris.lineNo}>
                      <td className="text-muted">{baris.lineNo}</td>
                      <td className="text-ink2">{baris.description}</td>
                      <td className="num tabular-nums text-muted">{baris.qty}</td>
                      <td className="num tabular-nums text-muted">{formatIDR(baris.unitPrice)}</td>
                      <td className="num font-semibold tabular-nums text-ink">{formatIDR(baris.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mt-5">
            <h3 className="text-[12.5px] font-semibold text-ink">Jadwal termin & penerimaan cicilan ({invoice.terms.length})</h3>
            <div className="mt-2 space-y-3">
              {invoice.terms.map((term) => (
                <div key={term.id} className="rounded-xl border border-line p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11.5px] font-semibold text-ink">Termin {term.termNo} · jatuh tempo {formatDateID(term.dueDate, "short")}</p>
                      <p className="text-[11px] text-ink2">{formatIDR(term.amount)}</p>
                      {term.paidAt ? (
                        <p className="mt-1 text-[10.5px] font-semibold text-success">
                          Dibayar {formatDateID(term.paidAt.slice(0, 10), "short")}
                          {term.paidNote ? ` · ${term.paidNote}` : ""}
                        </p>
                      ) : null}
                    </div>
                    {term.paidAt ? (
                      <span className="rounded-full bg-[var(--sb-success-bg)] px-2.5 py-0.5 text-[10px] font-semibold text-success">Dibayar</span>
                    ) : (
                      <span className="rounded-full bg-[var(--sb-data-gold-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--sb-accent-700)]">Belum dibayar</span>
                    )}
                  </div>
                  {!term.paidAt && canManage && status === "terbuka" ? (
                    <form action={bayarAction} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input type="hidden" name="term_id" value={term.id} />
                      <label className="flex-1">
                        <span className="sr-only">Catatan pembayaran termin {term.termNo}</span>
                        <input name="paid_note" maxLength={200} placeholder="Catatan pembayaran (opsional)" className="sb-input" />
                      </label>
                      <button type="submit" disabled={memprosesBayar} className="sb-btn sb-btn-primary min-h-11">
                        {memprosesBayar ? "Menyimpan…" : "Tandai dibayar"}
                      </button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          {canManage && status === "terbuka" ? (
            <section className="mt-5 rounded-xl border border-line bg-[var(--sb-danger-bg)]/40 p-4">
              <h3 className="text-[12.5px] font-semibold text-ink">Pembatalan faktur</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Faktur yang sudah menerima cicilan tidak dapat dibatalkan. Pembatalan tidak menghapus catatan — faktur ditandai batal.
              </p>
              <form action={batalAction} className="mt-3">
                <input type="hidden" name="invoice_id" value={invoice.id} />
                <button type="submit" disabled={memprosesBatal || adaTerminDibayar} className="sb-btn sb-btn-outline min-h-11">
                  {memprosesBatal ? "Membatalkan…" : "Batalkan faktur ini"}
                </button>
                {adaTerminDibayar ? (
                  <p className="mt-2 text-[10.5px] text-danger">Tombol dinonaktifkan karena sudah ada termin yang dibayar.</p>
                ) : null}
              </form>
            </section>
          ) : null}

          <div className="mt-5 flex justify-end border-t border-line pt-4">
            <button type="button" onClick={onTutup} className="sb-btn sb-btn-outline min-h-11">Tutup</button>
          </div>
        </div>
      </div>
    </div>
  );
}
