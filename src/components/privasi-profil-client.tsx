"use client";

import { useState } from "react";
import { simpanPrivasiProfil, type PrivasiProfilInput } from "@/app/actions/profile-cv";

export type NilaiPrivasiProfil = Required<{
  [K in keyof PrivasiProfilInput]: boolean;
}>;

/**
 * Kendali privasi profil (Pengaturan → 07). Setiap perubahan langsung
 * tersimpan; bagian yang dimatikan tidak ditampilkan kepada orang lain —
 * pemilik selalu melihat datanya sendiri.
 */
export function PrivasiProfilClient({ awal }: { awal: NilaiPrivasiProfil }) {
  const [pref, setPref] = useState<NilaiPrivasiProfil>(awal);
  const [tersimpan, setTersimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function simpan(nilai: NilaiPrivasiProfil) {
    setPref(nilai);
    setTersimpan(false);
    setGalat(null);
    try {
      const hasil = await simpanPrivasiProfil(nilai);
      if (!hasil.ok) throw new Error(hasil.message);
      setTersimpan(true);
      setTimeout(() => setTersimpan(false), 2500);
    } catch (reason) {
      setGalat(reason instanceof Error ? reason.message : "Gagal menyimpan.");
    }
  }

  const barisSaklar = (kunci: keyof NilaiPrivasiProfil, judul: string, keterangan: string) => (
    <label key={kunci} className="flex items-start justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold text-ink">{judul}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{keterangan}</span>
      </span>
      <input
        type="checkbox"
        checked={pref[kunci]}
        onChange={(event) => void simpan({ ...pref, [kunci]: event.target.checked })}
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--sb-primary)]"
      />
    </label>
  );

  return (
    <div>
      <div className="rounded-sb-sm border border-line bg-white">
        {barisSaklar(
          "tampilkanAktivitas",
          "Tampilkan status aktivitas komunitas",
          "Penanda kasar di Daftar Anggota (mis. \"Aktif berkomunitas minggu ini\") dan lini masa aktivitas di profil Anda.",
        )}
        {barisSaklar(
          "tampilkanRingkasan",
          "Tampilkan ringkasan diri",
          "Bagian ringkasan pada halaman profil Anda.",
        )}
        {barisSaklar(
          "tampilkanMinat",
          "Tampilkan minat",
          "Daftar minat di profil dan Daftar Anggota. Saat nonaktif, minat Anda juga tidak dipakai untuk saringan.",
        )}
        {barisSaklar(
          "tampilkanPendidikan",
          "Tampilkan pendidikan",
          "Bagian pendidikan (02) pada halaman profil Anda.",
        )}
        {barisSaklar(
          "tampilkanPengalaman",
          "Tampilkan pengalaman",
          "Bagian pengalaman (03) pada halaman profil Anda.",
        )}
        {barisSaklar(
          "tampilkanKeterampilan",
          "Tampilkan keterampilan",
          "Daftar keterampilan di profil dan Daftar Anggota. Saat nonaktif, keterampilan Anda juga tidak dipakai untuk saringan.",
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px]">
        {tersimpan ? <span className="font-semibold text-primary-700">Tersimpan</span> : null}
        {galat ? <p role="alert" className="text-[11px] text-red-700">{galat}</p> : null}
        <span className="text-muted2">
          Email dan telepon tidak pernah tampil sebagai identitas publik — tidak terpengaruh saklar ini.
        </span>
      </div>
    </div>
  );
}
