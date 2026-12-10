"use client";

/**
 * Kontrol preferensi chat untuk /app/pengaturan (bagian 08 Sosial, 09
 * Notifikasi, dan 10 Komunikasi). Setiap kontrol memiliki efek nyata pada
 * sistem pesan (lib/pesan + /api/pesan/*) — bukan tempelan.
 */
import { useCallback, useEffect, useState } from "react";
import type { PreferensiPesan } from "@/lib/pesan";

interface Props {
  bagian: "sosial" | "notifikasi" | "komunikasi" | "sapu";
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

async function ambilJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { ok?: boolean; pesan?: string };
  if (!res.ok || data.ok === false) throw new Error(data.pesan ?? "Permintaan gagal.");
  return data;
}

export function PengaturanPesan({ bagian }: Props) {
  const [pref, setPref] = useState<PreferensiPesan | null>(null);
  const [tersimpan, setTersimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [hasilSapu, setHasilSapu] = useState<string | null>(null);
  const [menyapu, setMenyapu] = useState(false);

  /** Sapu bersih data pesan di sisi pengguna — aman, tidak menghapus pesan siapa pun. */
  async function sapuBersih() {
    if (!window.confirm(
      "Sapu bersih akan mengosongkan seluruh riwayat percakapan dari tampilan Anda, "
      + "membersihkan langganan push yang tidak aktif, dan menghapus jejak mengetik. "
      + "Pesan milik orang lain tidak terhapus. Lanjutkan?",
    )) return;
    setMenyapu(true);
    setHasilSapu(null);
    setGalat(null);
    try {
      const res = await fetch("/api/pesan/sapu", { method: "POST" });
      const data = (await res.json()) as { ok: boolean; tersembunyi?: number; push?: number; pesan?: string };
      if (!res.ok || data.ok === false) throw new Error(data.pesan ?? "Sapu bersih gagal.");
      setHasilSapu(
        `Selesai — ${data.tersembunyi ?? 0} pesan dikosongkan dari tampilan Anda, `
        + `${data.push ?? 0} langganan push lama dibersihkan.`,
      );
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Sapu bersih gagal.");
    } finally {
      setMenyapu(false);
    }
  }
  const [statusPush, setStatusPush] = useState<"memuat" | "aktif" | "nonaktif" | "tidak_tersedia">("memuat");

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

  // Status langganan Web Push perangkat ini.
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatusPush("tidak_tersedia");
      return;
    }
    void (async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const langganan = await reg?.pushManager.getSubscription();
        setStatusPush(langganan ? "aktif" : "nonaktif");
      } catch {
        setStatusPush("tidak_tersedia");
      }
    })();
  }, []);

  function base64KeUint8(base64: string): Uint8Array {
    const polos = (base64 + "===".slice((base64.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    const mentah = atob(polos);
    return Uint8Array.from(mentah, (c) => c.charCodeAt(0));
  }

  async function aktifkanPush() {
    try {
      const izin = await Notification.requestPermission();
      if (izin !== "granted") {
        setGalat("Izin notifikasi tidak diberikan oleh browser.");
        return;
      }
      const vapid = await ambilJson<{ tersedia: boolean; publicKey: string | null }>("/api/pesan/push/vapid");
      if (!vapid.tersedia || !vapid.publicKey) {
        setGalat("Layanan push belum dikonfigurasi pada server.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const langganan = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64KeUint8(vapid.publicKey) as unknown as BufferSource,
      });
      await ambilJson("/api/pesan/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ langganan: langganan.toJSON() }),
      });
      setStatusPush("aktif");
      void simpan({ notifikasiPush: true });
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengaktifkan notifikasi push.");
    }
  }

  async function nonaktifkanPush() {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const langganan = await reg?.pushManager.getSubscription();
      if (langganan) {
        await ambilJson("/api/pesan/push/subscribe", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: langganan.endpoint }),
        });
        await langganan.unsubscribe();
      }
      setStatusPush("nonaktif");
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal menonaktifkan push.");
    }
  }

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
            <div className="border-t border-line px-4 py-3">
              <div className="text-[12.5px] font-semibold text-ink">Notifikasi push (Web Push)</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                Pemberitahuan muncul di perangkat ini bahkan saat tab ditutup. Kanal resmi: Web Push (VAPID) — bukan Telegram.
              </p>
              <div className="mt-2 flex items-center gap-2">
                {statusPush === "memuat" && <span className="text-[11px] text-muted">Memeriksa perangkat…</span>}
                {statusPush === "tidak_tersedia" && (
                  <span className="text-[11px] text-muted">Browser ini tidak mendukung Web Push.</span>
                )}
                {statusPush === "nonaktif" && (
                  <button type="button" onClick={() => void aktifkanPush()} className="sb-btn sb-btn-primary min-h-8 px-3 text-[11.5px]">
                    Aktifkan notifikasi push
                  </button>
                )}
                {statusPush === "aktif" && (
                  <button type="button" onClick={() => void nonaktifkanPush()} className="sb-btn sb-btn-outline min-h-8 px-3 text-[11.5px]">
                    Nonaktifkan push di perangkat ini
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {bagian === "komunikasi" && (
          <>
            {barisSaklar("tandaBaca", "Tanda baca (read receipt)", "Saat aktif, lawan bicara melihat pesan sudah Anda baca. Saat nonaktif, Anda juga tidak melihat tanda baca mereka.")}
            {barisSaklar("indikatorMengetik", "Indikator mengetik", "Tampilkan sinyal \"sedang mengetik\" kepada lawan bicara.")}
            {barisSaklar("emailRingkasan", "Ringkasan email pesan", "Satu email ringkasan harian bila ada pesan/belum dibaca (tanpa isi pesan sensitif). Email tidak dikirim untuk setiap pesan.")}
          </>
        )}

        {bagian === "sapu" && (
          <div className="px-4 py-4">
            <div className="text-[12.5px] font-semibold text-ink">Sapu bersih data pesan</div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Mengosongkan seluruh riwayat percakapan dari tampilan Anda (lawan bicara tidak
              terpengaruh), membersihkan langganan notifikasi push yang sudah tidak aktif, dan
              menghapus jejak "sedang mengetik". Tindakan ini tidak menghapus pesan siapa pun
              dan dapat dilakukan kapan saja.
            </p>
            <button
              type="button"
              onClick={() => void sapuBersih()}
              disabled={menyapu}
              className="mt-3 inline-flex min-h-9 items-center rounded-xl bg-[var(--sb-primary)] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {menyapu ? "Menyapu bersih…" : "Sapu bersih sekarang"}
            </button>
            {hasilSapu && (
              <p role="status" className="mt-2 text-[11.5px] font-semibold text-primary-800">{hasilSapu}</p>
            )}
          </div>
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
