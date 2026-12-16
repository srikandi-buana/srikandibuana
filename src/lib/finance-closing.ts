/**
 * finance-closing.ts — logika murni jurnal penutup tahunan (migrasi 0100).
 * Saldo akun pendapatan & beban tahun buku ditutup ke akun ekuitas Saldo Dana
 * Operasional (3-1100) dalam satu jurnal penutup ('closing', 'TUTUP-YYYY',
 * tanggal 31 Desember). Terpisah dari penguncian periode (0034): jurnal
 * penutup mengikuti alur persetujuan jurnal biasa — penyetuju ≠ pembuat.
 *
 * Lapis penjagaan: validasi murni di sini → aksi server (satu rantai CTE
 * atomik) → guard DB (0017/0018/0034/0100). Pesan pengecualian DB dipetakan
 * ke kode hasil lewat pesanGalatPenutup.
 */

export type KodeHasilPenutup =
  | "ok"
  | "invalid"
  | "exists"
  | "empty"
  | "account-missing"
  | "journals-pending"
  | "period-locked"
  | "blocked";

export interface BarisSaldoAkun {
  accountId: string;
  accountType: "pendapatan" | "beban";
  debit: number;
  credit: number;
}

export interface BarisJurnalPenutup {
  accountId: string;
  lineNumber: number;
  memo: string;
  debit: number;
  credit: number;
}

export interface RincianPenutupan {
  baris: BarisJurnalPenutup[];
  labaRugi: number;
}

const bulat2 = (nilai: number): number => Math.round(nilai * 100) / 100;

/**
 * Susun baris jurnal penutup dari saldo akun laba-rugi. Akun pendapatan
 * bersaldo kredit ditutup dengan debit; akun beban bersaldo debit ditutup
 * dengan kredit; selisihnya (laba/rugi) masuk ke akun ekuitas. Saldo nol
 * dilewati. Hasil minimal dua baris bila ada yang ditutup.
 */
export function rincianJurnalPenutup(
  saldo: BarisSaldoAkun[],
  akunEkuitas: { accountId: string; accountCode: string },
): RincianPenutupan {
  const baris: BarisJurnalPenutup[] = [];
  let labaRugi = 0;

  for (const akun of saldo) {
    const bersih = bulat2(
      akun.accountType === "pendapatan" ? akun.credit - akun.debit : akun.debit - akun.credit,
    );
    if (bersih === 0) continue;
    labaRugi = bulat2(labaRugi + (akun.accountType === "pendapatan" ? bersih : -bersih));
    if (akun.accountType === "pendapatan") {
      baris.push({
        accountId: akun.accountId,
        lineNumber: baris.length + 1,
        memo: "Penutupan saldo pendapatan",
        debit: bersih > 0 ? bersih : 0,
        credit: bersih < 0 ? -bersih : 0,
      });
    } else {
      baris.push({
        accountId: akun.accountId,
        lineNumber: baris.length + 1,
        memo: "Penutupan saldo beban",
        debit: bersih < 0 ? -bersih : 0,
        credit: bersih > 0 ? bersih : 0,
      });
    }
  }

  if (labaRugi !== 0) {
    baris.push({
      accountId: akunEkuitas.accountId,
      lineNumber: baris.length + 1,
      memo: labaRugi > 0
        ? `Laba tahun berjalan ditutup ke ${akunEkuitas.accountCode}`
        : `Rugi tahun berjalan ditutup ke ${akunEkuitas.accountCode}`,
      debit: labaRugi < 0 ? -labaRugi : 0,
      credit: labaRugi > 0 ? labaRugi : 0,
    });
  }

  return { baris, labaRugi };
}

export function validasiTahunBuku(tahun: number): Exclude<KodeHasilPenutup, "ok"> | "ok" {
  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) return "invalid";
  return "ok";
}

/**
 * Pemetaan pesan pengecualian basis data (guard 0017/0018/0034/0100 + indeks
 * unik penutupan) ke kode hasil redirect.
 */
export function pesanGalatPenutup(pesan: string): Exclude<KodeHasilPenutup, "ok"> {
  const teks = String(pesan ?? "");
  if (teks.includes("finance_journals_org_closing_ref_idx") || teks.includes("duplicate key")) return "exists";
  if (teks.includes("TUTUP-YYYY") || teks.includes("31 December")) return "invalid";
  if (teks.includes("open finance period")) return "period-locked";
  return "blocked";
}
