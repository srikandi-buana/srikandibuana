"use client";

import { useState } from "react";
import { simpanStatusPersonal } from "@/app/actions/profile-cv";

/**
 * Baris status personal pada Pengaturan → 01: singkat (maks 160 karakter),
 * tampil di bawah nama pada profil. Simpan tersendiri, milik sendiri.
 */
export function StatusPersonalForm({ awal }: { awal: string }) {
  const [nilai, setNilai] = useState(awal);
  const [dasar, setDasar] = useState(awal);
  const [tersimpan, setTersimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const belumTersimpan = nilai !== dasar;

  async function simpan() {
    setMenyimpan(true);
    setTersimpan(false);
    setGalat(null);
    try {
      const hasil = await simpanStatusPersonal({ statusPersonal: nilai });
      if (!hasil.ok) throw new Error(hasil.message);
      setDasar(nilai);
      setTersimpan(true);
      setTimeout(() => setTersimpan(false), 2500);
    } catch (reason) {
      setGalat(reason instanceof Error ? reason.message : "Gagal menyimpan.");
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <div className="rounded-sb-sm border border-line bg-white px-4 py-3">
      <label className="block text-[11px] font-semibold text-ink2" htmlFor="status-personal">
        Status personal
      </label>
      <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted2">
        Baris singkat di bawah nama pada profil Anda — boleh dikosongkan.
      </p>
      <input
        id="status-personal"
        name="status_personal"
        maxLength={160}
        value={nilai}
        onChange={(event) => setNilai(event.target.value)}
        className="sb-input mt-1.5 !h-9 text-[11.5px]"
        placeholder="mis. Sedang fokus panen raya"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void simpan()}
          disabled={menyimpan || !belumTersimpan}
          className="sb-btn sb-btn-primary !h-9 !px-4 text-[11px]"
        >
          Simpan status
        </button>
        <span className="text-[10.5px] text-muted2">{nilai.length}/160</span>
        {belumTersimpan ? <span className="text-[10.5px] font-semibold text-ink2">Belum disimpan</span> : null}
        {tersimpan ? <span className="text-[10.5px] font-semibold text-primary-700">Tersimpan</span> : null}
        {galat ? <p role="alert" className="text-[11px] text-red-700">{galat}</p> : null}
      </div>
    </div>
  );
}
