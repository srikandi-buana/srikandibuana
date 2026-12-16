'use client';

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { buatInvoice } from "@/app/actions/finance-invoices";
import { bulat2 } from "@/lib/invoice-aging";
import { formatIDR } from "@/lib/format";

interface BarisState {
  deskripsi: string;
  qty: string;
  unitPrice: string;
}

interface TerminState {
  dueDate: string;
  amount: string;
}

const BARIS_AWAL: BarisState = { deskripsi: "", qty: "1", unitPrice: "" };
const TERMIN_AWAL: TerminState = { dueDate: "", amount: "" };

function angka(nilai: string): number | null {
  const diparse = Number(nilai);
  return Number.isFinite(diparse) ? diparse : null;
}

export function InvoiceFormDialog({ onTutup }: { onTutup: () => void }) {
  const router = useRouter();
  const [state, formAction, memproses] = useActionState(buatInvoice, { ok: false, message: "" });
  const [direction, setDirection] = useState<"piutang" | "utang">("piutang");
  const [baris, setBaris] = useState<BarisState[]>([{ ...BARIS_AWAL }]);
  const [termin, setTermin] = useState<TerminState[]>([{ ...TERMIN_AWAL }]);

  useEffect(() => {
    if (state.ok) {
      onTutup();
      router.refresh();
    }
  }, [state, onTutup, router]);

  const totalRincian = bulat2(
    baris.reduce((akum, item) => {
      const nilai = (angka(item.qty) ?? 0) * (angka(item.unitPrice) ?? 0);
      return akum + (nilai > 0 ? bulat2(nilai) : 0);
    }, 0),
  );
  const totalTermin = bulat2(termin.reduce((akum, item) => akum + Math.max(angka(item.amount) ?? 0, 0), 0));
  const cocok = totalRincian > 0 && Math.abs(totalRincian - totalTermin) < 0.005;

  const linesJson = JSON.stringify(
    baris.map((item) => ({ deskripsi: item.deskripsi.trim(), qty: angka(item.qty), unitPrice: angka(item.unitPrice) })),
  );
  const termsJson = JSON.stringify(
    termin.map((item) => ({ dueDate: item.dueDate, amount: angka(item.amount) })),
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="invoice-form-title">
      <div className="flex h-dvh w-full max-w-none flex-col overflow-hidden rounded-none border border-line bg-white shadow-2xl sm:h-auto sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id="invoice-form-title" className="text-[13px] font-semibold text-ink">Catat faktur baru</h2>
            <p className="mt-1 text-[11px] text-muted">Rincian baris dan jadwal termin wajib lengkap sebelum faktur dicatat.</p>
          </div>
          <button type="button" onClick={onTutup} aria-label="Tutup formulir faktur" className="min-h-11 min-w-11 rounded-full text-muted transition hover:text-ink">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <form action={formAction} className="flex-1 overflow-y-auto px-4 py-4">
          <input type="hidden" name="lines_json" value={linesJson} />
          <input type="hidden" name="terms_json" value={termsJson} />

          {!state.ok && state.message ? (
            <p role="alert" className="mb-3 text-[11.5px] text-danger">{state.message}</p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-semibold text-ink2">Arah transaksi
              <select
                name="direction"
                value={direction}
                onChange={(event) => setDirection(event.target.value === "utang" ? "utang" : "piutang")}
                className="sb-input mt-1"
              >
                <option value="piutang">Piutang — pelanggan berutang kepada Anda</option>
                <option value="utang">Utang — Anda berutang kepada pemasok</option>
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">Nomor faktur
              <input name="invoice_no" required maxLength={40} placeholder="INV/2026/001" className="sb-input mt-1" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              {direction === "piutang" ? "Nama pelanggan" : "Nama pemasok"}
              <input name="counterparty_name" required maxLength={160} className="sb-input mt-1" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">Tanggal faktur
              <input name="invoice_date" type="date" required className="sb-input mt-1" />
            </label>
          </div>

          <label className="mt-3 block text-[11px] font-semibold text-ink2">Catatan faktur
            <textarea name="description" required maxLength={500} rows={2} className="sb-input mt-1" />
          </label>

          <div className="mt-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[12.5px] font-semibold text-ink">Rincian baris ({baris.length}/50)</h3>
              <button
                type="button"
                onClick={() => setBaris((lama) => (lama.length >= 50 ? lama : [...lama, { ...BARIS_AWAL }]))}
                disabled={baris.length >= 50}
                className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[10px]"
              >
                Tambah rincian
              </button>
            </div>
            <div className="mt-2 space-y-3">
              {baris.map((item, index) => {
                const nilai = bulat2((angka(item.qty) ?? 0) * (angka(item.unitPrice) ?? 0));
                return (
                  <div key={index} className="rounded-xl border border-line p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[10.5px] font-semibold text-muted">Baris {index + 1}{nilai > 0 ? ` · ${formatIDR(nilai)}` : ""}</p>
                      {baris.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setBaris((lama) => lama.filter((_, posisi) => posisi !== index))}
                          className="min-h-11 rounded-full px-2 text-[11px] font-semibold text-danger transition hover:bg-[var(--sb-danger-bg)]"
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                    <div className="mt-2 grid gap-3 sm:grid-cols-3">
                      <input
                        value={item.deskripsi}
                        onChange={(event) => setBaris((lama) => lama.map((barisKe, posisi) => (posisi === index ? { ...barisKe, deskripsi: event.target.value } : barisKe)))}
                        placeholder="Uraian barang/jasa"
                        maxLength={300}
                        aria-label={`Uraian baris ${index + 1}`}
                        required
                        className="sb-input"
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        value={item.qty}
                        onChange={(event) => setBaris((lama) => lama.map((barisKe, posisi) => (posisi === index ? { ...barisKe, qty: event.target.value } : barisKe)))}
                        placeholder="Jumlah"
                        aria-label={`Jumlah baris ${index + 1}`}
                        required
                        className="sb-input"
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={item.unitPrice}
                        onChange={(event) => setBaris((lama) => lama.map((barisKe, posisi) => (posisi === index ? { ...barisKe, unitPrice: event.target.value } : barisKe)))}
                        placeholder="Harga satuan"
                        aria-label={`Harga satuan baris ${index + 1}`}
                        required
                        className="sb-input"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-muted">Total rincian: <span className="font-semibold text-ink2">{formatIDR(totalRincian)}</span></p>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[12.5px] font-semibold text-ink">Jadwal termin ({termin.length}/24)</h3>
              <button
                type="button"
                onClick={() => setTermin((lama) => (lama.length >= 24 ? lama : [...lama, { ...TERMIN_AWAL }]))}
                disabled={termin.length >= 24}
                className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[10px]"
              >
                Tambah termin
              </button>
            </div>
            <div className="mt-2 space-y-3">
              {termin.map((item, index) => (
                <div key={index} className="rounded-xl border border-line p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[10.5px] font-semibold text-muted">Termin {index + 1} — jatuh tempo + jumlah tagihan</p>
                    {termin.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setTermin((lama) => lama.filter((_, posisi) => posisi !== index))}
                        className="min-h-11 rounded-full px-2 text-[11px] font-semibold text-danger transition hover:bg-[var(--sb-danger-bg)]"
                      >
                        Hapus
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <input
                      type="date"
                      value={item.dueDate}
                      onChange={(event) => setTermin((lama) => lama.map((termKe, posisi) => (posisi === index ? { ...termKe, dueDate: event.target.value } : termKe)))}
                      aria-label={`Jatuh tempo termin ${index + 1}`}
                      required
                      className="sb-input"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      value={item.amount}
                      onChange={(event) => setTermin((lama) => lama.map((termKe, posisi) => (posisi === index ? { ...termKe, amount: event.target.value } : termKe)))}
                      placeholder="Jumlah tagihan"
                      aria-label={`Jumlah termin ${index + 1}`}
                      required
                      className="sb-input"
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Total termin: <span className="font-semibold text-ink2">{formatIDR(totalTermin)}</span>{" "}
              {cocok ? (
                <span className="rounded-full bg-[var(--sb-success-bg)] px-2 py-0.5 text-[10px] font-semibold text-success">sama dengan total rincian</span>
              ) : (
                <span className="rounded-full bg-[var(--sb-danger-bg)] px-2 py-0.5 text-[10px] font-semibold text-danger">wajib sama dengan total rincian</span>
              )}
            </p>
          </div>

          <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onTutup} className="sb-btn sb-btn-outline min-h-11">Batal</button>
            <button type="submit" disabled={memproses || !cocok} className="sb-btn sb-btn-primary min-h-11">
              {memproses ? "Menyimpan…" : "Simpan faktur"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
