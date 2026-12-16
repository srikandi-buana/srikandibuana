/**
 * Pengembalian dana & sengketa POS — logika murni register pengembalian
 * kuitansi pembayaran: validasi nilai pengembalian/pembalikan, sisa yang
 * masih dapat dikembalikan, dan label status. Catatan register tidak
 * menyentuh saldo buku besar — hanya mencatat uang yang bergerak.
 */

export type JenisPengembalian = "pengembalian_dana" | "pembalikan_penerimaan";
export type StatusPengembalian = "tercatat" | "dibatalkan";
export type StatusSengketa = "terbuka" | "diselesaikan" | "ditolak";
export type HasilValidasiPengembalian =
  | "ok"
  | "invalid"
  | "exceeds"
  | "reversal-partial"
  | "reversal-linked"
  | "reversal-blocked"
  | "return-blocked";

export interface CatatanPengembalian {
  kind: JenisPengembalian;
  amount: number;
  status: StatusPengembalian;
}

const MAKS_NILAI = 9999999999999999;

function duaDesimal(nilai: number): boolean {
  return Math.abs(nilai * 100 - Math.round(nilai * 100)) < 1e-6;
}

/** Sisa nilai kuitansi yang masih dapat dikembalikan (catatan aktif saja). */
export function sisaPengembalian(nilaKuitasi: number, catatan: CatatanPengembalian[]): number {
  const terpakai = catatan
    .filter((item) => item.status === "tercatat")
    .reduce((akum, item) => akum + item.amount, 0);
  return Math.round((nilaKuitasi - terpakai) * 100) / 100;
}

/** Apakah kuitansi masih dapat dibalikkan penuh (pembalikan penerimaan). */
export function dapatDibalik(
  nilaKuitasi: number,
  sudahDitautkan: boolean,
  catatan: CatatanPengembalian[],
): boolean {
  if (sudahDitautkan) return false;
  return !catatan.some((item) => item.status === "tercatat");
}

/** Validasi pencatatan pengembalian/pembalikan terhadap konteks kuitansi. */
export function validasiPengembalian(input: {
  kind: unknown;
  amount: unknown;
  reason: unknown;
  nilaKuitasi: number;
  sudahDitautkan: boolean;
  catatan: CatatanPengembalian[];
}): { kode: HasilValidasiPengembalian; galat: string[] } {
  const galat: string[] = [];
  const catat = (pesan: string) => {
    if (galat.length < 5) galat.push(pesan);
  };
  const { kind, amount, reason, nilaKuitasi, sudahDitautkan, catatan } = input;

  if (kind !== "pengembalian_dana" && kind !== "pembalikan_penerimaan") {
    catat("Jenis pengembalian wajib pengembalian dana atau pembalikan penerimaan.");
    return { kode: "invalid", galat };
  }

  const nilai = typeof amount === "number" ? amount : NaN;
  if (!Number.isFinite(nilai) || nilai <= 0 || nilai > MAKS_NILAI || !duaDesimal(nilai)) {
    catat("Nilai pengembalian wajib angka positif dengan 2 desimal.");
    return { kode: "invalid", galat };
  }

  const alasan = typeof reason === "string" ? reason.trim() : "";
  if (alasan.length < 3 || alasan.length > 500) {
    catat("Alasan pengembalian wajib 3–500 karakter.");
    return { kode: "invalid", galat };
  }

  const sisa = sisaPengembalian(nilaKuitasi, catatan);
  const aktif = catatan.filter((item) => item.status === "tercatat");

  if (kind === "pembalikan_penerimaan") {
    if (sudahDitautkan) {
      catat("Kuitansi yang sudah ditautkan ke jurnal tidak dapat dibalikkan; catat pengembalian dana dan jurnal pembalik.");
      return { kode: "reversal-linked", galat };
    }
    if (Math.abs(nilai - nilaKuitasi) >= 0.005) {
      catat(`Pembalikan penerimaan wajib sebesar nilai kuitansi penuh (${nilaKuitasi}).`);
      return { kode: "reversal-partial", galat };
    }
    if (aktif.length) {
      catat("Kuitansi dengan catatan pengembalian aktif tidak dapat dibalikkan.");
      return { kode: "reversal-blocked", galat };
    }
    return { kode: "ok", galat };
  }

  if (aktif.some((item) => item.kind === "pembalikan_penerimaan")) {
    catat("Kuitansi yang sudah dibalikkan tidak dapat menerima pengembalian dana.");
    return { kode: "return-blocked", galat };
  }
  if (nilai > sisa + 0.005) {
    catat(`Nilai pengembalian melebihi sisa yang dapat dikembalikan (${sisa}).`);
    return { kode: "exceeds", galat };
  }
  return { kode: "ok", galat };
}

export const labelJenisPengembalian: Record<JenisPengembalian, string> = {
  pengembalian_dana: "Pengembalian dana",
  pembalikan_penerimaan: "Pembalikan penerimaan",
};

export const labelStatusPengembalian: Record<StatusPengembalian, string> = {
  tercatat: "Tercatat",
  dibatalkan: "Dibatalkan",
};

export const labelStatusSengketa: Record<StatusSengketa, string> = {
  terbuka: "Terbuka",
  diselesaikan: "Diselesaikan",
  ditolak: "Ditolak",
};
