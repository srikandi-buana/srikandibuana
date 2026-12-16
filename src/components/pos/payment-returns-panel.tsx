"use client";

import { AlertTriangle, BadgeCheck, RotateCcw, Undo2 } from "lucide-react";
import {
  batalkanPengembalianPembayaran,
  bukaSengketaPembayaran,
  catatPengembalianPembayaran,
  selesaikanSengketaPembayaran,
} from "@/app/actions/business-payment-returns";
import {
  dapatDibalik,
  labelJenisPengembalian,
  labelStatusPengembalian,
  labelStatusSengketa,
  sisaPengembalian,
  type CatatanPengembalian,
  type JenisPengembalian,
  type StatusPengembalian,
  type StatusSengketa,
} from "@/lib/payment-returns";
import { formatIDR } from "@/lib/format";

export interface PengembalianTampil {
  id: string;
  referenceNo: string;
  kind: JenisPengembalian;
  amount: number;
  reason: string;
  status: StatusPengembalian;
  createdAt: string;
}

export interface SengketaTampil {
  id: string;
  referenceNo: string;
  reason: string;
  status: StatusSengketa;
  resolutionNote: string | null;
  createdAt: string;
}

const kelasStatusPengembalian: Record<StatusPengembalian, string> = {
  tercatat: "bg-[var(--sb-data-gold-soft)] text-[var(--sb-accent-700)]",
  dibatalkan: "bg-[var(--sb-danger-bg)] text-danger",
};

const kelasStatusSengketa: Record<StatusSengketa, string> = {
  terbuka: "bg-[var(--sb-danger-bg)] text-danger",
  diselesaikan: "bg-[var(--sb-success-bg)] text-success",
  ditolak: "bg-paper text-muted",
};

function tanggalPendek(nilai: string): string {
  return nilai.slice(0, 10);
}

export function PaymentReturnsPanel({
  paymentId,
  paymentAmount,
  linkedJournal,
  refunds,
  disputes,
  canManage,
}: {
  paymentId: string;
  paymentAmount: number;
  linkedJournal: string | null;
  refunds: PengembalianTampil[];
  disputes: SengketaTampil[];
  canManage: boolean;
}) {
  const catatan: CatatanPengembalian[] = refunds.map((item) => ({
    kind: item.kind,
    amount: item.amount,
    status: item.status,
  }));
  const sisa = sisaPengembalian(paymentAmount, catatan);
  const bolehDibalik = dapatDibalik(paymentAmount, Boolean(linkedJournal), catatan);
  const sengketaTerbuka = disputes.some((item) => item.status === "terbuka");

  return (
    <div className="no-print mt-5 space-y-4">
      <section className="rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
              <RotateCcw size={14} /> Pengembalian dana & pembalikan penerimaan
            </h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
              Uang yang dikembalikan kepada pelanggan atau pembalikan kuitansi yang belum dibukukan.
              Catatan register tidak mengubah saldo buku besar.
            </p>
          </div>
          <span className="rounded-full bg-paper px-2.5 py-1 text-[10px] font-semibold text-muted">
            Sisa dapat dikembalikan {formatIDR(sisa)}
          </span>
        </div>

        {refunds.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {refunds.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5">
                <div>
                  <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ink">
                    <span className="font-mono">{item.referenceNo}</span>
                    <span className="text-muted">· {labelJenisPengembalian[item.kind]}</span>
                    <span className="tabular-nums">{formatIDR(item.amount)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${kelasStatusPengembalian[item.status]}`}>
                      {labelStatusPengembalian[item.status]}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted">{item.reason} · {tanggalPendek(item.createdAt)}</p>
                </div>
                {canManage && item.status === "tercatat" ? (
                  <form action={batalkanPengembalianPembayaran}>
                    <input type="hidden" name="payment_id" value={paymentId} />
                    <input type="hidden" name="refund_id" value={item.id} />
                    <button type="submit" className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[10px]">
                      <Undo2 size={12} /> Batalkan catatan
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-line px-4 py-3 text-[10.5px] text-muted">
            Belum ada pengembalian dana atau pembalikan penerimaan untuk kuitansi ini.
          </p>
        )}

        {canManage ? (
          <details className="border-t border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-[10.5px] font-semibold text-ink2">
              <span>Catat pengembalian / pembalikan</span>
              <span className="tabular-nums text-muted">{formatIDR(sisa)} tersedia</span>
            </summary>
            <form action={catatPengembalianPembayaran} className="grid gap-2 border-t border-line bg-paper p-3 sm:grid-cols-2">
              <input type="hidden" name="payment_id" value={paymentId} />
              <div>
                <label htmlFor={`return-kind-${paymentId}`} className="mb-1 block text-[10px] font-semibold text-muted">Jenis catatan</label>
                <select id={`return-kind-${paymentId}`} name="kind" required defaultValue="pengembalian_dana" className="sb-input !h-9 text-[10.5px]">
                  <option value="pengembalian_dana">Pengembalian dana (sebagian/penuh)</option>
                  <option value="pembalikan_penerimaan" disabled={!bolehDibalik}>
                    Pembalikan penerimaan (nilai kuitansi penuh)
                  </option>
                </select>
              </div>
              <div>
                <label htmlFor={`return-amount-${paymentId}`} className="mb-1 block text-[10px] font-semibold text-muted">Nilai (rupiah)</label>
                <input
                  id={`return-amount-${paymentId}`}
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder={String(paymentAmount)}
                  className="sb-input !h-9 text-right tabular-nums text-[10.5px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={`return-reason-${paymentId}`} className="mb-1 block text-[10px] font-semibold text-muted">Alasan pengembalian</label>
                <input
                  id={`return-reason-${paymentId}`}
                  name="reason"
                  required
                  minLength={3}
                  maxLength={500}
                  placeholder="Contoh: barang tidak sesuai pesanan"
                  className="sb-input !h-9 text-[10.5px]"
                />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="sb-btn sb-btn-primary min-h-11">
                  Simpan catatan pengembalian
                </button>
              </div>
            </form>
          </details>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
              <AlertTriangle size={14} /> Sengketa transaksi POS
            </h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
              Tandai transaksi yang disengketakan. Kuitansi dengan sengketa terbuka tidak dapat
              ditautkan ke jurnal sampai sengketa diselesaikan.
            </p>
          </div>
          {sengketaTerbuka ? (
            <span className="rounded-full bg-[var(--sb-danger-bg)] px-2.5 py-1 text-[10px] font-semibold text-danger">
              Sengketa terbuka
            </span>
          ) : null}
        </div>

        {disputes.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {disputes.map((item) => (
              <li key={item.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ink">
                      <span className="font-mono">{item.referenceNo}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${kelasStatusSengketa[item.status]}`}>
                        {labelStatusSengketa[item.status]}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted">{item.reason} · {tanggalPendek(item.createdAt)}</p>
                    {item.resolutionNote ? (
                      <p className="mt-1 flex items-start gap-1 text-[10px] font-medium text-success">
                        <BadgeCheck size={12} className="mt-0.5 shrink-0" /> {item.resolutionNote}
                      </p>
                    ) : null}
                  </div>
                </div>
                {canManage && item.status === "terbuka" ? (
                  <form action={selesaikanSengketaPembayaran} className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="payment_id" value={paymentId} />
                    <input type="hidden" name="dispute_id" value={item.id} />
                    <div>
                      <label htmlFor={`dispute-status-${item.id}`} className="mb-1 block text-[10px] font-semibold text-muted">Keputusan</label>
                      <select id={`dispute-status-${item.id}`} name="status" required defaultValue="diselesaikan" className="sb-input !h-9 text-[10.5px]">
                        <option value="diselesaikan">Diselesaikan — transaksi sah</option>
                        <option value="ditolak">Ditolak — transaksi bermasalah</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`dispute-note-${item.id}`} className="mb-1 block text-[10px] font-semibold text-muted">Catatan penyelesaian</label>
                      <input
                        id={`dispute-note-${item.id}`}
                        name="resolution_note"
                        required
                        minLength={3}
                        maxLength={500}
                        placeholder="Hasil pemeriksaan sengketa"
                        className="sb-input !h-9 text-[10.5px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button type="submit" className="sb-btn sb-btn-primary min-h-11">
                        Simpan penyelesaian sengketa
                      </button>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-line px-4 py-3 text-[10.5px] text-muted">
            Belum ada sengketa untuk kuitansi ini.
          </p>
        )}

        {canManage && !sengketaTerbuka ? (
          <details className="border-t border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-[10.5px] font-semibold text-ink2">
              <span>Buka sengketa baru</span>
            </summary>
            <form action={bukaSengketaPembayaran} className="grid gap-2 border-t border-line bg-paper p-3">
              <input type="hidden" name="payment_id" value={paymentId} />
              <div>
                <label htmlFor={`dispute-reason-${paymentId}`} className="mb-1 block text-[10px] font-semibold text-muted">Alasan sengketa</label>
                <input
                  id={`dispute-reason-${paymentId}`}
                  name="reason"
                  required
                  minLength={3}
                  maxLength={500}
                  placeholder="Contoh: pelanggan menggugat nilai tagihan"
                  className="sb-input !h-9 text-[10.5px]"
                />
              </div>
              <div>
                <button type="submit" className="sb-btn sb-btn-primary min-h-11">
                  Tandai sebagai sengketa
                </button>
              </div>
            </form>
          </details>
        ) : null}
      </section>
    </div>
  );
}
