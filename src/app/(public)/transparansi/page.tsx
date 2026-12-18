import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Card, CardHeader, EmptyState, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { formatIDR, formatDateID } from "@/lib/format";
import {
  loadPublicTransparency,
  type PublicTransparencyReport,
  type QueryExecutor,
} from "@/lib/public-transparency";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Laporan Keuangan Publik",
  description:
    "Laporan keuangan KWT Srikandi Buana yang telah disahkan pengurus — transparansi publik yang aman: hanya angka resmi yang dibekukan, tanpa data pribadi dan tanpa rincian transaksi.",
};

function rupiah(value: string | number): string {
  return formatIDR(Number(value) || 0);
}

export default async function TransparansiPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.transparencyReport) notFound();

  const loaded = await loadPublicData(
    "public-transparency",
    async () => {
      const sql = getV9Sql();
      const executor: QueryExecutor = async (strings, ...values) => ({
        rows: rowsFromResult<Record<string, unknown>>(await sql(strings, ...values)),
      });
      return loadPublicTransparency(executor);
    },
    [] as PublicTransparencyReport[],
  );

  if (loaded.unavailable) {
    return (
      <div className="sb-shell py-12">
        <div className="sb-label mb-2">Transparansi</div>
        <h1 className="font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]">
          Laporan keuangan publik.
        </h1>
        <p className="mt-2 max-w-2xl text-[13.5px] text-muted">
          Laporan keuangan yang telah disahkan pengurus dipublikasikan di halaman ini.
        </p>
        <PublicDataUnavailable resource="Laporan keuangan publik" retryHref="/transparansi" />
      </div>
    );
  }

  const reports = loaded.data;

  return (
    <div className="sb-shell py-12">
      <div className="sb-label mb-2">Transparansi</div>
      <h1 className="font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]">
        Laporan keuangan publik.
      </h1>
      <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">
        Halaman ini (Government Viewer) memuat laporan keuangan organisasi yang telah
        disahkan secara resmi oleh pengurus beserta penandatanganannya.
      </p>

      <div className="mt-6">
        <Notice tone="info" title="Prinsip keamanan data">
          Hanya laporan yang <strong>berstatus sah</strong> yang dipublikasikan. Angka yang tampil
          adalah snapshot yang dibekukan saat laporan disahkan — bukan data transaksi harian.
          Tidak ada rincian transaksi, nama pribadi, maupun data anggota yang ditampilkan di halaman ini.
        </Notice>
      </div>

      {reports.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Belum ada laporan yang disahkan"
            body="Laporan keuangan akan tampil di halaman ini setelah disahkan pengurus melalui proses persetujuan formal."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {reports.map((report) => (
            <Card key={report.reference_no}>
              <CardHeader
                title={`${report.reference_no} · ${report.title}`}
                subtitle={`Periode ${formatDateID(report.date_start)} — ${formatDateID(report.date_end)} · disahkan ${formatDateID(report.ratified_at)}`}
              />
              <div className="space-y-4 px-5 pb-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">Sah</Badge>
                  {report.closing ? (
                    <Badge tone={report.closing.status === "closed" ? "warning" : "neutral"}>
                      {report.closing.status === "closed"
                        ? `Buku periode ditutup (${report.closing.reference_no})`
                        : `Buku periode dibuka kembali (${report.closing.reference_no})`}
                    </Badge>
                  ) : null}
                  {report.signatures.map((signature) => (
                    <Badge key={`${report.reference_no}-${signature.position}`} tone="neutral">
                      {signature.role_label} · {formatDateID(signature.signed_at)}
                    </Badge>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-line bg-[var(--sb-canvas)] p-3">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Total pendapatan</div>
                    <div className="mt-1 text-[15px] font-semibold tabular-nums text-ink">{rupiah(report.summary.revenue_total)}</div>
                  </div>
                  <div className="rounded-lg border border-line bg-[var(--sb-canvas)] p-3">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Total beban</div>
                    <div className="mt-1 text-[15px] font-semibold tabular-nums text-ink">{rupiah(report.summary.expense_total)}</div>
                  </div>
                  <div className="rounded-lg border border-line bg-[var(--sb-canvas)] p-3">
                    <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">Surplus / defisit</div>
                    <div className="mt-1 text-[15px] font-semibold tabular-nums text-ink">{rupiah(report.summary.surplus)}</div>
                  </div>
                </div>

                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="rounded-lg border border-line">
                    <div className="border-b border-line px-4 py-2 text-[10.5px] font-semibold text-ink2">
                      Rincian pendapatan
                    </div>
                    {report.revenues.length === 0 ? (
                      <div className="px-4 py-3 text-[11px] text-muted">Tidak ada rincian pendapatan.</div>
                    ) : (
                      <table className="w-full text-[11px]">
                        <tbody>
                          {report.revenues.map((row) => (
                            <tr key={`${report.reference_no}-p-${row.account_code}`} className="border-b border-line/60 last:border-0">
                              <td className="px-4 py-1.5 font-mono text-[10px] text-muted2">{row.account_code}</td>
                              <td className="px-4 py-1.5 text-ink2">{row.account_name}</td>
                              <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-ink">{rupiah(row.balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                  <div className="rounded-lg border border-line">
                    <div className="border-b border-line px-4 py-2 text-[10.5px] font-semibold text-ink2">
                      Rincian beban
                    </div>
                    {report.expenses.length === 0 ? (
                      <div className="px-4 py-3 text-[11px] text-muted">Tidak ada rincian beban.</div>
                    ) : (
                      <table className="w-full text-[11px]">
                        <tbody>
                          {report.expenses.map((row) => (
                            <tr key={`${report.reference_no}-b-${row.account_code}`} className="border-b border-line/60 last:border-0">
                              <td className="px-4 py-1.5 font-mono text-[10px] text-muted2">{row.account_code}</td>
                              <td className="px-4 py-1.5 text-ink2">{row.account_name}</td>
                              <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-ink">{rupiah(row.balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                <p className="text-[10.5px] text-muted2">
                  Angka di atas adalah snapshot resmi yang dibekukan saat laporan disahkan
                  ({report.summary.posted_journal_count} jurnal terposting pada periode tersebut).
                  Dokumen laporan lengkap beserta berkas tanda tangan tersedia melalui sekretariat organisasi.
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
