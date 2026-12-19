/**
 * Analitik cerdas (langkah 43) — prediksi hasil panen & deteksi anomali
 * keuangan dari data transaksi NYATA (bukan hasil karangan).
 *
 * Prinsip kejujuran:
 * - Prediksi panen = proyeksi statistik (tren kuadrat terkecil + rentang
 *   penyimpangan), dilabeli "proyeksi", bukan kepastian; data < 3 periode
 *   berstatus `unavailable`, tidak dipaksakan.
 * - Deteksi anomali = kandidat indikasi berbasis aturan transparan
 *   (lonjakan terhadap median, kemungkinan duplikat), dilabeli "indikasi
 *   untuk ditinjau", bukan tuduhan.
 * - Narasi AI di atas angka-angka ini dilarang mengarang apa pun di luar
 *   data yang diberikan (lihat SISTEM_RINGKASAN_ANALITIK).
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { kirimPesanLLM, type HasilLLM, type PesanLLM } from "@/lib/llm";

/* ── Tipe ── */
export interface TitikPanen {
  periode: string; // 'YYYY-MM'
  beratKg: number;
}

export type HasilPrediksiPanen =
  | {
      status: "ok";
      komoditas: string;
      sampel: number;
      rerataTigaPeriode: number;
      trenPerPeriode: number;
      proyeksiKg: number;
      rentangBawah: number;
      rentangAtas: number;
    }
  | { status: "unavailable"; komoditas: string; reason: string };

export interface TransaksiKeuangan {
  tanggal: string; // 'YYYY-MM-DD'
  deskripsi: string;
  nominal: number;
  referensi: string;
}

export interface IndikasiAnomali {
  tanggal: string;
  referensi: string;
  deskripsi: string;
  nominal: number;
  aturan: "lonjakan_nominal" | "kemungkinan_duplikat";
  severity: "sedang" | "tinggi";
  alasan: string;
}

export type HasilAnomali =
  | {
      status: "ok";
      jumlahTransaksi: number;
      median: number;
      indikasi: IndikasiAnomali[];
    }
  | { status: "unavailable"; reason: string };

/* ── Prediksi panen (fungsi murni) ── */

export function prediksiPanenDariDeret(komoditas: string, deret: readonly TitikPanen[]): HasilPrediksiPanen {
  const urut = [...deret].sort((a, b) => a.periode.localeCompare(b.periode));
  if (urut.length < 3) {
    return {
      status: "unavailable",
      komoditas,
      reason: `Data panen minimal 3 periode; baru terkumpul ${urut.length} periode.`,
    };
  }
  const n = urut.length;
  const y = urut.map((t) => t.beratKg);
  const rerataTigaPeriode = y.slice(-3).reduce((a, b) => a + b, 0) / 3;

  // Kuadrat terkecil sederhana atas indeks periode → tren + proyeksi periode berikutnya.
  const xRerata = (n - 1) / 2;
  const yRerata = y.reduce((a, b) => a + b, 0) / n;
  let pembilang = 0;
  let penyebut = 0;
  for (let i = 0; i < n; i++) {
    pembilang += (i - xRerata) * (y[i] - yRerata);
    penyebut += (i - xRerata) * (i - xRerata);
  }
  const trenPerPeriode = penyebut === 0 ? 0 : pembilang / penyebut;
  const potong = yRerata - trenPerPeriode * xRerata;
  const proyeksiKg = Math.max(0, potong + trenPerPeriode * n);

  // Penyimpangan rata-rata dari garis tren (MAD-like) → rentang wajar proyeksi.
  let simpangan = 0;
  for (let i = 0; i < n; i++) {
    simpangan += Math.abs(y[i] - (potong + trenPerPeriode * i));
  }
  simpangan /= n;

  return {
    status: "ok",
    komoditas,
    sampel: n,
    rerataTigaPeriode,
    trenPerPeriode,
    proyeksiKg,
    rentangBawah: Math.max(0, proyeksiKg - 1.5 * simpangan),
    rentangAtas: proyeksiKg + 1.5 * simpangan,
  };
}

/* ── Deteksi anomali keuangan (fungsi murni) ── */

function median(nominal: readonly number[]): number {
  if (nominal.length === 0) return 0;
  const urut = [...nominal].sort((a, b) => a - b);
  const tengah = Math.floor(urut.length / 2);
  return urut.length % 2 === 1 ? urut[tengah] : (urut[tengah - 1] + urut[tengah]) / 2;
}

function selisihHari(a: string, b: string): number {
  return Math.abs(new Date(`${a}T00:00:00Z`).getTime() - new Date(`${b}T00:00:00Z`).getTime()) / 86_400_000;
}

export function deteksiAnomaliDariJurnal(transaksi: readonly TransaksiKeuangan[]): HasilAnomali {
  if (transaksi.length === 0) {
    return { status: "unavailable", reason: "Tidak ada transaksi jurnal posted pada periode ini." };
  }
  const urut = [...transaksi].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const medianNominal = median(urut.map((t) => t.nominal));
  const indikasi: IndikasiAnomali[] = [];

  // Aturan 1 — lonjakan nominal terhadap median periode (median tahan outlier).
  if (medianNominal > 0) {
    for (const t of urut) {
      const rasio = t.nominal / medianNominal;
      if (rasio >= 3) {
        indikasi.push({
          ...t,
          aturan: "lonjakan_nominal",
          severity: rasio >= 10 ? "tinggi" : "sedang",
          alasan: `Nominal ${Math.round(rasio)}× lipat dari median periode ini (Rp ${Math.round(medianNominal).toLocaleString("id-ID")}).`,
        });
      }
    }
  }

  // Aturan 2 — kemungkinan duplikat: deskripsi + nominal sama dalam 7 hari.
  const terakhir = new Map<string, TransaksiKeuangan>();
  for (const t of urut) {
    const kunci = `${t.deskripsi.trim().toLowerCase()}|${t.nominal}`;
    const sebelumnya = terakhir.get(kunci);
    if (sebelumnya && selisihHari(sebelumnya.tanggal, t.tanggal) <= 7) {
      indikasi.push({
        ...t,
        aturan: "kemungkinan_duplikat",
        severity: "sedang",
        alasan: `Sama dengan ${sebelumnya.referensi} (${sebelumnya.tanggal}) — deskripsi dan nominal identik dalam 7 hari.`,
      });
    }
    terakhir.set(kunci, t);
  }

  return { status: "ok", jumlahTransaksi: urut.length, median: medianNominal, indikasi };
}

/* ── Pemuat data (SQL nyata) ── */

export async function muatPanenOrganisasi(organizationId: string): Promise<Map<string, TitikPanen[]>> {
  const sql = getV9Sql();
  const baris = rowsFromResult<{ commodity: string; periode: string; berat: number }>(await sql`
    SELECT commodity, to_char(harvest_date, 'YYYY-MM') AS periode, sum(weight_kg)::float AS berat
    FROM v9.agriculture_harvests
    WHERE organization_id = ${organizationId}
      AND harvest_date >= ((now() AT TIME ZONE 'Asia/Jakarta')::date - make_interval(months => 12))
    GROUP BY commodity, to_char(harvest_date, 'YYYY-MM')
    ORDER BY commodity, periode
  `);
  const peta = new Map<string, TitikPanen[]>();
  for (const b of baris) {
    const daftar = peta.get(b.commodity) ?? [];
    daftar.push({ periode: b.periode, beratKg: Number(b.berat) });
    peta.set(b.commodity, daftar);
  }
  return peta;
}

export async function muatJurnalOrganisasi(organizationId: string, bulan: number): Promise<TransaksiKeuangan[]> {
  const sql = getV9Sql();
  return rowsFromResult<TransaksiKeuangan>(await sql`
    SELECT to_char(journal_date, 'YYYY-MM-DD') AS tanggal,
      description AS deskripsi, total_debit::float AS nominal, reference_no AS referensi
    FROM v9.finance_journals
    WHERE organization_id = ${organizationId}
      AND status = 'posted'
      AND journal_date >= ((now() AT TIME ZONE 'Asia/Jakarta')::date - make_interval(months => ${bulan}))
    ORDER BY journal_date
  `);
}

/* ── Narasi AI di atas angka nyata ── */

export const SISTEM_RINGKASAN_ANALITIK = `Kamu adalah analis internal Kelompok Wanita Tani (KWT) Srikandi Buana.
Aturan ketat:
- HANYA analisis angka yang diberikan pada pesan pengguna. JANGAN mengarang angka, tanggal, nama, atau fakta apa pun di luar data tersebut.
- Bila data tidak cukup untuk kesimpulan, katakan "data belum cukup" apa adanya.
- Gunakan bahasa Indonesia ringkas (maksimal sekitar 200 kata), paragraf pendek atau poin.
- Wajib mengingatkan: proyeksi panen bukan kepastian, dan indikasi anomali adalah bahan tinjauan — bukan tuduhan.`;

export function bangunPromptAnalitik(
  prediksi: readonly HasilPrediksiPanen[],
  anomali: HasilAnomali,
): PesanLLM {
  const barisPrediksi = prediksi.map((p) =>
    p.status === "ok"
      ? `- ${p.komoditas}: ${p.sampel} periode, tren ${p.trenPerPeriode >= 0 ? "+" : ""}${Math.round(p.trenPerPeriode)} kg/periode, proyeksi periode berikutnya ${Math.round(p.proyeksiKg)} kg (rentang ${Math.round(p.rentangBawah)}–${Math.round(p.rentangAtas)} kg).`
      : `- ${p.komoditas}: tidak diprediksi (${p.reason})`,
  ).join("\n");

  const barisAnomali = anomali.status === "ok"
    ? `${anomali.jumlahTransaksi} transaksi posted, median nominal Rp ${Math.round(anomali.median).toLocaleString("id-ID")}, ${anomali.indikasi.length} indikasi:\n` +
      anomali.indikasi.slice(0, 10).map((i) => `- ${i.tanggal} ${i.referensi}: ${i.aturan} (${i.severity}) — ${i.alasan}`).join("\n")
    : `Anomali keuangan: ${anomali.reason}`;

  return {
    peran: "user",
    isi: `Data analitik organisasi (angka apa adanya):\n\n[PREDIKSI PANEN]\n${barisPrediksi}\n\n[ANOMALI KEUANGAN]\n${barisAnomali}\n\nTulis ringkasan untuk pengurus.`,
  };
}

/** Hasilkan ringkasan AI; status mengikuti kejujuran klien LLM (tanpa karangan). */
export async function ringkasAnalitikDenganAI(
  prediksi: readonly HasilPrediksiPanen[],
  anomali: HasilAnomali,
): Promise<HasilLLM> {
  return kirimPesanLLM(
    [
      { peran: "system", isi: SISTEM_RINGKASAN_ANALITIK },
      bangunPromptAnalitik(prediksi, anomali),
    ],
    { maksToken: 500 },
  );
}
