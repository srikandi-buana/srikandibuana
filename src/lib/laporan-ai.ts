/**
 * Bantuan AI untuk penyusunan laporan (langkah 45) — draf narasi laporan
 * organisasi disusun AI HANYA dari ringkasan data transaksi nyata yang
 * dikumpulkan dari basis data.
 *
 * Prinsip kejujuran (sama dengan analitik & OCR): persona dilarang mengarang
 * angka/fakta di luar data yang diberikan; bila data kosong, tulis "belum
 * ada data"; layanan AI bermasalah berstatus `unavailable`/`failed`, bukan
 * draf palsu.
 */
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { kirimPesanLLM, type HasilLLM, type PesanLLM } from "@/lib/llm";

export interface RingkasanDataLaporan {
  periode: string; // 'YYYY-MM'
  anggotaAktif: number;
  kegiatan: number;
  programBerjalan: number;
  tugasSelesai: number;
  tugasTotal: number;
  jurnalPosted: number;
  totalDebit: number;
  panenKg: number;
  panenPerKomoditas: Array<{ komoditas: string; beratKg: number }>;
}

export const SISTEM_ASISTEN_LAPORAN = `Kamu adalah asisten penyusun laporan Kelompok Wanita Tani (KWT) Srikandi Buana.
Aturan ketat:
- Susun draf laporan HANYA dari angka dan fakta pada pesan pengguna. JANGAN mengarang angka, tanggal, nama, kegiatan, atau kesimpulan yang tidak didukung data.
- Bila suatu bagian tidak memiliki data, tulis "belum ada data pada periode ini" apa adanya.
- Struktur draf: Judul, Periode, Pendahuluan, Ringkasan Kegiatan, Ringkasan Keuangan, Ringkasan Produksi/Panen, Penutup. Paragraf pendek, bahasa Indonesia formal-sederhana, maksimal sekitar 450 kata.
- Akhiri dengan catatan bahwa draf ini disusun otomatis dari data sistem dan wajib ditinjau pengurus sebelum digunakan.`;

/** Kumpulkan ringkasan data nyata satu periode (YYYY-MM) dari basis data. */
export async function muatRingkasanDataLaporan(organizationId: string, periode: string): Promise<RingkasanDataLaporan> {
  const sql = getV9Sql();
  const dari = `${periode}-01`;
  const [tahunNo, bulanNo] = periode.split("-").map(Number);
  const tahunDepan = bulanNo === 12 ? tahunNo + 1 : tahunNo;
  const bulanDepan = bulanNo === 12 ? 1 : bulanNo + 1;
  const sampai = `${tahunDepan}-${String(bulanDepan).padStart(2, "0")}-01`;

  const [{ n: anggotaAktif } = { n: 0 }] = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.memberships
    WHERE organization_id = ${organizationId} AND status = 'active'
  `);
  const [{ n: kegiatan } = { n: 0 }] = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.field_activities
    WHERE organization_id = ${organizationId}
      AND activity_date >= ${dari}::date AND activity_date < ${sampai}::date
      AND status <> 'cancelled'
  `);
  const [{ n: programBerjalan } = { n: 0 }] = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.field_programs
    WHERE organization_id = ${organizationId} AND status IN ('planned', 'active')
  `);
  const [{ selesai, total } = { selesai: 0, total: 0 }] = rowsFromResult<{ selesai: number; total: number }>(await sql`
    SELECT count(*) FILTER (WHERE status = 'selesai')::int AS selesai, count(*)::int AS total
    FROM v9.field_tasks WHERE organization_id = ${organizationId}
  `);
  const [{ jurnal, debit } = { jurnal: 0, debit: 0 }] = rowsFromResult<{ jurnal: number; debit: number }>(await sql`
    SELECT count(*)::int AS jurnal, COALESCE(sum(total_debit), 0)::float AS debit
    FROM v9.finance_journals
    WHERE organization_id = ${organizationId}
      AND status = 'posted'
      AND journal_date >= ${dari}::date AND journal_date < ${sampai}::date
  `);
  const panenBaris = rowsFromResult<{ komoditas: string; berat: number }>(await sql`
    SELECT commodity AS komoditas, COALESCE(sum(weight_kg), 0)::float AS berat
    FROM v9.agriculture_harvests
    WHERE organization_id = ${organizationId}
      AND harvest_date >= ${dari}::date AND harvest_date < ${sampai}::date
    GROUP BY commodity ORDER BY berat DESC
  `);

  return {
    periode,
    anggotaAktif: anggotaAktif ?? 0,
    kegiatan: kegiatan ?? 0,
    programBerjalan: programBerjalan ?? 0,
    tugasSelesai: selesai ?? 0,
    tugasTotal: total ?? 0,
    jurnalPosted: jurnal ?? 0,
    totalDebit: debit ?? 0,
    panenKg: panenBaris.reduce((a, b) => a + Number(b.berat), 0),
    panenPerKomoditas: panenBaris.map((b) => ({ komoditas: b.komoditas, beratKg: Number(b.berat) })),
  };
}

export function namaBulan(periode: string): string {
  const bulan = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const [tahun, no] = periode.split("-");
  return `${bulan[Number(no) - 1] ?? no} ${tahun}`;
}

/** Susun pesan berisi angka apa adanya untuk LLM. */
export function bangunPromptLaporan(data: RingkasanDataLaporan): PesanLLM {
  const panen = data.panenPerKomoditas.length
    ? data.panenPerKomoditas.map((p) => `- ${p.komoditas}: ${Math.round(p.beratKg)} kg`).join("\n")
    : "- belum ada data pada periode ini";
  return {
    peran: "user",
    isi: `Data sistem periode ${namaBulan(data.periode)} (${data.periode}) — angka apa adanya:
- Anggota aktif: ${data.anggotaAktif}
- Kegiatan terlaksana pada periode: ${data.kegiatan}
- Program berjalan/terencana: ${data.programBerjalan}
- Tugas: ${data.tugasSelesai} selesai dari ${data.tugasTotal}
- Jurnal keuangan posted: ${data.jurnalPosted}, total debit Rp ${Math.round(data.totalDebit)}
- Panen total: ${Math.round(data.panenKg)} kg
${panen}

Susun draf laporan organisasi untuk periode tersebut.`,
  };
}

/** Susun draf laporan dengan AI; status mengikuti kejujuran klien LLM. */
export async function susunDrafLaporan(data: RingkasanDataLaporan): Promise<HasilLLM> {
  return kirimPesanLLM(
    [
      { peran: "system", isi: SISTEM_ASISTEN_LAPORAN },
      bangunPromptLaporan(data),
    ],
    { maksToken: 900 },
  );
}
