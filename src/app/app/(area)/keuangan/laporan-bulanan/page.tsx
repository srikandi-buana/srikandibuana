import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { formatIDR } from "@/lib/format";
import {
  loadMonthlyReports,
  monthlyReportRange,
  type MonthlyReportRow,
  type QueryExecutor,
} from "@/lib/finance-monthly-reports";

export const metadata: Metadata = { title: "Laporan Bulanan" };

function monthShift(month: string, delta: number): string {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`));
}

function rupiah(value: number): string {
  return formatIDR(value);
}

function ReportTable({
  rows,
  valueLabel,
  valueOf,
  emptyText,
}: {
  rows: MonthlyReportRow[];
  valueLabel: string;
  valueOf: (row: MonthlyReportRow) => number;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return <div className="p-4"><EmptyState title="Tidak ada baris" body={emptyText} /></div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.08em] text-muted">
            <th className="px-4 py-2 font-semibold">Kode</th>
            <th className="px-4 py-2 font-semibold">Nama akun</th>
            <th className="px-4 py-2 text-right font-semibold">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.account_code} className="border-b border-line/60 last:border-0">
              <td className="px-4 py-1.5 font-mono text-[10px] text-muted2">{row.account_code}</td>
              <td className="px-4 py-1.5 text-ink2">{row.account_name}</td>
              <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-ink">{rupiah(valueOf(row))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function LaporanBulananPage({
  searchParams,
}: {
  searchParams?: Promise<{ bulan?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const params = await searchParams;
  const sql = getV9Sql();
  const executor: QueryExecutor = async (strings, ...values) => ({
    rows: rowsFromResult<Record<string, unknown>>(await sql(strings, ...values)),
  });

  let month = String(params?.bulan ?? "").trim();
  if (!monthlyReportRange(month)) {
    month = "";
    try {
      const latest = rowsFromResult<{ m: string | null }>(await sql`
        SELECT to_char(max(journal_date), 'YYYY-MM') AS m
        FROM v9.finance_journals
        WHERE organization_id = ${identity.organizationId}
          AND status = 'posted'
      `)[0]?.m;
      const now = new Date();
      month = latest ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    } catch (reason) {
      console.warn("[finance-monthly] latest month unavailable", reason instanceof Error ? reason.name : "UnknownError");
      const now = new Date();
      month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    }
  }

  let reports: Awaited<ReturnType<typeof loadMonthlyReports>> = null;
  let unavailable = false;
  try {
    reports = await loadMonthlyReports(executor, identity.organizationId, month);
  } catch (reason) {
    unavailable = true;
    console.warn("[finance-monthly] reports unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title={`Laporan bulanan · ${monthLabel(month)}`}
        description="Neraca, Laba Rugi, dan Arus Kas otomatis dari jurnal yang sudah terposting — dihitung ulang setiap kali halaman dibuka."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/app/keuangan/laporan-bulanan?bulan=${monthShift(month, -1)}`} className="sb-btn sb-btn-outline !h-8">
              <ChevronLeft size={13} /> {monthLabel(monthShift(month, -1))}
            </Link>
            <Link href={`/app/keuangan/laporan-bulanan?bulan=${monthShift(month, 1)}`} className="sb-btn sb-btn-outline !h-8">
              {monthLabel(monthShift(month, 1))} <ChevronRight size={13} />
            </Link>
          </div>
        }
      />

      <form method="get" className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-[10px] font-semibold text-ink2">
          Pilih bulan
          <input
            type="month"
            name="bulan"
            defaultValue={month}
            min="2000-01"
            max="2100-12"
            className="sb-input mt-1 !w-[170px] !py-1.5 text-[10.5px]"
          />
        </label>
        <button type="submit" className="sb-btn sb-btn-primary !h-8 text-[10.5px]">
          Tampilkan laporan
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Ekspor spreadsheet</span>
        <a href={`/app/keuangan/laporan-bulanan/ekspor?format=xlsx&bulan=${month}`} className="sb-btn sb-btn-outline !h-8 text-[10.5px]">
          XLSX (Neraca, Laba Rugi, Arus Kas)
        </a>
        <a href={`/app/keuangan/laporan-bulanan/ekspor?format=csv&bagian=laba-rugi&bulan=${month}`} className="sb-btn sb-btn-ghost !h-8 text-[10.5px]">
          CSV Laba Rugi
        </a>
        <a href={`/app/keuangan/laporan-bulanan/ekspor?format=csv&bagian=neraca&bulan=${month}`} className="sb-btn sb-btn-ghost !h-8 text-[10.5px]">
          CSV Neraca
        </a>
        <a href={`/app/keuangan/laporan-bulanan/ekspor?format=csv&bagian=arus-kas&bulan=${month}`} className="sb-btn sb-btn-ghost !h-8 text-[10.5px]">
          CSV Arus Kas
        </a>
      </div>

      {unavailable ? (
        <div className="mt-4">
          <Notice tone="danger" title="Laporan gagal dimuat">
            Periksa koneksi basis data atau log aplikasi, lalu muat ulang halaman ini.
          </Notice>
        </div>
      ) : reports ? (
        <>
          <div className="mt-4">
            <SummaryStrip
              title="Ringkasan bulan ini"
              subtitle={`Dihitung dari ${reports.postedJournalCount} jurnal terposting tanggal ${reports.dateStart} s.d. ${reports.dateEnd}.`}
              items={[
                { label: "Pendapatan bulan", value: rupiah(reports.labaRugi.revenueTotal), note: "Mutasi periode", href: "#laba-rugi", action: "Buka Laba Rugi" },
                { label: "Beban bulan", value: rupiah(reports.labaRugi.expenseTotal), note: "Mutasi periode", href: "#laba-rugi", action: "Buka Laba Rugi" },
                { label: "Surplus / defisit", value: rupiah(reports.labaRugi.surplus), note: "Pendapatan dikurangi beban", href: "#neraca", action: "Buka Neraca" },
                { label: "Saldo kas akhir", value: rupiah(reports.arusKas.closingTotal), note: "Saldo awal + masuk − keluar", href: "#arus-kas", action: "Buka Arus Kas" },
              ]}
            />
          </div>

          <div id="laba-rugi" className="mt-6">
            <h2 className="text-[13px] font-semibold text-ink">Laba Rugi</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Pendapatan dan beban bulan {monthLabel(month)} dari jurnal terposting (metode akrual).
            </p>
            <div className="mt-2 grid gap-3 lg:grid-cols-2">
              <Card>
                <CardHeader title="Pendapatan" />
                <ReportTable
                  rows={reports.labaRugi.revenueRows}
                  valueLabel="Jumlah bulan"
                  valueOf={(row) => row.period_credit - row.period_debit}
                  emptyText="Belum ada pendapatan tercatat pada bulan ini."
                />
                <div className="border-t border-line px-4 py-2.5 text-right text-[11.5px] font-semibold text-ink">
                  Total {rupiah(reports.labaRugi.revenueTotal)}
                </div>
              </Card>
              <Card>
                <CardHeader title="Beban" />
                <ReportTable
                  rows={reports.labaRugi.expenseRows}
                  valueLabel="Jumlah bulan"
                  valueOf={(row) => row.period_debit - row.period_credit}
                  emptyText="Belum ada beban tercatat pada bulan ini."
                />
                <div className="border-t border-line px-4 py-2.5 text-right text-[11.5px] font-semibold text-ink">
                  Total {rupiah(reports.labaRugi.expenseTotal)}
                </div>
              </Card>
            </div>
            <Card className="mt-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Surplus / defisit bulan ini</div>
                  <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{rupiah(reports.labaRugi.surplus)}</div>
                </div>
                <Badge tone={reports.labaRugi.surplus >= 0 ? "success" : "warning"}>
                  {reports.labaRugi.surplus >= 0 ? "Surplus" : "Defisit"}
                </Badge>
              </div>
            </Card>
          </div>

          <div id="neraca" className="mt-6">
            <h2 className="text-[13px] font-semibold text-ink">Neraca</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Posisi keuangan per {reports.dateEnd} — aset = kewajiban + ekuitas + saldo laba yang belum ditutup (Bab 28).
            </p>
            <div className="mt-2 grid gap-3 lg:grid-cols-3">
              <Card>
                <CardHeader title="Aset" />
                <ReportTable
                  rows={reports.neraca.assetRows}
                  valueLabel={`Saldo ${reports.dateEnd}`}
                  valueOf={(row) => row.closing_balance}
                  emptyText="Belum ada akun aset aktif."
                />
                <div className="border-t border-line px-4 py-2.5 text-right text-[11.5px] font-semibold text-ink">
                  Total {rupiah(reports.neraca.assetTotal)}
                </div>
              </Card>
              <Card>
                <CardHeader title="Kewajiban" />
                <ReportTable
                  rows={reports.neraca.liabilityRows}
                  valueLabel={`Saldo ${reports.dateEnd}`}
                  valueOf={(row) => row.closing_balance}
                  emptyText="Belum ada akun kewajiban aktif."
                />
                <div className="border-t border-line px-4 py-2.5 text-right text-[11.5px] font-semibold text-ink">
                  Total {rupiah(reports.neraca.liabilityTotal)}
                </div>
              </Card>
              <Card>
                <CardHeader title="Ekuitas" />
                <ReportTable
                  rows={reports.neraca.equityRows}
                  valueLabel={`Saldo ${reports.dateEnd}`}
                  valueOf={(row) => row.closing_balance}
                  emptyText="Belum ada akun ekuitas aktif."
                />
                <div className="border-t border-line px-4 py-2 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-ink2">Saldo laba belum ditutup</span>
                    <span className="font-semibold tabular-nums text-ink">{rupiah(reports.neraca.retainedEarnings)}</span>
                  </div>
                </div>
                <div className="border-t border-line px-4 py-2.5 text-right text-[11.5px] font-semibold text-ink">
                  Total {rupiah(reports.neraca.equityTotal + reports.neraca.retainedEarnings)}
                </div>
              </Card>
            </div>
            <div className="mt-3">
              {reports.neraca.balanced ? (
                <Notice tone="success" title="Neraca seimbang">
                  Aset {rupiah(reports.neraca.assetTotal)} = kewajiban + ekuitas + saldo laba {rupiah(reports.neraca.liabilityTotal + reports.neraca.equityTotal + reports.neraca.retainedEarnings)}.
                </Notice>
              ) : (
                <Notice tone="danger" title="Neraca tidak seimbang">
                  Selisih {rupiah(reports.neraca.assetTotal - (reports.neraca.liabilityTotal + reports.neraca.equityTotal + reports.neraca.retainedEarnings))} —
                  periksa jurnal manual/penyesuaian sebelum laporan dipakai.
                </Notice>
              )}
            </div>
          </div>

          <div id="arus-kas" className="mt-6">
            <h2 className="text-[13px] font-semibold text-ink">Arus Kas</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Mutasi kas, bank, dan e-wallet bulan {monthLabel(month)} (metode langsung, dari jurnal terposting).
            </p>
            <Card className="mt-2">
              {reports.arusKas.rows.length === 0 ? (
                <EmptyState
                  title="Belum ada akun kas/bank"
                  body="Daftarkan kas/bank/e-wallet pada halaman Kas & Bank, atau gunakan akun dengan grup 'Kas & Setara Kas'."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.08em] text-muted">
                        <th className="px-4 py-2 font-semibold">Akun kas/bank</th>
                        <th className="px-4 py-2 text-right font-semibold">Saldo awal</th>
                        <th className="px-4 py-2 text-right font-semibold">Masuk</th>
                        <th className="px-4 py-2 text-right font-semibold">Keluar</th>
                        <th className="px-4 py-2 text-right font-semibold">Saldo akhir</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.arusKas.rows.map((row) => (
                        <tr key={row.account_code} className="border-b border-line/60 last:border-0">
                          <td className="px-4 py-1.5 text-ink2">
                            <span className="font-mono text-[10px] text-muted2">{row.account_code}</span> {row.account_name}
                          </td>
                          <td className="px-4 py-1.5 text-right tabular-nums text-ink2">{rupiah(row.opening_balance)}</td>
                          <td className="px-4 py-1.5 text-right tabular-nums text-ink">{rupiah(row.period_debit)}</td>
                          <td className="px-4 py-1.5 text-right tabular-nums text-ink">{rupiah(row.period_credit)}</td>
                          <td className="px-4 py-1.5 text-right font-semibold tabular-nums text-ink">{rupiah(row.closing_balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-line">
                        <td className="px-4 py-2 text-right text-[10.5px] font-semibold text-ink">Total</td>
                        <td className="px-4 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink">{rupiah(reports.arusKas.openingTotal)}</td>
                        <td className="px-4 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink">{rupiah(reports.arusKas.inflowTotal)}</td>
                        <td className="px-4 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink">{rupiah(reports.arusKas.outflowTotal)}</td>
                        <td className="px-4 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink">{rupiah(reports.arusKas.closingTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/app/keuangan/laporan" className="sb-btn sb-btn-outline !h-9">
              Laporan & pengesahan LPJ <ArrowRight size={13} />
            </Link>
            <Link href="/app/keuangan/neraca-saldo" className="sb-btn sb-btn-outline !h-9">
              Neraca saldo <ArrowRight size={13} />
            </Link>
            <Link href="/app/keuangan/buku-besar" className="sb-btn sb-btn-outline !h-9">
              Buku besar <ArrowRight size={13} />
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
