"use client";

import { useActionState, useState } from "react";
import { rollbackKonfigurasiStudio } from "@/app/actions/studio-releases";

const initialState = { ok: false, message: "" };

/**
 * Tombol pengembalian perubahan konfigurasi pada tiap entri riwayat —
 * mengembalikan keadaan sebelum perubahan sebagai versi baru yang diaudit.
 * Isi konfigurasi/snapshot tidak pernah ditampilkan ke klien.
 */
export function ConfigRollbackButton({ auditId }: { auditId: string }) {
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(rollbackKonfigurasiStudio, initialState);

  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-[11px] font-semibold text-primary-700">Kembalikan keadaan sebelum perubahan ini</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="audit_id" value={auditId} />
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-ink2">Alasan pengembalian (10–1000 karakter)</span>
          <textarea
            rows={2}
            required
            minLength={10}
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="sb-input w-full"
            placeholder="Misalnya: tema baru menyulitkan pembacaan; dikembalikan ke tema sebelumnya."
          />
        </label>
        <button type="submit" disabled={pending} className="sb-btn sb-btn-outline min-h-10 px-3 text-[12px]">
          {pending ? "Mengembalikan…" : "Kembalikan perubahan"}
        </button>
        <p role="status" className="text-[12px] text-ink2">{state.message}</p>
        <p className="text-[11px] leading-relaxed text-muted">
          Pengembalian membuat versi baru berisi keadaan lama — data operasional tidak disentuh (bukan migrasi data).
        </p>
      </form>
    </details>
  );
}
