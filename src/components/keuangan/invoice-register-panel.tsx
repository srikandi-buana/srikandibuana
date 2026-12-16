'use client';

import { useState } from "react";
import { InvoiceDetailDialog } from "@/components/keuangan/invoice-detail-dialog";
import { InvoiceFormDialog } from "@/components/keuangan/invoice-form-dialog";
import type { InvoiceTampil, PihakTampil, UmurTagihan } from "@/lib/invoice-aging";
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

function AgingChips({ arah, ringkasan }: { arah: string; ringkasan: UmurTagihan }) {
  const kartu: { label: string; nilai: number }[] = [
    { label: "Belum jatuh tempo", nilai: ringkasan.belumJatuhTempo },
    { label: "Terlambat 0–30 hari", nilai: ringkasan.terlambat0_30 },
    { label: "Terlambat 31–60 hari", nilai: ringkasan.terlambat31_60 },
    { label: "Terlambat 61–90 hari", nilai: ringkasan.terlambat61_90 },
    { label: "Terlambat >90 hari", nilai: ringkasan.terlambat90Lebih },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[12.5px] font-semibold text-ink">Umur {arah}</h3>
        <p className="text-[11px] text-muted">
          Sisa tagihan: <span className="font-semibold text-ink2">{formatIDR(ringkasan.sisa)}</span>
        </p>
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {kartu.map((item) => (
          <li key={item.label} className="rounded-xl border border-line px-3 py-2">
            <p className="text-[10px] font-semibold text-muted">{item.label}</p>
            <p className="mt-0.5 text-[11.5px] font-semibold text-ink">{formatIDR(item.nilai)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function InvoiceRegisterPanel({
  invoices,
  ringkasan,
  perPihak,
  canManage,
}: {
  invoices: InvoiceTampil[];
  ringkasan: { piutang: UmurTagihan; utang: UmurTagihan };
  perPihak: PihakTampil[];
  canManage: boolean;
}) {
  const [membuat, setMembuat] = useState(false);
  const [dipilih, setDipilih] = useState<InvoiceTampil | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">Faktur & tagihan pihak ketiga</h2>
            <p className="mt-1.5 max-w-3xl text-[11px] leading-relaxed text-muted">
              Catatan faktur tidak mengubah saldo buku besar — saldo tetap dihitung dari jurnal terposting.
              Sub-ledger ini mencatat rincian per tagihan, jatuh tempo termin, dan penerimaan cicilan.
            </p>
          </div>
          {canManage ? (
            <button type="button" onClick={() => setMembuat(true)} className="sb-btn sb-btn-primary min-h-11">
              Catat faktur
            </button>
          ) : null}
        </div>
        {membuat ? <InvoiceFormDialog onTutup={() => setMembuat(false)} /> : null}
      </div>

      <div className="space-y-4 rounded-xl border border-line bg-white p-4 sm:p-5">
        <AgingChips arah="piutang" ringkasan={ringkasan.piutang} />
        <AgingChips arah="utang" ringkasan={ringkasan.utang} />
      </div>

      <div>
        <h3 className="text-[12.5px] font-semibold text-ink">Ringkasan per pihak</h3>
        {perPihak.length ? (
          <div className="sb-scroll mt-2">
            <table className="sb-table min-w-[720px]">
              <thead>
                <tr>
                  <th>Pihak</th><th>Arah</th><th className="num">Faktur</th><th className="num">Nilai</th><th className="num">Sisa</th><th className="num">Keterlambatan terlama</th>
                </tr>
              </thead>
              <tbody>
                {perPihak.map((baris) => (
                  <tr key={`${baris.direction}-${baris.pihak}`}>
                    <td className="font-semibold text-ink">{baris.pihak}</td>
                    <td className="text-muted">{baris.direction === "piutang" ? "Piutang" : "Utang"}</td>
                    <td className="num tabular-nums text-muted">{baris.jumlahFaktur}</td>
                    <td className="num tabular-nums text-ink2">{formatIDR(baris.total)}</td>
                    <td className="num font-semibold tabular-nums text-ink">{formatIDR(baris.sisa)}</td>
                    <td className="num tabular-nums text-muted">{baris.terlambatTerlama > 0 ? `${baris.terlambatTerlama} hari` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 rounded-xl border border-line bg-white px-4 py-6 text-[11px] text-muted">
            Belum ada faktur tercatat untuk pihak mana pun.
          </p>
        )}
      </div>

      <div>
        <h3 className="text-[12.5px] font-semibold text-ink">Daftar faktur ({invoices.length})</h3>
        {invoices.length ? (
          <div className="sb-scroll mt-2">
            <table className="sb-table min-w-[880px]">
              <thead>
                <tr>
                  <th>Nomor</th><th>Tanggal</th><th>Pihak</th><th>Arah</th><th className="num">Nilai</th><th className="num">Sisa</th><th>Status</th><th className="num">Rincian</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="font-semibold text-ink">{invoice.invoiceNo}</td>
                    <td className="text-muted">{formatDateID(invoice.invoiceDate, "short")}</td>
                    <td className="text-ink2">{invoice.counterparty}</td>
                    <td className="text-muted">{invoice.direction === "piutang" ? "Piutang" : "Utang"}</td>
                    <td className="num tabular-nums text-ink2">{formatIDR(invoice.total)}</td>
                    <td className="num font-semibold tabular-nums text-ink">{formatIDR(invoice.sisa)}</td>
                    <td>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${kelasStatus[invoice.status]}`}>
                        {labelStatus[invoice.status]}
                      </span>
                    </td>
                    <td className="num">
                      <button
                        type="button"
                        onClick={() => setDipilih(invoice)}
                        className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[10px]"
                      >
                        Lihat rincian
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 rounded-xl border border-line bg-white px-4 py-6 text-[11px] text-muted">
            Belum ada faktur tercatat.
          </p>
        )}
      </div>

      {dipilih ? <InvoiceDetailDialog invoice={dipilih} canManage={canManage} onTutup={() => setDipilih(null)} /> : null}
    </div>
  );
}
