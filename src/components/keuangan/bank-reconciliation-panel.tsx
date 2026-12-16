'use client';
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  cocokkanMutasiBank,
  cocokkanOtomatisMutasiBank,
  importMutasiBank,
  lepasMutasiBank,
  lewatiMutasiBank,
} from "@/app/actions/bank-reconciliation";

export interface KandidatOpsi { id: string; label: string }

export interface MutasiTampil {
  id: string;
  tanggal: string;
  deskripsi: string;
  referensi: string;
  arah: "masuk" | "keluar";
  nilai: number;
  status: "terbuka" | "cocok" | "dilewati";
  skipReason: string | null;
  matchedLabel: string | null;
  kandidat: KandidatOpsi[];
}

export interface BankReconciliationPanelProps {
  account: { id: string; displayName: string; label: string; saldoBuku: string | null };
  mutations: MutasiTampil[];
  ringkasan: { terbuka: number; cocok: number; dilewati: number; saldoMutasi: number };
  canManage: boolean;
}

type Hasil = { ok: boolean; message: string };
const initialState: Hasil = { ok: false, message: "" };

const statusBadge: Record<MutasiTampil["status"], { label: string; tone: string }> = {
  terbuka: { label: "Terbuka", tone: "bg-[var(--sb-accent-300)]/15 text-[var(--sb-accent-200)]" },
  cocok: { label: "Cocok", tone: "bg-[var(--sb-success-bg)] text-[var(--sb-primary)]" },
  dilewati: { label: "Dilewati", tone: "bg-[var(--sb-border)] text-muted" },
};

export function BankReconciliationPanel({ account, mutations, ringkasan, canManage }: BankReconciliationPanelProps) {
  const [importState, importAction, importPending] = useActionState(importMutasiBank, initialState);
  const [autoState, autoAction, autoPending] = useActionState(cocokkanOtomatisMutasiBank, initialState);
  const [matchState, matchAction, matchPending] = useActionState(cocokkanMutasiBank, initialState);
  const [releaseState, releaseAction, releasePending] = useActionState(lepasMutasiBank, initialState);
  const [skipState, skipAction, skipPending] = useActionState(lewatiMutasiBank, initialState);
  const [umpanBalik, setUmpanBalik] = useState<Hasil | null>(null);
  const router = useRouter();
  const states = [importState, autoState, matchState, releaseState, skipState];
  const sebelumnya = useRef(states);
  useEffect(() => {
    for (let index = 0; index < states.length; index += 1) {
      if (states[index] !== sebelumnya.current[index] && states[index].message) {
        setUmpanBalik(states[index]);
        break;
      }
    }
    sebelumnya.current = states;
    if (states.some((state) => state.ok)) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importState, autoState, matchState, releaseState, skipState]);

  const pending = importPending || autoPending || matchPending || releasePending || skipPending;
  const rupiah = (nilai: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 2 }).format(nilai);

  return (
    <section aria-labelledby="rekonsiliasi-heading">
      <h2 id="rekonsiliasi-heading" className="sr-only">Rekonsiliasi bank {account.displayName}</h2>

      <div className="rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[13px] font-semibold text-ink">{account.displayName}</h3>
            <p className="mt-1 text-[11px] text-muted">{account.label}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-[var(--sb-success-bg)] px-2.5 py-1 text-[10px] font-semibold text-[var(--sb-primary)]">{ringkasan.cocok} cocok</span>
            <span className="rounded-full bg-[var(--sb-accent-300)]/15 px-2.5 py-1 text-[10px] font-semibold text-[var(--sb-accent-200)]">{ringkasan.terbuka} terbuka</span>
            <span className="rounded-full bg-[var(--sb-border)] px-2.5 py-1 text-[10px] font-semibold text-muted">{ringkasan.dilewati} dilewati</span>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Selisih mutasi rekening koran terhadap saldo buku besar: <span className="font-semibold text-ink2">{rupiah(ringkasan.saldoMutasi)}</span>
          {account.saldoBuku !== null ? <> · saldo buku besar (jurnal terposting) <span className="font-semibold text-ink2">{account.saldoBuku}</span></> : null}
          . Pencocokan hanya menautkan catatan — saldo buku besar tidak diubah oleh rekonsiliasi.
        </p>
        {umpanBalik ? (
          <p role={umpanBalik.ok ? "status" : "alert"} className={"mt-3 text-[11.5px] " + (umpanBalik.ok ? "text-success" : "text-danger")}>{umpanBalik.message}</p>
        ) : null}
      </div>

      {canManage ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-white p-4 sm:p-5">
            <h3 className="text-[12.5px] font-semibold text-ink">Impor mutasi rekening koran (CSV)</h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Tempel isi berkas CSV: <span className="font-mono">tanggal,deskripsi,referensi,arah,nilai</span> — kolom referensi boleh hilang; pemisah koma/titik-koma/tab; tanggal YYYY-MM-DD atau DD/MM/YYYY; arah <span className="font-mono">masuk</span>/<span className="font-mono">keluar</span>; nilai gaya Indonesia atau Inggris. Baris duplikat otomatis dilewati. Impor berjalan lokal di server organisasi — tanpa layanan API berbayar.
            </p>
            <form action={importAction} className="mt-3 space-y-3">
              <input type="hidden" name="cash_account_id" value={account.id} />
              <label className="block text-[11px] font-semibold text-ink2">Isi CSV
                <textarea name="csv_text" required rows={6} className="sb-input mt-1 font-mono text-[11px]" placeholder={"2026-12-01,Setoran iuran anggota,TRF-001,masuk,250000\n2026-12-02,\"Biaya admin, transfer\",,keluar,2500"} />
              </label>
              <button className="sb-btn sb-btn-primary min-h-11" disabled={pending}>{importPending ? "Mengimpor…" : "Impor mutasi"}</button>
            </form>
          </div>
          <div className="rounded-xl border border-line bg-white p-4 sm:p-5">
            <h3 className="text-[12.5px] font-semibold text-ink">Pencocokan otomatis</h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Memasangkan mutasi terbuka dengan baris jurnal terposting yang unik (arah dan nilai persis, tanggal dalam 7 hari, belum dipakai). Pasangan ambigu tetap terbuka untuk keputusan manual.
            </p>
            <form action={autoAction} className="mt-3">
              <input type="hidden" name="cash_account_id" value={account.id} />
              <button className="sb-btn sb-btn-outline min-h-11" disabled={pending}>{autoPending ? "Menilai kandidat…" : "Cocokkan otomatis sekarang"}</button>
            </form>
          </div>
        </div>
      ) : null}

      <div className="mt-4 rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h3 className="text-[12.5px] font-semibold text-ink">Mutasi rekening koran</h3>
          <span className="text-[10.5px] text-muted2">{mutations.length} baris · sumber: impor CSV lokal</span>
        </div>
        {mutations.length ? (
          <div className="sb-scroll">
            <table className="sb-table min-w-[980px]">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Deskripsi</th>
                  <th>Referensi</th>
                  <th>Arah</th>
                  <th className="num">Nilai</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {mutations.map((mutasi) => (
                  <tr key={mutasi.id}>
                    <td className="whitespace-nowrap tabular-nums text-[11px] text-ink2">{mutasi.tanggal}</td>
                    <td>
                      <div className="max-w-[260px] truncate text-[11.5px] font-medium text-ink" title={mutasi.deskripsi}>{mutasi.deskripsi}</div>
                    </td>
                    <td className="whitespace-nowrap font-mono text-[10.5px] text-muted">{mutasi.referensi || "—"}</td>
                    <td className="text-[11px] text-ink2">{mutasi.arah === "masuk" ? "Masuk" : "Keluar"}</td>
                    <td className="num whitespace-nowrap tabular-nums text-[11.5px] text-ink">{rupiah(mutasi.nilai)}</td>
                    <td>
                      <span className={"rounded-full px-2 py-0.5 text-[9.5px] font-semibold " + statusBadge[mutasi.status].tone}>{statusBadge[mutasi.status].label}</span>
                      {mutasi.status === "cocok" && mutasi.matchedLabel ? (
                        <div className="mt-1 max-w-[180px] truncate text-[10px] text-muted2" title={mutasi.matchedLabel}>{mutasi.matchedLabel}</div>
                      ) : null}
                      {mutasi.status === "dilewati" && mutasi.skipReason ? (
                        <div className="mt-1 max-w-[180px] truncate text-[10px] text-muted2" title={mutasi.skipReason}>{mutasi.skipReason}</div>
                      ) : null}
                    </td>
                    <td>
                      {canManage ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {mutasi.status === "terbuka" ? (
                            <>
                              {mutasi.kandidat.length ? (
                                <form action={matchAction} className="flex flex-wrap items-center gap-2">
                                  <input type="hidden" name="cash_account_id" value={account.id} />
                                  <input type="hidden" name="mutation_id" value={mutasi.id} />
                                  <select name="journal_line_id" aria-label={"Kandidat jurnal untuk " + mutasi.deskripsi} className="sb-input !h-9 max-w-[220px] text-[10.5px]" required>
                                    {mutasi.kandidat.map((kandidat) => (
                                      <option key={kandidat.id} value={kandidat.id}>{kandidat.label}</option>
                                    ))}
                                  </select>
                                  <button className="sb-btn sb-btn-primary !h-9 !px-2.5 text-[10px]" disabled={pending}>{matchPending ? "Menyimpan…" : "Cocokkan"}</button>
                                </form>
                              ) : (
                                <span className="text-[10px] text-muted2">Tidak ada kandidat jurnal terposting dalam rentang wajar</span>
                              )}
                              <form action={skipAction} className="flex flex-wrap items-center gap-2">
                                <input type="hidden" name="cash_account_id" value={account.id} />
                                <input type="hidden" name="mutation_id" value={mutasi.id} />
                                <input name="reason" required minLength={3} maxLength={300} className="sb-input !h-9 max-w-[180px] text-[10.5px]" placeholder="Alasan pelewatan" aria-label={"Alasan pelewatan " + mutasi.deskripsi} />
                                <button className="sb-btn sb-btn-outline !h-9 !px-2.5 text-[10px]" disabled={pending}>{skipPending ? "Menyimpan…" : "Lewati"}</button>
                              </form>
                            </>
                          ) : null}
                          {mutasi.status === "cocok" ? (
                            <form action={releaseAction}>
                              <input type="hidden" name="cash_account_id" value={account.id} />
                              <input type="hidden" name="mutation_id" value={mutasi.id} />
                              <button className="sb-btn sb-btn-outline !h-9 !px-2.5 text-[10px]" disabled={pending}>{releasePending ? "Menyimpan…" : "Lepas pencocokan"}</button>
                            </form>
                          ) : null}
                          {mutasi.status === "dilewati" ? (
                            <form action={releaseAction}>
                              <input type="hidden" name="cash_account_id" value={account.id} />
                              <input type="hidden" name="mutation_id" value={mutasi.id} />
                              <button className="sb-btn sb-btn-outline !h-9 !px-2.5 text-[10px]" disabled={pending}>{releasePending ? "Menyimpan…" : "Buka kembali"}</button>
                            </form>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted2">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-5">
            <p className="text-[11.5px] leading-relaxed text-muted">
              Belum ada mutasi rekening koran untuk register ini. Impor CSV rekening koran bank Anda — mutasi akan tampil di sini untuk dicocokkan dengan jurnal terposting.
            </p>
          </div>
        )}
        <div className="border-t border-line px-4 py-3 text-[10.5px] text-muted2">
          Pencocokan tidak mengubah saldo buku besar. Mutasi yang tidak dapat dicocokkan dapat ditandai «dilewati» dengan alasan, atau dibiarkan terbuka sampai jurnalnya dibukukan dan diposting.
        </div>
      </div>
    </section>
  );
}
