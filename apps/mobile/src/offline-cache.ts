/**
 * Cache luring baca-saja (offline read cache).
 *
 * Prinsip jujur: mode luring HANYA menampilkan salinan data yang pernah
 * berhasil dimuat (dengan stempel waktu) — TIDAK ada antrean tulis luring.
 * Tindakan yang butuh server (check-in GPS, ubah status tugas, dsb.) tetap
 * ditolak dengan pesan jujur saat luring, karena menunda pengirimannya akan
 * memalsukan waktu kejadian.
 */
import { File as ExpoFile, Paths } from "expo-file-system";

export type IsiCache<T> = {
  /** Waktu data ini berhasil dimuat dari server (ISO). */
  disimpanPada: string;
  data: T;
};

const namaBerkas = (nama: string) => `sb-luring-${nama}.json`;

/** Simpan salinan data terbaru; gagal diam-diam (cache bersifat bantuan). */
export async function simpanCache<T>(nama: string, data: T): Promise<void> {
  try {
    const isi: IsiCache<T> = { disimpanPada: new Date().toISOString(), data };
    const berkas = new ExpoFile(Paths.cache, namaBerkas(nama));
    await berkas.write(JSON.stringify(isi));
  } catch {
    /* cache penuh/ditulis gagal bukan alasan mengganggu pengguna */
  }
}

/** Baca salinan tersimpan; `null` bila tidak ada/rusak. */
export async function bacaCache<T>(nama: string): Promise<IsiCache<T> | null> {
  try {
    const berkas = new ExpoFile(Paths.cache, namaBerkas(nama));
    const teks = await berkas.text();
    if (!teks) return null;
    const isi = JSON.parse(teks) as IsiCache<T>;
    if (!isi || typeof isi.disimpanPada !== "string" || !("data" in isi)) return null;
    return isi;
  } catch {
    return null;
  }
}

/** Format waktu singkat untuk stempel cache, mis. "30/11 14:05". */
export function waktuSingkat(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${dua(d.getDate())}/${dua(d.getMonth() + 1)} ${dua(d.getHours())}:${dua(d.getMinutes())}`;
}
