"use client";

/**
 * Kontrol preferensi chat untuk /app/pengaturan (bagian 08 Sosial, 09
 * Notifikasi, dan 10 Komunikasi). Setiap kontrol memiliki efek nyata pada
 * sistem pesan (lib/pesan + /api/pesan/*) — bukan tempelan.
 */
import { useCallback, useEffect, useState } from "react";
import type { PreferensiPesan } from "@/lib/pesan";

interface Props {
  bagian: "sosial" | "notifikasi" | "komunikasi";
}

const LABEL_IZIN_PESAN: Record<PreferensiPesan["izinPermintaanPesan"], string> = {
  semua: "Semua anggota (masuk sebagai Permintaan Pesan)",
  diikuti: "Hanya yang saya ikuti",
  tidak_ada: "Tidak ada yang baru (percakapan berjalan tetap berlanjut)",
};

const LABEL_IZIN_PENGIKUT: Record<PreferensiPesan["izinPengikut"], string> = {
  semua: "Semua anggota dapat mengikuti saya",
  tidak_ada: "Tidak ada pengikut baru",
};

export function PengaturanPesan({ bagian }: Props) {
  const [pref, setPref] = useState<PreferensiPesan | null>(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const muat = useCallback(async () => {
    try {
      const res = await fetch("/api/pesan/preferensi", { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; preferensi: PreferensiPesan };
      if (res.ok && data.ok) setPref(data.preferensi);
    } catch {
      setGalat("Preferensi belum dapat dimuat.");
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  async function simpan(nilai: Partial<PreferensiPesan>) {
    if (!pref) return;
    const optimistik = { ...pref, ...nilai };
    setPref(optimistik);
    setTersimpan(false);
    setGalat(null);
    try {
      const res = await fetch("/api/pesan/preferensi", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(nilai),
      });
      const data = (await res.json()) as { ok: boolean; preferensi: PreferensiPesan; pesan?: string };
      if (!res.ok || !data.ok) throw new Error(data.pesan ?? "Gagal menyimpan");
      setPref(data.preferensi);
      setTersimpan(true);
      setTimeout(() => setTersimpan(false), 2500);
    } catch (e) {
      setPref(pref);
      setGalat(e instanceof Error ? e.message : "Gagal menyimpan preferensi.");
    }
  }

  if (galat && !pref) {
    return (
      <p role="alert" className="px-4 py-4 text-[12px] text-muted">
        {galat}
      </p>
    );
  }
  if (!pref) {
    return <p className="px-4 py-4 text-[12px] text-muted">Memuat preferensi…</p>;
  }

  const barisSaklar = (
    kunci: keyof PreferensiPesan,
    judul: string,
    keterangan: string,
  ) => (
    <label key={kunci} className="flex items-start justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold text-ink">{judul}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{keterangan}</span>
      </span>
      <input
        type="checkbox"
        checked={Boolean(pref[kunci])}
        onChange={(e) => void simpan({ [kunci]: e.target.checked } as Partial<PreferensiPesan>)}
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--sb-primary)]"
      />
    </label>
  );

  return (
    <div>
      <div className="rounded-sb-sm border border-line bg-white">
        {bagian === "sosial" && (
          <>
            <div className="border-b border-line px-4 py-3">
              <div className="text-[12.5px] font-semibold text-ink">Siapa yang dapat mengirim permintaan pesan</div>
              <select
                value={pref.izinPermintaanPesan}
                onChange={(e) => void simpan({ izinPermintaanPesan: e.target.value as PreferensiPesan["izinPermintaanPesan"] })}
                className="mt-2 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12px] text-ink outline-none focus:border-primary-400"
              >
                {(Object.keys(LABEL_IZIN_PESAN) as (keyof typeof LABEL_IZIN_PESAN)[]).map((k) => (
                  <option key={k} value={k}>{LABEL_IZIN_PESAN[k]}</option>
                ))}
              </select>
            </div>
            <div className="border-t border-line px-4 py-3">
              <div className="text-[12.5px] font-semibold text-ink">Siapa yang dapat mengikuti saya</div>
              <select
                value={pref.izinPengikut}
                onChange={(e) => void simpan({ izinPengikut: e.target.value as PreferensiPesan["izinPengikut"] })}
                className="mt-2 w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12px] text-ink outline-none focus:border-primary-400"
              >
                {(Object.keys(LABEL_IZIN_PENGIKUT) as (keyof typeof LABEL_IZIN_PENGIKUT)[]).map((k) => (
                  <option key={k} value={k}>{LABEL_IZIN_PENGIKUT[k]}</option>
                ))}
              </select>
            </div>
            {barisSaklar("tampilkanStatusOnline", "Siapa yang dapat melihat status kehadiran (online)", "Saat aktif, anggota lain melihat indikator Online di ruang chat. Saat nonaktif, status tidak ditampilkan.")}
            {barisSaklar("tampilkanTerakhirDilihat", "Tampilkan terakhir dilihat", "Waktu aktivitas terakhir hanya tampil bila Anda mengizinkannya.")}
          </>
        )}

        {bagian === "notifikasi" && (
          <>
            {barisSaklar("notifikasiPesan", "Notifikasi pesan masuk", "Tampilkan pemberitahuan dalam aplikasi untuk pesan pribadi baru.")}
            {barisSaklar("notifikasiGrup", "Notifikasi percakapan grup", "Tampilkan pemberitahuan untuk pesan grup baru.")}
            {barisSaklar("notifikasiPermintaan", "Notifikasi permintaan pesan", "Tampilkan pemberitahuan saat ada permintaan pesan baru.")}
            {barisSaklar("pratinjauPesan", "Pratinjau pesan", "Tampilkan isi ringkas pesan pada pemberitahuan. Nonaktifkan untuk privasi lebih.")}
            {barisSaklar("suaraNotifikasi", "Suara notifikasi", "Nada pendek saat pesan baru tiba di ruang chat yang sedang terbuka.")}
          </>
        )}

        {bagian === "komunikasi" && (
          <>
            {barisSaklar("tandaBaca", "Tanda baca (read receipt)", "Saat aktif, lawan bicara melihat pesan sudah Anda baca. Saat nonaktif, Anda juga tidak melihat tanda baca mereka.")}
            {barisSaklar("indikatorMengetik", "Indikator mengetik", "Tampilkan sinyal \"sedang mengetik\" kepada lawan bicara.")}
            {barisSaklar("emailRingkasan", "Ringkasan email pesan", "Satu email ringkasan harian bila ada pesan/belum dibaca (tanpa isi pesan sensitif). Email tidak dikirim untuk setiap pesan.")}
          </>
        )}
      </div>
      {galat && (
        <p role="alert" className="mt-2 text-[11.5px] text-red-700">{galat}</p>
      )}
      {tersimpan && (
        <p className="mt-2 text-[11.5px] font-semibold text-primary-800">✓ Preferensi tersimpan.</p>
      )}
    </div>
  );
}
