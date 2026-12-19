/**
 * Absensi GPS anggota (langkah 46) — validasi titik check-in.
 *
 * Prinsip kejujuran: koordinat disimpan apa adanya untuk verifikasi;
 * validasi hanya menolak yang tidak masuk akal (di luar wilayah Indonesia,
 * akurasi perangkat tidak wajar) — TIDAK ADA klaim "hadir di lokasi"
 * yang tidak dapat dibuktikan.
 */

export const JENIS_ABSENSI = ["kegiatan", "pelatihan", "rapat", "mandiri"] as const;
export type JenisAbsensi = (typeof JENIS_ABSENSI)[number];

export const MAKS_ABSENSI_PER_HARI = 20;

// Batas kotak wilayah Indonesia (termasuk perairan teritorial).
const LAT_MIN = -11.0;
const LAT_MAX = 6.2;
const LNG_MIN = 95.0;
const LNG_MAX = 141.2;
const AKURASI_MIN = 1;
const AKURASI_MAKS = 5000;

export interface TitikGps {
  latitude: number;
  longitude: number;
  accuracyM: number;
}

export type HasilValidasiGps = { valid: true } | { valid: false; reason: string };

export function validasiJenisAbsensi(jenis: string): jenis is JenisAbsensi {
  return (JENIS_ABSENSI as readonly string[]).includes(jenis);
}

export function validasiTitikGps(titik: TitikGps): HasilValidasiGps {
  const { latitude, longitude, accuracyM } = titik;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracyM)) {
    return { valid: false, reason: "Koordinat GPS tidak berupa angka yang valid." };
  }
  if (latitude < LAT_MIN || latitude > LAT_MAX) {
    return { valid: false, reason: "Lintang di luar wilayah Indonesia — periksa izin lokasi perangkat." };
  }
  if (longitude < LNG_MIN || longitude > LNG_MAX) {
    return { valid: false, reason: "Bujur di luar wilayah Indonesia — periksa izin lokasi perangkat." };
  }
  if (accuracyM < AKURASI_MIN || accuracyM > AKURASI_MAKS) {
    return { valid: false, reason: "Akurasi GPS tidak wajar (harus 1–5000 meter) — coba di ruang terbuka." };
  }
  return { valid: true };
}
