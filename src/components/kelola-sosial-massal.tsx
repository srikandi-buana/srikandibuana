"use client";

import { useMemo, useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { hapusHubunganSosialMassal } from "@/app/actions/komunitas";
import type { HubunganSosialSaya } from "@/lib/direktori-anggota";

type Jenis = "ikuti" | "favorit" | "kategori";

const GRUP: Array<{ jenis: Jenis; label: string; sub: string }> = [
  { jenis: "ikuti", label: "Akun yang Anda ikuti", sub: "Berhenti mengikuti beberapa akun sekaligus." },
  { jenis: "favorit", label: "Profil favorit", sub: "Hapus penanda favorit pribadi Anda." },
  { jenis: "kategori", label: "Komunitas yang diikuti", sub: "Berhenti mengikuti komunitas/topik tertentu." },
];

/**
 * Kelola massal hubungan sosial (Pengaturan → 08. Sosial): pilih beberapa
 * baris lalu hapus sekaligus. Setiap penghapusan tercatat di riwayat sosial.
 */
export function KelolaSosialMassal({ hubungan }: { hubungan: HubunganSosialSaya }) {
  const [daftar, setDaftar] = useState<HubunganSosialSaya>(hubungan);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [pesan, setPesan] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [menghapus, setMenghapus] = useState(false);

  const kunci = (jenis: Jenis, id: string) => `${jenis}:${id}`;
  const total = daftar.mengikuti.length + daftar.favorit.length + daftar.kategori.length;

  const barisTerpilihUntukGrup = (jenis: Jenis) => {
    const butir = jenis === "ikuti" ? daftar.mengikuti : jenis === "favorit" ? daftar.favorit : daftar.kategori;
    return butir.filter((item) => terpilih.has(kunci(jenis, item.id)));
  };

  const ubahSatu = (kunciBaris: string, aktif: boolean) => {
    setTerpilih((lama) => {
      const baru = new Set(lama);
      if (aktif) baru.add(kunciBaris);
      else baru.delete(kunciBaris);
      return baru;
    });
  };

  const ubahGrup = (jenis: Jenis, aktif: boolean) => {
    const butir = jenis === "ikuti" ? daftar.mengikuti : jenis === "favorit" ? daftar.favorit : daftar.kategori;
    setTerpilih((lama) => {
      const baru = new Set(lama);
      for (const item of butir) {
        if (aktif) baru.add(kunci(jenis, item.id));
        else baru.delete(kunci(jenis, item.id));
      }
      return baru;
    });
  };

  async function hapusTerpilih() {
    if (!terpilih.size) return;
    setMenghapus(true);
    setPesan(null);
    setGalat(null);
    try {
      const hasil = await hapusHubunganSosialMassal({ target: [...terpilih] });
      if (!hasil.ok) throw new Error(hasil.message);
      const sudah = new Set(terpilih);
      setDaftar((lama) => ({
        mengikuti: lama.mengikuti.filter((item) => !sudah.has(kunci("ikuti", item.id))),
        favorit: lama.favorit.filter((item) => !sudah.has(kunci("favorit", item.id))),
        kategori: lama.kategori.filter((item) => !sudah.has(kunci("kategori", item.id))),
      }));
      setTerpilih(new Set());
      setPesan(hasil.message);
    } catch (reason) {
      setGalat(reason instanceof Error ? reason.message : "Gagal menghapus.");
    } finally {
      setMenghapus(false);
    }
  }

  const pilihanJumlah = useMemo(() => terpilih.size, [terpilih]);

  if (!total) {
    return (
      <div className="rounded-sb-sm border border-line bg-white px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        Belum ada hubungan sosial yang dikelola. Ikuti, tandai favorit, atau bergabung dengan komunitas
        dari Daftar Anggota dan halaman profil.
      </div>
    );
  }

  return (
    <div>
      {GRUP.map((grup) => {
        const butir = grup.jenis === "ikuti" ? daftar.mengikuti : grup.jenis === "favorit" ? daftar.favorit : daftar.kategori;
        const dipilihGrup = barisTerpilihUntukGrup(grup.jenis).length;
        return (
          <div key={grup.jenis} className="mb-3 rounded-sb-sm border border-line bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-ink">
                  {grup.label} ({butir.length})
                </div>
                <div className="mt-0.5 text-[10.5px] text-muted2">{grup.sub}</div>
              </div>
              {butir.length ? (
                <button
                  type="button"
                  onClick={() => ubahGrup(grup.jenis, dipilihGrup < butir.length)}
                  className="sb-btn sb-btn-outline !h-9 sm:!h-7 !px-2.5 text-[11px] sm:text-[10px]"
                >
                  {dipilihGrup < butir.length ? "Pilih semua" : "Kosongkan pilihan"}
                </button>
              ) : null}
            </div>
            {butir.length ? (
              <ul>
                {butir.map((item) => {
                  const kunciBaris = kunci(grup.jenis, item.id);
                  return (
                    <li key={kunciBaris}>
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 border-t border-line px-4 py-2 first:border-t-0">
                        <input
                          type="checkbox"
                          checked={terpilih.has(kunciBaris)}
                          onChange={(event) => ubahSatu(kunciBaris, event.target.checked)}
                          className="h-4 w-4 shrink-0 accent-[var(--sb-primary)]"
                        />
                        <span className="min-w-0 truncate text-[12px] text-ink">{item.label}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-4 py-2.5 text-[11px] text-muted2">Tidak ada baris pada kelompok ini.</div>
            )}
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-2.5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void hapusTerpilih();
          }}
        >
          <ConfirmButton
            title="Hapus hubungan sosial terpilih?"
            body={
              <>
                <span className="font-semibold">{pilihanJumlah} hubungan sosial</span> akan dihapus dari
                daftar Anda dan tercatat pada Riwayat sosial. Anda dapat mengikuti atau menandai favorit
                kembali kapan saja.
              </>
            }
            confirmLabel="Ya, hapus"
            disabled={menghapus || !pilihanJumlah}
            className="sb-btn sb-btn-outline !h-9 !px-4 text-[11px]"
          >
            Hapus pilihan ({pilihanJumlah})
          </ConfirmButton>
        </form>
        {pesan ? <span role="status" className="text-[11px] font-semibold text-primary-700">{pesan}</span> : null}
        {galat ? <p role="alert" className="text-[11px] text-red-700">{galat}</p> : null}
      </div>
    </div>
  );
}
