import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { formatIDR, formatNumber } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import {
  loadProgramBudgetSummary,
  type ProgramBudgetRow,
  type QueryExecutor,
} from "@/lib/finance-budget-summary";

export const metadata: Metadata = { title: "Ringkasan Anggaran per Program" };

const STATUS_LABEL: Record<string, string> = {
  draft: "Draf",
  planned: "Direncanakan",
  active: "Berjalan",
  completed: "Selesai",
  paused: "Dijeda",
  cancelled: "Dibatalkan",
};

const STATUS_TONE: Record<string, Tone> = {
  draft: "warning",
  planned: "info",
  active: "success",
  completed: "neutral",
  paused: "warning",
  cancelled: "danger",
};

function rupiah(value: number): string {
  return formatIDR(value);
}

function persen(value: number | null): string {
  return value == null ? "—" : `${formatNumber(value)}%`;
}

function ProgramTable({ rows }: { rows: ProgramBudgetRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          title="Belum ada program"
          body="Belum ada program bidang maupun baris anggaran yang dipetakan. Petakan baris anggaran ke program di halaman Anggaran untuk melihat ringkasan ini."
        />
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead>
          <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.08em] text-muted">
            <th className="px-4 py-2 font-semibold">Program</th>
            <th className="px-4 py-2 font-semibold">Status</th>
            <th className="px-4 py-2 text-right font-semibold">Anggaran</th>
            <th className="px-4 py-2 text-right font-semibold">Realisasi</th>
            <th className="px-4 py-2 text-right font-semibold">%</th>
            <th className="px-4 py-2 text-right font-semibold">Komitmen terbuka</th>
            <th className="px-4 py-2 text-right font-semibold">Sisa plafon</th>
            <th className="px-4 py-2 text-right font-semibold">Realisasi non-anggaran</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.kind === "program" ? row.programId : "unmapped"}
              className={`border-b border-line/60 last:border-0 ${row.kind === "unmapped" ? "bg-paper/60" : ""}`}
            >
              <td className="px-4 py-2">
                {row.kind === "program" && row.referenceNo ? (
                  <div className="font-mono text-[10px] text-muted2">{row.referenceNo}</div>
                ) : null}
                <div className="text-ink2">{row.title}</div>
                {row.periodStart && row.periodEnd ? (
                  <div className="text-[10px] text-muted">{row.periodStart} s.d. {row.periodEnd}</div>
                ) : null}
              </td>
              <td className="px-4 py-2">
                {row.status ? (
                  <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{STATUS_LABEL[row.status] ?? row.status}</Badge>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="px-4 py-2 text-right tabular-nums text-ink2">{rupiah(row.plannedTotal)}</td>
              <td className="px-4 py-2 text-right tabular-nums text-ink2">{rupiah(row.actualTotal)}</td>
              <td className="px-4 py-2 text-right tabular-nums text-muted2">{persen(row.realizationPercent)}</td>
              <td className="px-4 py-2 text-right tabular-nums text-ink2">{rupiah(row.openCommitmentTotal)}</td>
              <td className={`px-4 py-2 text-right tabular-nums ${row.availableTotal < 0 ? "font-semibold text-[var(--sb-danger)]" : "text-ink2"}`}>
                {rupiah(row.availableTotal)}
              </td>
              <td className="px-4 py-2 text-right tabular-nums text-muted2">{rupiah(row.unbudgetedActualTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function RingkasanAnggaranProgramPage({
  searchParams,
}: {
  searchParams?: Promise<{ tahun?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const params = await searchParams;
  const sql = getV9Sql();
  const executor: QueryExecutor = async (strings, ...values) => ({
    rows: rowsFromResult<Record<string, unknown>>(await sql(strings, ...values)),
  });

  const tahunTeks = String(params?.tahun ?? "").trim();
  const fiscalYear = /^\d{4}$/.test(tahunTeks) ? Number(tahunTeks) : null;

  let summary: Awaited<ReturnType<typeof loadProgramBudgetSummary>> | null = null;
  let unavailable = false;
  try {
    summary = await loadProgramBudgetSummary(executor, identity.organizationId, fiscalYear);
  } catch (reason) {
    unavailable = true;
    console.warn("[finance-budget-summary] summary unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title="Ringkasan anggaran vs realisasi per program"
        description="Plafon anggaran yang dipetakan ke program bidang dibandingkan dengan realisasi dari jurnal yang telah terposting, komitmen terbuka, dan sisa plafonnya."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/app/keuangan/anggaran" className="sb-btn sb-btn-outline">Kelola anggaran</Link>
            <Badge tone={unavailable ? "warning" : "success"}>{unavailable ? "Sumber data tidak tersedia" : "Dihitung dari jurnal terposting"}</Badge>
          </div>
        }
      />

      {unavailable || !summary ? (
        <div className="mt-4">
          <Notice tone="warning" title="Ringkasan belum dapat dimuat">
            Sumber data anggaran atau buku besar sedang tidak tersedia. Nilai rencana dan realisasi disembunyikan sampai koneksi pulih.
          </Notice>
        </div>
      ) : (
        <>
          <form method="get" className="mt-4 flex flex-wrap items-center gap-2">
            <label htmlFor="tahun" className="text-[11px] font-semibold text-ink2">Tahun buku</label>
            <select
              id="tahun"
              name="tahun"
              defaultValue={summary.fiscalYear == null ? "" : String(summary.fiscalYear)}
              className="h-8 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2"
            >
              <option value="">Semua tahun</option>
              {summary.fiscalYears.map((year) => (
                <option key={year} value={String(year)}>{year}</option>
              ))}
            </select>
            <button type="submit" className="sb-btn sb-btn-primary">Terapkan</button>
            <span className="text-[10px] text-muted">
              Anggaran = plafon budget berstatus disahkan/ditutup{summary.fiscalYear == null ? " (seluruh tahun buku)" : ` (tahun buku ${summary.fiscalYear})`}.
            </span>
          </form>

          <div className="mt-4">
            <SummaryStrip
              title="Total seluruh program"
              subtitle={`Dihitung dari jurnal terposting yang ditautkan ke baris anggaran program${summary.fiscalYear == null ? "" : ` tahun buku ${summary.fiscalYear}`}.`}
              items={[
                { label: "Plafon anggaran", value: rupiah(summary.totals.plannedTotal), note: "Budget disahkan/ditutup", href: "#ringkasan", action: "Buka tabel program" },
                { label: "Realisasi", value: rupiah(summary.totals.actualTotal), note: "Jurnal posted terhubung anggaran", href: "#ringkasan", action: "Buka tabel program" },
                { label: "Komitmen terbuka", value: rupiah(summary.totals.openCommitmentTotal), note: "Mengurangi sisa plafon", href: "#ringkasan", action: "Buka tabel program" },
                { label: "Sisa plafon", value: rupiah(summary.totals.availableTotal), note: `Realisasi ${persen(summary.totals.realizationPercent)}`, href: "#ringkasan", action: "Buka tabel program" },
              ]}
            />
          </div>

          <div id="ringkasan" className="mt-6">
            <Card>
              <CardHeader
                title="Rincian per program"
                subtitle={`${summary.rows.length} baris — realisasi non-anggaran bersifat informasi dan tidak mengurangi sisa plafon.`}
              />
              <ProgramTable rows={summary.rows} />
              {summary.rows.length > 0 ? (
                <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-line px-4 py-3 text-[11px]">
                  <span className="text-[10px] uppercase tracking-[0.08em] text-muted">Total</span>
                  <span className="tabular-nums text-ink2">Anggaran {rupiah(summary.totals.plannedTotal)}</span>
                  <span className="tabular-nums text-ink2">Realisasi {rupiah(summary.totals.actualTotal)}</span>
                  <span className="tabular-nums text-ink2">Komitmen {rupiah(summary.totals.openCommitmentTotal)}</span>
                  <span className="tabular-nums font-semibold text-ink">Sisa {rupiah(summary.totals.availableTotal)}</span>
                </div>
              ) : null}
            </Card>
          </div>

          <div className="mt-6">
            <Card>
              <CardHeader title="Kontrol perhitungan" />
              <div className="space-y-2 px-4 pb-4 text-[11px] text-muted">
                <p>Anggaran dihitung dari baris anggaran budget berstatus <strong>disahkan</strong> atau <strong>ditutup</strong> yang dipetakan ke program. Budget draf/menunggu persetujuan tidak dihitung sampai disahkan.</p>
                <p>Realisasi adalah jurnal terposting yang ditautkan ke baris anggaran program (budget + akun cocok). Jurnal yang belum ditautkan tidak dihitung. Komitmen terbuka mengurangi sisa plafon.</p>
                <p>Realisasi non-anggaran menampilkan jurnal terposting bertag program tanpa tautan anggaran pada akun beban — sebagai informasi kegiatan di luar plafon.</p>
                <p>Anggaran menunjukkan rencana dan realisasi biaya, bukan jumlah uang di rekening. Saldo kas tetap berasal dari jurnal buku besar pada modul Kas &amp; Bank.</p>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
