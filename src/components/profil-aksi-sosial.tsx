"use client";

import { useActionState, useEffect, useState } from "react";
import { Flag, Star } from "lucide-react";
import { ModalForm } from "@/components/modal-form";
import { toggleFavoritProfil, laporkanAkun, type KomunitasActionState } from "@/app/actions/komunitas";

const AWAL: KomunitasActionState = { ok: false, message: "" };

const ALASAN_OPSI = [
  { value: "spam_penipuan", label: "Spam atau penipuan" },
  { value: "konten_tidak_pantas", label: "Konten tidak pantas" },
  { value: "pemalsuan_identitas", label: "Pemalsuan identitas" },
  { value: "pelecehan", label: "Pelecehan" },
  { value: "lainnya", label: "Lainnya" },
];

function FormLaporkanAkun({ terlaporId, close }: { terlaporId: string; close: () => void }) {
  const [state, action, pending] = useActionState<KomunitasActionState, FormData>(laporkanAkun, AWAL);
  useEffect(() => {
    if (state.ok) close();
  }, [state.ok, close]);
  return (
    <form action={action} className="space-y-3">
      <p className="text-[11px] leading-relaxed text-muted">
        Laporan Anda dikirim kepada pengurus untuk ditinjau. Pelapor bersifat internal — gunakan
        kanal ini untuk pelanggaran, bukan kontak pribadi.
      </p>
      <input type="hidden" name="terlapor_id" value={terlaporId} />
      <label className="block text-[11.5px] font-bold text-ink">
        Alasan
        <select name="alasan" required defaultValue="" className="sb-input mt-1 w-full">
          <option value="" disabled>
            Pilih alasan…
          </option>
          {ALASAN_OPSI.map((opsi) => (
            <option key={opsi.value} value={opsi.value}>
              {opsi.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[11.5px] font-bold text-ink">
        Keterangan (opsional)
        <textarea
          name="detail"
          rows={3}
          maxLength={500}
          placeholder="Jelaskan singkat kejadian atau tautan terkait…"
          className="sb-input mt-1 w-full resize-y text-[13px]"
        />
      </label>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary">
        {pending ? "Mengirim…" : "Kirim laporan"}
      </button>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={`text-[11.5px] ${state.ok ? "text-[var(--sb-success)]" : "text-[var(--sb-danger)]"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Aksi sosial pada profil publik orang lain: simpan ke favorit (pribadi) dan
 * laporkan akun (ditindak pengurus). Telepon/email tetap tidak tampil —
 * pelaporan adalah kanal resmi, bukan data kontak.
 */
export function ProfilAksiSosial({
  target,
  className = "mt-4 flex flex-wrap items-center gap-2",
}: {
  target: { userId: string; nama: string; favoritSaya: boolean };
  className?: string;
}) {
  const [favorit, setFavorit] = useState(target.favoritSaya);
  return (
    <div className={className}>
      <form
        action={async (formData: FormData) => {
          setFavorit((value) => !value);
          await toggleFavoritProfil(formData);
        }}
        className="inline-flex"
      >
        <input type="hidden" name="target_id" value={target.userId} />
        <button
          type="submit"
          className={`sb-btn ${favorit ? "sb-btn-primary" : "sb-btn-outline"} !h-9 px-3 text-[11.5px]`}
          aria-label={favorit ? `Hapus ${target.nama} dari favorit` : `Simpan ${target.nama} ke favorit`}
        >
          <Star size={13} aria-hidden fill={favorit ? "currentColor" : "none"} />
          {favorit ? "Favorit" : "Simpan ke favorit"}
        </button>
      </form>

      <ModalForm
        title="Laporkan akun"
        triggerLabel="Laporkan akun"
        triggerIcon={<Flag size={13} aria-hidden />}
        triggerTone="ghost"
        triggerClassName="sb-btn sb-btn-ghost !h-9 px-3 text-[11.5px]"
      >
        {(close) => <FormLaporkanAkun terlaporId={target.userId} close={close} />}
      </ModalForm>
    </div>
  );
}
