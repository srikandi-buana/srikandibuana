import type { Metadata } from "next";
import { Sprout, TriangleAlert } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { konfigurasiLLM } from "@/lib/llm";
import {
  deteksiAnomaliDariJurnal,
  muatJurnalOrganisasi,
  muatPanenOrganisasi,
  prediksiPanenDariDeret,
  type HasilPrediksiPanen,
} from "@/lib/analitik";
import { formatDateID, formatNumber } from "@/lib/format";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";
import { RingkasanPanel } from "./ringkasan-panel";

export const metadata: Metadata = { title: "Analitik Cerdas" };

/**
 * Analitik cerdas (langkah 43) — prediksi hasil panen & deteksi anomali
 * keuangan dari data transaksi nyata.
 *
 * Kejujuran: prediksi dilabeli "proyeksi" (bukan kepastian), anomali
 * dilabeli "indikasi untuk ditinjau" (bukan tuduhan), data tidak cukup
 * ditampilkan sebagai tidak cukup — tidak pernah dipaksakan menjadi angka.
 */
export default async function AnalitikCerdasPage() {
  const identity = await requireIdentity("organization:read");
  const sql = getV9Sql();

  const petaPanen = await muatPanenOrganisasi(identity.organizationId);
  const prediksi: HasilPrediksiPanen[] = [...petaPanen.entries()]
    .map(([komoditas, deret]) => prediksiPanenDariDeret(komoditas, deret))
    .sort((a, b) => a.komoditas.localeCompare(b.komoditas));
  const anomali = deteksiAnomaliDariJurnal(await muatJurnalOrganisasi(identity.organizationId, 6));

  const riwayat = rowsFromResult<{ id: string; content: string; status: string; detail: string | null; created_at: string }>(await sql`
    SELECT id::text AS id, content, status, detail, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
    FROM v9.analytics_runs
    WHERE organization_id = ${identity.organizationId}
    ORDER BY created_at DESC
    LIMIT 5
  `);

  const aiReady = konfigurasiLLM() !== null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Kecerdasan (AI)"
        title="Analitik Cerdas"
        description="Proyeksi hasil panen dan deteksi anomali keuangan dihitung dari data transaksi nyata. Proyeksi bukan kepastian; indikasi anomali adalah bahan tinjauan, bukan tuduhan."
      />

      {!aiReady ? (
        <div className="mb-5">
          <Notice tone="warning" title="Asisten AI belum dikonfigurasi">
            Angka analitik di halaman ini tetap dihitung dari data nyata. Ringkasan AI akan dilaporkan sebagai tidak
            tersedia (AI_API_KEY belum diisi di server) — bukan dikarang.
          </Notice>
        </div>
      ) : null}

      {/* Prediksi hasil panen */}
      <Card>
        <CardHeader
          title="Proyeksi hasil panen"
          subtitle="Kuadrat terkecil atas 12 bulan panen terakhir per komoditas — label proyeksi, bukan kepastian."
        />
        {prediksi.length === 0 ? (
          <EmptyState
            icon={<Sprout size={20} aria-hidden />}
            title="Belum ada data panen"
            body="Proyeksi dihitung setelah minimal 3 periode panen tercatat. Catat panen pada modul pertanian terlebih dahulu."
          />
        ) : (
          <div className="overflow-x-auto px-4 pb-4">
            <table className="w-full min-w-[680px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-[10.5px] uppercase tracking-wide text-muted2">
                  <th className="py-2 pr-3 font-semibold">Komoditas</th>
                  <th className="py-2 pr-3 font-semibold">Sampel</th>
                  <th className="py-2 pr-3 font-semibold">Rata-rata 3 periode</th>
                  <th className="py-2 pr-3 font-semibold">Tren / periode</th>
                  <th className="py-2 font-semibold">Proyeksi periode berikutnya</th>
                </tr>
              </thead>
              <tbody>
                {prediksi.map((p) => (
                  <tr key={p.komoditas} className="border-b border-line/60 last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-ink">{p.komoditas}</td>
                    {p.status === "ok" ? (
                      <>
                        <td className="py-2.5 pr-3 text-muted">{p.sampel} periode</td>
                        <td className="py-2.5 pr-3 tabular-nums text-ink">{formatNumber(Math.round(p.rerataTigaPeriode))} kg</td>
                        <td className={`py-2.5 pr-3 tabular-nums ${p.trenPerPeriode >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                          {p.trenPerPeriode >= 0 ? "+" : ""}{formatNumber(Math.round(p.trenPerPeriode))} kg
                        </td>
                        <td className="py-2.5 tabular-nums text-ink">
                          <strong>{formatNumber(Math.round(p.proyeksiKg))} kg</strong>
                          <span className="ml-1.5 text-[11px] text-muted">
                            (rentang {formatNumber(Math.round(p.rentangBawah))}–{formatNumber(Math.round(p.rentangAtas))} kg)
                          </span>
                        </td>
                      </>
                    ) : (
                      <td colSpan={4} className="py-2.5 text-amber-700">
                        <TriangleAlert size={12} className="mr-1 inline" aria-hidden />
                        Belum dapat diproyeksikan — {p.reason}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Deteksi anomali keuangan */}
      <div className="mt-5">
        <Card>
          <CardHeader
            title="Deteksi anomali keuangan"
            subtitle="6 bulan terakhir, jurnal posted. Aturan transparan: lonjakan ≥3× median, duplikasi deskripsi+nominal ≤7 hari."
          />
          {anomali.status === "unavailable" ? (
            <EmptyState
              title="Tidak ada transaksi untuk dianalisis"
              body={anomali.reason}
            />
          ) : anomali.indikasi.length === 0 ? (
            <EmptyState
              title="Tidak ada indikasi anomali"
              body={`Seluruh ${anomali.jumlahTransaksi} transaksi posted periode ini berada dalam pola wajar (median Rp ${formatNumber(Math.round(anomali.median))}).`}
            />
          ) : (
            <div className="overflow-x-auto px-4 pb-4">
              <table className="w-full min-w-[720px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line text-[10.5px] uppercase tracking-wide text-muted2">
                    <th className="py-2 pr-3 font-semibold">Tanggal</th>
                    <th className="py-2 pr-3 font-semibold">Referensi</th>
                    <th className="py-2 pr-3 font-semibold">Deskripsi</th>
                    <th className="py-2 pr-3 font-semibold">Nominal</th>
                    <th className="py-2 pr-3 font-semibold">Indikasi</th>
                    <th className="py-2 font-semibold">Alasan</th>
                  </tr>
                </thead>
                <tbody>
                  {anomali.indikasi.map((i, idx) => (
                    <tr key={`${i.referensi}-${i.aturan}-${idx}`} className="border-b border-line/60 last:border-0 align-top">
                      <td className="py-2.5 pr-3 tabular-nums text-muted">{formatDateID(i.tanggal)}</td>
                      <td className="py-2.5 pr-3 font-medium text-ink">{i.referensi}</td>
                      <td className="py-2.5 pr-3 text-muted">{i.deskripsi}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-ink">Rp {formatNumber(Math.round(i.nominal))}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={i.severity === "tinggi" ? "danger" : "warning"}>
                          {i.aturan === "lonjakan_nominal" ? "Lonjakan nominal" : "Kemungkinan duplikat"}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-muted">{i.alasan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                Indikasi dihasilkan aturan statistik otomatis untuk membantu peninjauan — bukan tuduhan kesalahan.
                Tinjau bukti pendukung sebelum mengambil tindakan.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Ringkasan AI + riwayat */}
      <div className="mt-5">
        <Card>
          <CardHeader
            title="Ringkasan AI"
            subtitle="Narasi untuk pengurus dari angka di atas — dilarang mengarang apa pun di luar data."
          />
          <div className="px-4 pb-4">
            <RingkasanPanel />
            {riwayat.length > 0 ? (
              <div className="mt-5">
                <h3 className="sb-label mb-2">Riwayat ringkasan</h3>
                <ul className="flex flex-col gap-2">
                  {riwayat.map((r) => (
                    <li key={r.id} className="rounded-xl border border-line px-3.5 py-2.5">
                      <div className="mb-1 flex items-center gap-2">
                        <Badge tone={r.status === "sent" ? "success" : r.status === "failed" ? "danger" : "warning"}>
                          {r.status === "sent" ? "Terkirim" : r.status === "failed" ? "Gagal" : "Tidak tersedia"}
                        </Badge>
                        <span className="text-[10.5px] text-muted2">{formatDateID(r.created_at)}</span>
                        {r.detail ? <span className="text-[10.5px] text-amber-700">{r.detail}</span> : null}
                      </div>
                      <p className="line-clamp-3 text-[12px] leading-relaxed text-muted">{r.content}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
