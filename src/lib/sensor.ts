/**
 * Logika murni sensor IoT (langkah 49) — validasi pembacaan, evaluasi ambang
 * batas, dan format peringatan. Tanpa I/O: dipakai route ingest, aksi
 * pengelolaan perangkat, dan uji.
 *
 * Prinsip jujur:
 * - Nilai di luar batas wajar metrik DITOLAK (sensor rusak/typo), bukan
 *   diterima lalu "dibersihkan".
 * - Tidak ada ambang batas bawaan yang dikarang — pengurus mengisi ambang
 *   per perangkat; tanpa ambang, tidak ada klaim "aman" maupun "berbahaya".
 * - `recorded_at` harus waktu perangkat yang masuk akal (tidak jauh di masa
 *   depan; tidak lebih dari 30 hari ke belakang) — pembacaan tidak boleh
 *   dipalsukan waktu kirimnya.
 */

export type DefinisiMetrik = {
  label: string;
  satuan: string;
  min: number;
  max: number;
};

/** Metrik yang dikenal beserta batas kewajarannya (menolak nilai mustahil). */
export const METRIK: Record<string, DefinisiMetrik> = {
  suhu_air_c: { label: "Suhu air", satuan: "°C", min: -5, max: 60 },
  ph: { label: "pH air", satuan: "pH", min: 0, max: 14 },
  kekeruhan_ntu: { label: "Kekeruhan", satuan: "NTU", min: 0, max: 4000 },
  oksigen_terlarut_mgL: { label: "Oksigen terlarut", satuan: "mg/L", min: 0, max: 30 },
  salinitas_ppt: { label: "Salinitas", satuan: "ppt", min: 0, max: 50 },
  amonia_mgL: { label: "Amonia", satuan: "mg/L", min: 0, max: 50 },
  kelembapan_tanah_pct: { label: "Kelembapan tanah", satuan: "%", min: 0, max: 100 },
  suhu_udara_c: { label: "Suhu udara", satuan: "°C", min: -20, max: 65 },
  kelembapan_udara_pct: { label: "Kelembapan udara", satuan: "%", min: 0, max: 100 },
  curah_hujan_mm: { label: "Curah hujan", satuan: "mm", min: 0, max: 1000 },
  debit_l_s: { label: "Debit air", satuan: "L/s", min: 0, max: 100000 },
  cahaya_lux: { label: "Intensitas cahaya", satuan: "lux", min: 0, max: 200000 },
};

/** Token perangkat: `sens_` + 48 karakter acak; hanya hash yang disimpan. */
export const TOKEN_PERANGKAT = /^sens_[A-Za-z0-9_-]{48}$/;

export function buatTokenPerangkat(acak: (panjang: number) => string): string {
  return `sens_${acak(48)}`;
}

export type AmbangBatas = { min?: number; max?: number };
export type PetaAmbang = Record<string, AmbangBatas>;

/** Validasi peta ambang batas dari pengurus. */
export function validasiAmbang(input: unknown): { valid: boolean; alasan?: string; hasil?: PetaAmbang } {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { valid: false, alasan: "Ambang batas harus berupa objek." };
  }
  const hasil: PetaAmbang = {};
  for (const [metrik, mentah] of Object.entries(input as Record<string, unknown>)) {
    const definisi = METRIK[metrik];
    if (!definisi) return { valid: false, alasan: `Metrik "${metrik}" tidak dikenal.` };
    if (typeof mentah !== "object" || mentah === null || Array.isArray(mentah)) {
      return { valid: false, alasan: `Ambang batas "${metrik}" harus berupa objek.` };
    }
    const { min, max } = mentah as { min?: unknown; max?: unknown };
    const minOk = min === undefined || min === null;
    const maxOk = max === undefined || max === null;
    if (minOk && maxOk) continue; // tanpa ambang = tanpa klaim
    const minVal = minOk ? undefined : Number(min);
    const maxVal = maxOk ? undefined : Number(max);
    if (minVal !== undefined && (!Number.isFinite(minVal) || minVal < definisi.min || minVal > definisi.max)) {
      return { valid: false, alasan: `Ambang bawah "${metrik}" di luar batas wajar ${definisi.min}–${definisi.max}.` };
    }
    if (maxVal !== undefined && (!Number.isFinite(maxVal) || maxVal < definisi.min || maxVal > definisi.max)) {
      return { valid: false, alasan: `Ambang atas "${metrik}" di luar batas wajar ${definisi.min}–${definisi.max}.` };
    }
    if (minVal !== undefined && maxVal !== undefined && minVal >= maxVal) {
      return { valid: false, alasan: `Ambang bawah "${metrik}" harus lebih kecil dari ambang atas.` };
    }
    hasil[metrik] = { ...(minVal !== undefined ? { min: minVal } : {}), ...(maxVal !== undefined ? { max: maxVal } : {}) };
  }
  return { valid: true, hasil };
}

export type PembacaanMasuk = { metric: string; value: number; unit?: string; recordedAt: string };

export function validasiPembacaan(
  masuk: PembacaanMasuk,
  sekarang: Date = new Date(),
): { valid: boolean; alasan?: string } {
  const definisi = METRIK[masuk.metric];
  if (!definisi) return { valid: false, alasan: `Metrik "${masuk.metric}" tidak dikenal.` };
  if (!Number.isFinite(masuk.value)) return { valid: false, alasan: "Nilai pembacaan bukan angka yang sah." };
  if (masuk.value < definisi.min || masuk.value > definisi.max) {
    return {
      valid: false,
      alasan: `Nilai ${definisi.label} ${masuk.value} di luar batas wajar ${definisi.min}–${definisi.max} ${definisi.satuan}.`,
    };
  }
  const waktu = new Date(masuk.recordedAt);
  if (Number.isNaN(waktu.getTime())) return { valid: false, alasan: "Waktu pencatatan tidak sah." };
  if (waktu.getTime() > sekarang.getTime() + 5 * 60_000) {
    return { valid: false, alasan: "Waktu pencatatan tidak boleh di masa depan." };
  }
  if (waktu.getTime() < sekarang.getTime() - 30 * 24 * 3_600_000) {
    return { valid: false, alasan: "Waktu pencatatan lebih lama dari 30 hari." };
  }
  return { valid: true };
}

/**
 * Evaluasi satu pembacaan terhadap ambang batas perangkat.
 * Mengembalikan 'aman' hanya bila ada ambang yang berlaku DAN nilai di
 * dalamnya — tanpa ambang, hasilnya 'tanpa_ambang' (tanpa klaim).
 */
export function evaluasiAmbang(
  peta: PetaAmbang,
  metrik: string,
  nilai: number,
): "aman" | "di_batas_atas" | "di_batas_bawah" | "tanpa_ambang" {
  const ambang = peta[metrik];
  if (!ambang || (ambang.min === undefined && ambang.max === undefined)) return "tanpa_ambang";
  if (ambang.max !== undefined && nilai > ambang.max) return "di_batas_atas";
  if (ambang.min !== undefined && nilai < ambang.min) return "di_batas_bawah";
  return "aman";
}
