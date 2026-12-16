"use client";

import { useState } from "react";
import {
  createFinanceBudgetCommitment,
  releaseFinanceBudgetCommitment,
  settleFinanceBudgetCommitment,
} from "@/app/actions/finance-budget-commitments";

export interface CommitmentLineOption {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  planned_amount: string;
  actual_total: string;
  open_commitment: string;
  available: string;
}

export interface CommitmentRow {
  id: string;
  reference_no: string;
  description: string;
  amount: string;
  status: "open" | "settled" | "released";
  release_note: string | null;
  settled_journal_id: string | null;
  created_by_name: string;
  created_at: string;
}

export interface CommitmentJournalOption {
  id: string;
  reference_no: string;
  journal_date: string;
  description: string;
}

const statusLabel: Record<CommitmentRow["status"], string> = {
  open: "Terbuka",
  settled: "Selesai direalisasi",
  released: "Dibebaskan",
};

const statusTone: Record<CommitmentRow["status"], string> = {
  open: "text-warning",
  settled: "text-primary-700",
  released: "text-muted2",
};

function rupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function FinanceBudgetCommitments({
  budgetId,
  canWrite,
  lines,
  commitments,
  journals,
}: {
  budgetId: string;
  canWrite: boolean;
  lines: CommitmentLineOption[];
  commitments: CommitmentRow[];
  journals: CommitmentJournalOption[];
}) {
  const [lineId, setLineId] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [releaseFor, setReleaseFor] = useState("");
  const [releaseNote, setReleaseNote] = useState("");
  const [settleFor, setSettleFor] = useState("");
  const [settleJournal, setSettleJournal] = useState("");

  const selectedLine = lines.find((line) => line.id === lineId);

  return (
    <div className="border-t border-line">
      <details className="group" open>
        <summary className="cursor-pointer px-4 py-3 text-[11px] font-semibold text-primary-800">
          Komitmen belanja
          <span className="ml-2 text-[10px] font-normal text-muted2">
            {commitments.filter((item) => item.status === "open").length} terbuka · pengikatan dana per baris anggaran
          </span>
        </summary>

        <div className="border-t border-line">
          {commitments.length ? (
            <div className="sb-scroll">
              <table className="sb-table min-w-[720px]">
                <thead>
                  <tr>
                    <th>Referensi</th>
                    <th>Uraian</th>
                    <th className="num">Nilai</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {commitments.map((commitment) => (
                    <tr key={commitment.id}>
                      <td className="whitespace-nowrap font-mono text-[10px] text-muted2">{commitment.reference_no}</td>
                      <td>
                        <div className="text-[11px] text-ink2">{commitment.description}</div>
                        <div className="mt-0.5 text-[10px] text-muted2">{commitment.created_by_name} · {commitment.created_at}</div>
                        {commitment.release_note ? (
                          <div className="mt-0.5 text-[10px] text-muted2">Alasan: {commitment.release_note}</div>
                        ) : null}
                      </td>
                      <td className="num whitespace-nowrap text-[11px] tabular-nums">{rupiah(Number(commitment.amount))}</td>
                      <td className={`whitespace-nowrap text-[11px] font-semibold ${statusTone[commitment.status]}`}>
                        {statusLabel[commitment.status]}
                      </td>
                      <td>
                        {commitment.status === "open" && canWrite ? (
                          <div className="flex flex-col gap-1.5">
                            {releaseFor === commitment.id ? (
                              <form action={releaseFinanceBudgetCommitment} className="flex flex-wrap items-center gap-1.5">
                                <input type="hidden" name="commitment_id" value={commitment.id} />
                                <input
                                  name="release_note"
                                  required
                                  minLength={3}
                                  maxLength={500}
                                  value={releaseNote}
                                  onChange={(event) => setReleaseNote(event.target.value)}
                                  placeholder="Alasan pembebasan"
                                  className="sb-input !w-[190px] !py-1 text-[10.5px]"
                                />
                                <button type="submit" className="sb-btn-primary !px-2 !py-1 text-[10px]">Simpan</button>
                                <button type="button" className="sb-btn-ghost !px-2 !py-1 text-[10px]" onClick={() => setReleaseFor("")}>Batal</button>
                              </form>
                            ) : settleFor === commitment.id ? (
                              <form action={settleFinanceBudgetCommitment} className="flex flex-wrap items-center gap-1.5">
                                <input type="hidden" name="commitment_id" value={commitment.id} />
                                <select
                                  name="journal_id"
                                  required
                                  value={settleJournal}
                                  onChange={(event) => setSettleJournal(event.target.value)}
                                  className="sb-input !w-[210px] !py-1 text-[10.5px]"
                                >
                                  <option value="">Pilih jurnal terposting…</option>
                                  {journals.map((journal) => (
                                    <option key={journal.id} value={journal.id}>
                                      {journal.reference_no} · {journal.journal_date}
                                    </option>
                                  ))}
                                </select>
                                <button type="submit" className="sb-btn-primary !px-2 !py-1 text-[10px]">Selesaikan</button>
                                <button type="button" className="sb-btn-ghost !px-2 !py-1 text-[10px]" onClick={() => setSettleFor("")}>Batal</button>
                              </form>
                            ) : (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  className="sb-btn-primary !px-2 !py-1 text-[10px]"
                                  onClick={() => { setSettleFor(commitment.id); setReleaseFor(""); setSettleJournal(""); }}
                                >
                                  Realisasi
                                </button>
                                <button
                                  type="button"
                                  className="sb-btn-ghost !px-2 !py-1 text-[10px]"
                                  onClick={() => { setReleaseFor(commitment.id); setSettleFor(""); setReleaseNote(""); }}
                                >
                                  Bebaskan
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted2">
                            {commitment.status === "settled" ? "Selesai" : commitment.status === "released" ? "Tidak ada aksi" : "—"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 py-4 text-[11px] text-muted2">Belum ada komitmen belanja pada anggaran ini.</div>
          )}

          {canWrite ? (
            <form action={createFinanceBudgetCommitment} className="border-t border-line bg-paper px-4 py-3">
              <input type="hidden" name="budget_id" value={budgetId} />
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor={`kmt-line-${budgetId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Baris anggaran</label>
                  <select
                    id={`kmt-line-${budgetId}`}
                    name="budget_line_id"
                    required
                    value={lineId}
                    onChange={(event) => setLineId(event.target.value)}
                    className="sb-input !w-[260px] !py-1.5 text-[10.5px]"
                  >
                    <option value="">Pilih akun beban…</option>
                    {lines.map((line) => (
                      <option key={line.id} value={line.id}>
                        {line.account_code} · {line.account_name} · tersedia {rupiah(Number(line.available))}
                      </option>
                    ))}
                  </select>
                </div>
                <input type="hidden" name="account_id" value={selectedLine?.account_id ?? ""} />
                <div>
                  <label htmlFor={`kmt-desc-${budgetId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Uraian komitmen</label>
                  <input
                    id={`kmt-desc-${budgetId}`}
                    name="description"
                    required
                    minLength={3}
                    maxLength={180}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Contoh: Pengadaan pupuk tahap 1"
                    className="sb-input !w-[240px] !py-1.5 text-[10.5px]"
                  />
                </div>
                <div>
                  <label htmlFor={`kmt-amount-${budgetId}`} className="mb-1 block text-[10px] font-semibold text-ink2">Nilai (Rp)</label>
                  <input
                    id={`kmt-amount-${budgetId}`}
                    name="amount"
                    required
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="0"
                    className="sb-input !w-[140px] !py-1.5 text-[10.5px]"
                  />
                </div>
                <button type="submit" className="sb-btn-primary !px-3 !py-1.5 text-[10.5px]">Ikat komitmen</button>
              </div>
              <p className="mt-2 text-[10px] text-muted2">
                Ketersediaan baris = plafon − realisasi terposting − komitmen terbuka. Komitmen hanya dapat dibuat pada anggaran yang sudah disahkan.
              </p>
            </form>
          ) : null}
        </div>
      </details>
    </div>
  );
}
