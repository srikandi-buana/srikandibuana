/**
 * Logika murni citra lahan (langkah 50) — validasi anotasi, statistik warna,
 * dan ringkasan perubahan antar waktu. Tanpa I/O; dipakai aksi server,
 * konsol web, dan uji.
 *
 * Prinsip jujur:
 * - Statistik warna (rata-rata R/G/B + indeks kehijauan kasar) adalah ANGKA
 *   WARNA yang diukur dari piksel nyata — bukan diagnosis kesehatan tanaman.
 * - Perubahan indeks antar capture hanyalah perubahan warna terukur; sistem
 *   tidak pernah menyimpulkan "sehat", "sakit", "gagal panen", dsb.
 * - Titik anotasi ternormalisasi 0..1 terhadap ukuran gambar — tahan terhadap
 *   penskalaan tampilan.
 */

export type TitikAnotasi = { x: number; y: number };

export const MAKS_TITIK = 64;
export const MIN_TITIK = 3;

/** Validasi poligon anotasi: 3–64 titik, setiap koordinat ternormalisasi 0..1. */
export function validasiTitikAnotasi(input: unknown): { valid: boolean; alasan?: string; hasil?: TitikAnotasi[] } {
  if (!Array.isArray(input)) return { valid: false, alasan: "Titik anotasi harus berupa daftar." };
  if (input.length < MIN_TITIK || input.length > MAKS_TITIK) {
    return { valid: false, alasan: `Poligon butuh ${MIN_TITIK}–${MAKS_TITIK} titik.` };
  }
  const hasil: TitikAnotasi[] = [];
  for (const [index, item] of input.entries()) {
    const isi = (item ?? {}) as Record<string, unknown>;
    const x = Number(isi.x);
    const y = Number(isi.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
      return { valid: false, alasan: `Titik ke-${index + 1} harus bernilai 0 sampai 1 terhadap ukuran gambar.` };
    }
    hasil.push({ x, y });
  }
  return { valid: true, hasil };
}

export type StatistikWarna = {
  meanR: number;
  meanG: number;
  meanB: number;
  greenness: number;
  pixelCount: number;
};

/**
 * Indeks kehijauan kasar dari rata-rata warna: (2G - R - B) / (2 * 255).
 * Rentang -1..1. Murni statistik warna — bukan indeks vegetasi lapangan.
 */
export function hitungKehijauan(meanR: number, meanG: number, meanB: number): number {
  return (2 * meanG - meanR - meanB) / (2 * 255);
}

/** Validasi statistik warna hasil pengukuran piksel di peramban. */
export function validasiStatistik(input: unknown): { valid: boolean; alasan?: string; hasil?: StatistikWarna } {
  const isi = (input ?? {}) as Record<string, unknown>;
  const meanR = Number(isi.meanR);
  const meanG = Number(isi.meanG);
  const meanB = Number(isi.meanB);
  const pixelCount = Number(isi.pixelCount);
  for (const [nama, nilai] of [["merah", meanR], ["hijau", meanG], ["biru", meanB]] as const) {
    if (!Number.isFinite(nilai) || nilai < 0 || nilai > 255) {
      return { valid: false, alasan: `Rata-rata ${nama} harus 0 sampai 255.` };
    }
  }
  if (!Number.isInteger(pixelCount) || pixelCount < 1) {
    return { valid: false, alasan: "Jumlah piksel terukur harus bilangan bulat positif." };
  }
  const greenness = hitungKehijauan(meanR, meanG, meanB);
  return { valid: true, hasil: { meanR, meanG, meanB, greenness, pixelCount } };
}

export type TitikWaktuAnotasi = {
  label: string;
  plotCode: string | null;
  capturedAt: string;
  greenness: number;
};

export type DeretPerubahan = {
  label: string;
  plotCode: string | null;
  titik: Array<{ capturedAt: string; greenness: number }>;
  selisih: number | null;
  keterangan: string;
};

/**
 * Kelompokkan pembacaan anotasi per (petak, label) lalu hitung selisih indeks
 * dari capture terdahulu ke terbaru. Keterangan selalu sebatas fakta warna:
 * "naik"/"turun"/"tetap" beserta angkanya — tanpa klaim agronomis.
 */
export function ringkasanPerubahan(items: TitikWaktuAnotasi[]): DeretPerubahan[] {
  const peta = new Map<string, TitikWaktuAnotasi[]>();
  for (const item of items) {
    const kunci = `${item.plotCode ?? "—"}\u0000${item.label}`;
    const daftar = peta.get(kunci) ?? [];
    daftar.push(item);
    peta.set(kunci, daftar);
  }
  const hasil: DeretPerubahan[] = [];
  for (const daftar of peta.values()) {
    const titik = [...daftar]
      .sort((a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime())
      .map(({ capturedAt, greenness }) => ({ capturedAt, greenness }));
    const selisih = titik.length >= 2 ? titik[titik.length - 1].greenness - titik[0].greenness : null;
    const bulat = (nilai: number) => (Math.round(nilai * 1000) / 1000).toString().replace(".", ",");
    let keterangan = "baru satu kali diukur";
    if (selisih !== null) {
      const arah = Math.abs(selisih) < 0.0005 ? "tetap" : selisih > 0 ? "naik" : "turun";
      keterangan = arah === "tetap"
        ? "indeks warna tetap sejak pengukuran pertama"
        : `indeks warna ${arah} ${bulat(Math.abs(selisih))} sejak pengukuran pertama (perubahan warna, bukan diagnosis)`;
    }
    hasil.push({ label: daftar[0].label, plotCode: daftar[0].plotCode, titik, selisih, keterangan });
  }
  return hasil.sort((a, b) => `${a.plotCode ?? ""}${a.label}`.localeCompare(`${b.plotCode ?? ""}${b.label}`));
}
