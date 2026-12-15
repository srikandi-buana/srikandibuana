"use client";

import { useActionState, useState } from "react";
import {
  ajukanPersetujuanRilis,
  batalkanPersetujuanRilis,
  putuskanPersetujuanRilis,
  GERBANG_RILIS,
} from "@/app/actions/studio-releases";

export interface ApprovalRow {
  reference_no: string;
  commit_ref: string;
  notes: string;
  status: "menunggu" | "disetujui" | "ditolak" | "dibatalkan";
  created_display: string;
  requested_ref: string | null;
  is_mine: boolean;
  decided_ref: string | null;
  decision_reason: string | null;
  decided_display: string | null;
}

const initialState = { ok: false, message: "" };
const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";
const inputCls = "sb-input min-h-11 w-full";

const STATUS_LABELS: Record<ApprovalRow["status"], string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

function BarisPersetujuan({ row }: { row: ApprovalRow }) {
  const [reason, setReason] = useState("");
  const [decideState, decideAction, decidePending] = useActionState(putuskanPersetujuanRilis, initialState);
  const [cancelState, cancelAction, cancelPending] = useActionState(batalkanPersetujuanRilis, initialState);
  const pending = row.status === "menunggu";

  return (
    <li className="min-w-0 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="font-mono text-[12px] text-ink">{row.reference_no}</strong>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.status === "disetujui" ? "bg-[var(--sb-success-soft)] text-[var(--sb-success)]" : row.status === "ditolak" ? "bg-red-50 text-red-700" : row.status === "menunggu" ? "bg-amber-50 text-amber-700" : "bg-paper text-muted"}`}>
          {STATUS_LABELS[row.status]}
        </span>
        <time className="text-[11px] text-muted">{row.created_display} WIB</time>
      </div>
      <p className="mt-1 break-words text-[12px] text-ink2">
        Commit/tag: <code className="font-mono">{row.commit_ref}</code> — {row.notes}
      </p>
      <p className="mt-1 text-[11px] text-muted">
        Pengaju: {row.requested_ref ? `…${row.requested_ref}` : "tidak tercatat"}
        {row.decided_ref ? ` · Diputuskan oleh …${row.decided_ref} (${row.decided_display} WIB)` : ""}
        {row.decision_reason ? ` · ${row.decision_reason}` : ""}
      </p>

      {pending && !row.is_mine ? (
        <form action={decideAction} className="mt-2 space-y-2">
          <input type="hidden" name="reference_no" value={row.reference_no} />
          <label className="block">
            <span className={labelCls}>Alasan keputusan (3–1000 karakter)</span>
            <textarea
              rows={2}
              required
              minLength={3}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="sb-input w-full"
              placeholder="Misalnya: seluruh gerbang terpenuhi pada pratinjau commit ini."
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="decision" value="disetujui" disabled={decidePending} className="sb-btn sb-btn-primary min-h-10 px-3 text-[12px]">
              {decidePending ? "Menyimpan…" : "Setujui"}
            </button>
            <button type="submit" name="decision" value="ditolak" disabled={decidePending} className="sb-btn sb-btn-outline min-h-10 px-3 text-[12px]">
              Tolak
            </button>
          </div>
          <p role="status" className="text-[12px] text-ink2">{decideState.message}</p>
        </form>
      ) : null}

      {pending && row.is_mine ? (
        <form action={cancelAction} className="mt-2 space-y-2">
          <input type="hidden" name="reference_no" value={row.reference_no} />
          <input type="hidden" name="reason" value={reason || "Pengajuan ditarik oleh pengaju."} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={cancelPending} className="sb-btn sb-btn-outline min-h-10 px-3 text-[12px]">
              {cancelPending ? "Membatalkan…" : "Batalkan pengajuan ini"}
            </button>
            <span className="text-[11px] text-muted">Keputusan menunggu pihak lain (pengaju ≠ penyetuju).</span>
          </div>
          <p role="status" className="text-[12px] text-ink2">{cancelState.message}</p>
        </form>
      ) : null}
    </li>
  );
}

/**
 * Panel persetujuan rilis (Release Studio): pengajuan dengan daftar periksa
 * gerbang rilis, keputusan oleh pihak lain selain pengaju, dan pembatalan oleh
 * pengaju. Semua transisi tercatat pada audit.
 */
export function ReleaseApprovalPanel({ approvals }: { approvals: ApprovalRow[] }) {
  const [requestState, requestAction, requestPending] = useActionState(ajukanPersetujuanRilis, initialState);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-sb-sm border border-line bg-paper p-4">
        <h3 className="font-display text-[15px] font-semibold text-ink">Ajukan persetujuan rilis</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          Centang seluruh gerbang rilis yang sudah dipenuhi pada commit ini. Pengajuan menunggu keputusan administrator
          lain — Anda tidak dapat memutuskan pengajuan sendiri.
        </p>
        <form action={requestAction} className="mt-3 space-y-3">
          <div>
            <label htmlFor="release-commit-ref" className={labelCls}>Commit / tag</label>
            <input id="release-commit-ref" name="commit_ref" required minLength={3} maxLength={100} className={inputCls} placeholder="mis. 8f64c3d atau v9.2.1" />
          </div>
          <div>
            <label htmlFor="release-notes" className={labelCls}>Catatan rilis (10–1000 karakter)</label>
            <textarea id="release-notes" name="notes" rows={3} required minLength={10} maxLength={1000} className="sb-input w-full" placeholder="Ringkasan perubahan yang dirilis." />
          </div>
          <fieldset>
            <legend className={labelCls}>Gerbang rilis</legend>
            <div className="space-y-1.5">
              {GERBANG_RILIS.map((gate) => (
                <label key={gate.key} className="flex items-start gap-2 text-[12px] text-ink2">
                  <input type="checkbox" name={`gate_${gate.key}`} required className="mt-0.5 size-4 accent-[var(--sb-success)]" />
                  <span>{gate.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" disabled={requestPending} className="sb-btn sb-btn-primary min-h-11 w-full sm:w-auto">
            {requestPending ? "Mengajukan…" : "Ajukan persetujuan"}
          </button>
          <p role="status" className="text-[12px] text-ink2">{requestState.message}</p>
        </form>
      </div>

      <div className="rounded-sb-sm border border-line bg-paper p-4">
        <h3 className="font-display text-[15px] font-semibold text-ink">Register persetujuan</h3>
        {approvals.length ? (
          <ol className="mt-2 divide-y divide-line" aria-label="Register persetujuan rilis">
            {approvals.map((row) => <BarisPersetujuan key={row.reference_no} row={row} />)}
          </ol>
        ) : (
          <p className="mt-2 text-[12px] leading-relaxed text-muted">Belum ada pengajuan persetujuan rilis untuk organisasi ini.</p>
        )}
      </div>
    </div>
  );
}
