/**
 * Rincian Faktur — logika murni sub-ledger faktur pihak ketiga: validasi
 * rincian baris & jadwal termin, serta perhitungan umur tagihan (aging).
 * Sub-ledger ini tidak menyentuh saldo buku besar — hanya mencatat tagihan.
 */

export interface BarisFakturInput {
  deskripsi: unknown;
  qty: unknown;
  unitPrice: unknown;
}

export interface TerminInput {
  dueDate: unknown;
  amount: unknown;
}

export interface UmurTagihan {
  belumJatuhTempo: number;
  terlambat0_30: number;
  terlambat31_60: number;
  terlambat61_90: number;
  terlambat90Lebih: number;
  sisa: number;
}

const MAKS_QTY = 999999.99;
const MAKS_HARGA = 99999999.99;
const MAKS_TOTAL = 99999999999999.99;

/** Bulatkan ke 2 desimal secara deterministik (presisi rupiah). */
export function bulat2(nilai: number): number {
  const digeser = Number(`${nilai}e+2`);
  if (Number.isFinite(digeser)) return Number(`${Math.round(digeser)}e-2`);
  return Math.round(nilai * 100) / 100;
}

function duaDesimal(nilai: number): boolean {
  return Math.abs(nilai * 100 - Math.round(nilai * 100)) < 1e-6;
}

/** Tanggal kalender valid dalam format YYYY-MM-DD. */
export function tanggalIsoSah(nilai: unknown): nilai is string {
  if (typeof nilai !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(nilai)) return false;
  const [tahun, bulan, hari] = nilai.split("-").map(Number);
  if (bulan < 1 || bulan > 12 || hari < 1 || hari > 31) return false;
  const tanggal = new Date(Date.UTC(tahun, bulan - 1, hari));
  return tanggal.getUTCFullYear() === tahun && tanggal.getUTCMonth() === bulan - 1 && tanggal.getUTCDate() === hari;
}

/** Selisih hari (sampai − dari); positif berarti `sampai` setelah `dua`. */
export function selisihHari(dari: string, sampai: string): number {
  const a = Date.parse(`${dari}T00:00:00Z`);
  const b = Date.parse(`${sampai}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** Validasi rincian baris faktur (1–50 baris). Nilai baris = qty × harga satuan. */
export function validasiBarisFaktur(rows: unknown): { total: number; jumlah: number; galat: string[] } {
  const galat: string[] = [];
  const catat = (pesan: string) => {
    if (galat.length < 5) galat.push(pesan);
  };
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 50) {
    return { total: 0, jumlah: 0, galat: ["Rincian faktur wajib 1–50 baris."] };
  }
  let total = 0;
  rows.forEach((row, index) => {
    const item = row as BarisFakturInput;
    const nomor = index + 1;
    const deskripsi = typeof item?.deskripsi === "string" ? item.deskripsi.trim() : "";
    if (deskripsi.length < 1 || deskripsi.length > 300) {
      catat(`Rincian baris ${nomor}: deskripsi wajib 1–300 karakter.`);
      return;
    }
    const qty = typeof item?.qty === "number" ? item.qty : NaN;
    if (!Number.isFinite(qty) || qty <= 0 || qty > MAKS_QTY || !duaDesimal(qty)) {
      catat(`Rincian baris ${nomor}: jumlah (qty) wajib angka positif maksimal ${MAKS_QTY} dengan 2 desimal.`);
      return;
    }
    const unitPrice = typeof item?.unitPrice === "number" ? item.unitPrice : NaN;
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > MAKS_HARGA || !duaDesimal(unitPrice)) {
      catat(`Rincian baris ${nomor}: harga satuan wajib angka 0–${MAKS_HARGA} dengan 2 desimal.`);
      return;
    }
    const nilai = bulat2(qty * unitPrice);
    if (!(nilai > 0)) {
      catat(`Rincian baris ${nomor}: nilai baris harus lebih besar dari nol.`);
      return;
    }
    total = bulat2(total + nilai);
  });
  if (galat.length) return { total: 0, jumlah: 0, galat };
  if (!(total > 0) || total > MAKS_TOTAL) {
    return { total: 0, jumlah: 0, galat: [`Total faktur harus > 0 dan maksimal ${MAKS_TOTAL}.`] };
  }
  return { total, jumlah: rows.length, galat };
}

/** Validasi jadwal termin (1–24 termin). Jumlah termin wajib sama dengan total faktur. */
export function validasiTermin(terms: unknown, total: number, tanggalFaktur: string): { jumlah: number; galat: string[] } {
  const galat: string[] = [];
  const catat = (pesan: string) => {
    if (galat.length < 5) galat.push(pesan);
  };
  if (!Array.isArray(terms) || terms.length < 1 || terms.length > 24) {
    return { jumlah: 0, galat: ["Jadwal termin wajib 1–24 baris."] };
  }
  let totalTermin = 0;
  terms.forEach((row, index) => {
    const item = row as TerminInput;
    const nomor = index + 1;
    if (!tanggalIsoSah(item?.dueDate)) {
      catat(`Termin ${nomor}: tanggal jatuh tempo wajib tanggal kalender YYYY-MM-DD.`);
      return;
    }
    if (selisihHari(tanggalFaktur, item.dueDate) < 0) {
      catat(`Termin ${nomor}: jatuh tempo tidak boleh sebelum tanggal faktur.`);
      return;
    }
    const nilai = typeof item?.amount === "number" ? item.amount : NaN;
    if (!Number.isFinite(nilai) || nilai <= 0 || nilai > MAKS_TOTAL || !duaDesimal(nilai)) {
      catat(`Termin ${nomor}: jumlah termin wajib angka positif dengan 2 desimal.`);
      return;
    }
    totalTermin = bulat2(totalTermin + nilai);
  });
  if (galat.length) return { jumlah: 0, galat };
  if (bulat2(totalTermin) !== bulat2(total)) {
    return { jumlah: totalTermin, galat: [`Jumlah termin (${totalTermin}) wajib sama dengan total faktur (${total}).`] };
  }
  return { jumlah: terms.length, galat };
}

/** Umur tagihan: sebaran sisa tagihan yang belum dibayar per umur keterlambatan. */
export function umurTagihan(
  terms: { dueDate: string; amount: number; paidAt: string | null }[],
  hariIni: string,
): UmurTagihan {
  const hasil: UmurTagihan = {
    belumJatuhTempo: 0,
    terlambat0_30: 0,
    terlambat31_60: 0,
    terlambat61_90: 0,
    terlambat90Lebih: 0,
    sisa: 0,
  };
  for (const term of terms) {
    if (term.paidAt) continue;
    const nilai = bulat2(term.amount);
    hasil.sisa = bulat2(hasil.sisa + nilai);
    const terlambat = selisihHari(term.dueDate, hariIni);
    if (terlambat < 0) hasil.belumJatuhTempo = bulat2(hasil.belumJatuhTempo + nilai);
    else if (terlambat <= 30) hasil.terlambat0_30 = bulat2(hasil.terlambat0_30 + nilai);
    else if (terlambat <= 60) hasil.terlambat31_60 = bulat2(hasil.terlambat31_60 + nilai);
    else if (terlambat <= 90) hasil.terlambat61_90 = bulat2(hasil.terlambat61_90 + nilai);
    else hasil.terlambat90Lebih = bulat2(hasil.terlambat90Lebih + nilai);
  }
  return hasil;
}

export interface InvoiceTampil {
  id: string;
  invoiceNo: string;
  direction: "piutang" | "utang";
  counterparty: string;
  invoiceDate: string;
  description: string;
  total: number;
  sisa: number;
  status: "terbuka" | "lunas" | "batal";
  lines: { lineNo: number; description: string; qty: number; unitPrice: number; amount: number }[];
  terms: { id: string; termNo: number; dueDate: string; amount: number; paidAt: string | null; paidNote: string | null }[];
}

export interface PihakTampil {
  pihak: string;
  direction: "piutang" | "utang";
  jumlahFaktur: number;
  total: number;
  sisa: number;
  terlambatTerlama: number;
}

/** Ringkasan per pihak dari daftar faktur (faktur batal tidak dihitung). */
export function ringkasanPerPihak(invoices: InvoiceTampil[], hariIni: string): PihakTampil[] {
  const map = new Map<string, PihakTampil>();
  for (const invoice of invoices) {
    if (invoice.status === "batal") continue;
    const kunci = `${invoice.direction}|${invoice.counterparty}`;
    let baris = map.get(kunci);
    if (!baris) {
      baris = {
        pihak: invoice.counterparty,
        direction: invoice.direction,
        jumlahFaktur: 0,
        total: 0,
        sisa: 0,
        terlambatTerlama: 0,
      };
      map.set(kunci, baris);
    }
    baris.jumlahFaktur += 1;
    baris.total = bulat2(baris.total + invoice.total);
    baris.sisa = bulat2(baris.sisa + invoice.sisa);
    for (const term of invoice.terms) {
      if (term.paidAt) continue;
      const terlambat = selisihHari(term.dueDate, hariIni);
      if (terlambat > baris.terlambatTerlama) baris.terlambatTerlama = terlambat;
    }
  }
  return [...map.values()].sort((a, b) => b.sisa - a.sisa || a.pihak.localeCompare(b.pihak, "id"));
}
