"use client";

import { useActionState } from "react";
import { tindakLaporanAkun, type KomunitasActionState } from "@/app/actions/komunitas";

const AWAL: KomunitasActionState = { ok: false, message: "" };

/** Tombol tindak laporan akun (proses / selesai) — hanya pengurus moderasi. */
export function FormTindakLaporanAkun({ laporanId }: { laporanId: string }) {
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(tindakLaporanAkun, AWAL);
  return (
    <form action={action} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="laporan_id" value={laporanId} />
      <button
        type="submit"
        name="status"
        value="diproses"
        disabled={pending}
        className="sb-btn sb-btn-outline !h-8 px-3 text-[11px]"
      >
        Proses
      </button>
      <button
        type="submit"
        name="status"
        value="selesai"
        disabled={pending}
        className="sb-btn sb-btn-primary !h-8 px-3 text-[11px]"
      >
        Selesai
      </button>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={`text-[10.5px] ${state.ok ? "text-[var(--sb-success)]" : "text-[var(--sb-danger)]"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
