import Link from "next/link";
import { ArrowRight, BookOpenCheck, ClipboardList, Landmark, Scale } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  SummaryStrip,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { AppBanner } from "@/components/dash-kit";
import { APP_IDENTITY } from "@/config/app-identity";

interface FinanceOverview {
  account_count: number;
  active_account_count: number;
  draft_journal_count: number;
  submitted_journal_count: number;
  approved_journal_count: number;
  posted_journal_count: number;
  rejected_journal_count: number;
  posted_debit_total: string;
  posted_credit_total: string;
  submitted_budget_count: number;
  approved_budget_count: number;
  approved_budget_planned_total: string;
  approved_budget_actual_total: string;
  active_cash_register_count: number;
  draft_cash_register_count: number;
  non_idr_cash_register_count: number;
  active_idr_ledger_balance: string;
  configured_period_count: number;
  current_open_period_count: number;
}

interface RecentJournal {
  id: string;
  reference_no: string;
  journal_date: string;
  description: string;
  status: "draft" | "submitted" | "approved" | "posted" | "rejected";
  total_debit: string;
  total_credit: string;
}

const statusLabel: Record<RecentJournal["status"], string> = {
  draft: "Draf",
  submitted: "Menunggu pemeriksaan",
  approved: "Siap posting",
  posted: "Terposting",
  rejected: "Perlu perbaikan",
};

const statusTone: Record<RecentJournal["status"], "neutral" | "warning" | "info" | "success" | "danger"> = {
  draft: "neutral",
  submitted: "warning",
  approved: "info",
  posted: "success",
  rejected: "danger",
};

function rupiah(value: string | number): string {
  const amount = Number(value);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function dateLabel(value: string): string {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date);
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

export async function FinanceDashboardSection() {
  const identity = await requireIdentity("finance:read");
  const canWriteJournal = can(identity, "finance:journal:write");
  const canReviewJournal = can(identity, "finance:journal:approve");
  const canPostJournal = can(identity, "finance:journal:post");
  const canApproveBudget = can(identity, "finance:budget:approve");
  const sql = getV9Sql();

  let overview: FinanceOverview | null = null;
  let recent: RecentJournal[] = [];
  let unavailable = false;

  try {
    const [overviewResult, recentResult] = await Promise.all([
      sql`
        SELECT
          (SELECT count(*)::int FROM v9.finance_accounts account
            WHERE account.organization_id = ${identity.organizationId}) AS account_count,
          (SELECT count(*)::int FROM v9.finance_accounts account
            WHERE account.organization_id = ${identity.organizationId}
              AND account.status = 'active') AS active_account_count,
          count(*) FILTER (WHERE status = 'draft')::int AS draft_journal_count,
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted_journal_count,
          count(*) FILTER (WHERE status = 'approved')::int AS approved_journal_count,
          count(*) FILTER (WHERE status = 'posted')::int AS posted_journal_count,
          count(*) FILTER (WHERE status = 'rejected')::int AS rejected_journal_count,
          COALESCE(sum(total_debit) FILTER (WHERE status = 'posted'),0)::text AS posted_debit_total,
          COALESCE(sum(total_credit) FILTER (WHERE status = 'posted'),0)::text AS posted_credit_total,
          (SELECT count(*)::int FROM v9.finance_budgets budget
            WHERE budget.organization_id = ${identity.organizationId} AND budget.status = 'submitted') AS submitted_budget_count,
          (SELECT count(*)::int FROM v9.finance_budgets budget
            WHERE budget.organization_id = ${identity.organizationId} AND budget.status = 'approved') AS approved_budget_count,
          (SELECT COALESCE(sum(line.planned_amount),0)::text
            FROM v9.finance_budgets budget
            INNER JOIN v9.finance_budget_lines line
              ON line.budget_id = budget.id
              AND line.organization_id = budget.organization_id
            WHERE budget.organization_id = ${identity.organizationId}
              AND budget.status = 'approved') AS approved_budget_planned_total,
          (SELECT COALESCE(sum(journal_line.debit - journal_line.credit),0)::text
            FROM v9.finance_budgets budget
            INNER JOIN v9.finance_journals journal
              ON journal.budget_id = budget.id
              AND journal.organization_id = budget.organization_id
              AND journal.status = 'posted'
            INNER JOIN v9.finance_journal_lines journal_line
              ON journal_line.journal_id = journal.id
              AND journal_line.organization_id = journal.organization_id
            INNER JOIN v9.finance_budget_lines budget_line
              ON budget_line.budget_id = budget.id
              AND budget_line.organization_id = budget.organization_id
              AND budget_line.account_id = journal_line.account_id
            WHERE budget.organization_id = ${identity.organizationId}
              AND budget.status = 'approved') AS approved_budget_actual_total,
          (SELECT count(*)::int FROM v9.finance_cash_accounts cash
            WHERE cash.organization_id = ${identity.organizationId} AND cash.status = 'active') AS active_cash_register_count,
          (SELECT count(*)::int FROM v9.finance_cash_accounts cash
            WHERE cash.organization_id = ${identity.organizationId} AND cash.status = 'draft') AS draft_cash_register_count,
          (SELECT count(*)::int FROM v9.finance_cash_accounts cash
            WHERE cash.organization_id = ${identity.organizationId}
              AND cash.status = 'active'
              AND cash.currency_code <> 'IDR') AS non_idr_cash_register_count,
          (SELECT COALESCE(sum(ledger.balance),0)::text
            FROM v9.finance_cash_accounts cash
            LEFT JOIN LATERAL (
              SELECT COALESCE(sum(line.debit - line.credit),0) AS balance
              FROM v9.finance_journal_lines line
              INNER JOIN v9.finance_journals journal
                ON journal.id = line.journal_id
                AND journal.organization_id = line.organization_id
                AND journal.status = 'posted'
              WHERE line.organization_id = cash.organization_id
                AND line.account_id = cash.ledger_account_id
            ) ledger ON true
            WHERE cash.organization_id = ${identity.organizationId}
              AND cash.status = 'active'
              AND cash.currency_code = 'IDR') AS active_idr_ledger_balance,
          (SELECT count(*)::int FROM v9.finance_periods period
            WHERE period.organization_id = ${identity.organizationId}) AS configured_period_count,
          (SELECT count(*)::int FROM v9.finance_periods period
            WHERE period.organization_id = ${identity.organizationId}
              AND period.status = 'open'
              AND (now() AT TIME ZONE 'Asia/Jakarta')::date BETWEEN period.date_start AND period.date_end) AS current_open_period_count
        FROM v9.finance_journals
        WHERE organization_id = ${identity.organizationId}
      `,
      sql`
        SELECT
          id::text AS id,
          reference_no,
          journal_date::text AS journal_date,
          description,
          status,
          total_debit::text AS total_debit,
          total_credit::text AS total_credit
        FROM v9.finance_journals
        WHERE organization_id = ${identity.organizationId}
        ORDER BY journal_date DESC, created_at DESC
        LIMIT 8
      `,
    ]);

    overview = rowsFromResult<FinanceOverview>(overviewResult)[0] ?? null;
    recent = rowsFromResult<RecentJournal>(recentResult);
  } catch (reason) {
    unavailable = true;
    console.warn("[finance-dashboard] Source unavailable", safeErrorType(reason));
  }

  return (
    <div className="pb-10">
      <AppBanner
        {...APP_IDENTITY.keuangan}
        lead="Pusat pencatatan akuntansi organisasi. Buku besar hanya berubah dari jurnal yang telah disetujui dan diposting."
        facts={
          overview
            ? [
                overview.submitted_journal_count + " jurnal menunggu pemeriksaan",
                overview.approved_journal_count + " jurnal siap posting",
                overview.submitted_budget_count + " anggaran menunggu persetujuan",
                overview.active_cash_register_count + " register kas/bank aktif",
              ]
            : ["Data Keuangan belum tersedia"]
        }
        actions={[
          ...(canWriteJournal ? [{ href: "/app/keuangan/jurnal", label: "Buat jurnal", primary: true }] : []),
          { href: "/app/keuangan/buku-besar", label: "Buku besar" },
        ]}
      />

      {unavailable ? (
        <div className="mt-4">
          <Notice tone="warning" title="Data Keuangan belum dapat dimuat">
            Sumber jurnal, rekening, atau anggaran belum tersedia. Angka ringkasan disembunyikan
            agar tidak diganti dengan nilai contoh. Muat ulang halaman setelah koneksi pulih.
          </Notice>
        </div>
      ) : null}

      {overview ? (
        <>
          <section className="mt-5">
            <div className="mb-2 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-[13px] font-bold text-ink">Prioritas tindak lanjut</h2>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  Antrean kerja dipisahkan menurut pemeriksaan, posting, koreksi, dan persetujuan anggaran.
                </p>
              </div>
              <Link href="/app/keuangan/jurnal" className="text-[10.5px] font-semibold text-primary-700">
                Seluruh jurnal <ArrowRight size={11} className="inline" />
              </Link>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <QueueCard
                label="Jurnal menunggu pemeriksaan"
                value={overview.submitted_journal_count}
                note={canReviewJournal
                  ? "Perlu keputusan pemeriksa yang berbeda dari pembuat"
                  : "Antrean dapat dilihat; keputusan hanya oleh pemeriksa yang berwenang"}
                href="/app/keuangan/jurnal?status=submitted#daftar-jurnal"
                action={canReviewJournal ? "Periksa jurnal" : "Lihat antrean"}
                tone="warning"
              />
              <QueueCard
                label="Jurnal siap posting"
                value={overview.approved_journal_count}
                note={canPostJournal
                  ? "Sudah disetujui dan siap diposting ke buku besar"
                  : "Sudah disetujui; posting dilakukan petugas dengan izin khusus"}
                href="/app/keuangan/jurnal?status=approved#daftar-jurnal"
                action={canPostJournal ? "Posting jurnal" : "Lihat antrean"}
                tone="info"
              />
              <QueueCard
                label="Jurnal perlu perbaikan"
                value={overview.rejected_journal_count}
                note="Pembuat jurnal yang berwenang membuka kembali draf dan memperbaikinya"
                href="/app/keuangan/jurnal?status=rejected#daftar-jurnal"
                action="Lihat riwayat"
                tone="danger"
              />
              <QueueCard
                label="Anggaran menunggu persetujuan"
                value={overview.submitted_budget_count}
                note={canApproveBudget
                  ? "Perlu keputusan pemeriksa yang berbeda dari pembuat anggaran"
                  : "Antrean dapat dilihat; persetujuan hanya oleh pengurus yang berwenang"}
                href="/app/keuangan/anggaran?status=submitted"
                action={canApproveBudget ? "Periksa anggaran" : "Lihat antrean"}
                tone="warning"
              />
            </div>
          </section>

          <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
            <Card>
              <CardHeader
                title="Aktivitas jurnal terbaru"
                subtitle={recent.length + " jurnal terbaru"}
                action={<BookOpenCheck size={16} className="text-muted" />}
              />
              {recent.length ? (
                <div className="divide-y divide-line">
                  {recent.map((journal) => (
                    <article key={journal.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[9.5px] text-muted2">{journal.reference_no}</span>
                          <Badge tone={statusTone[journal.status]}>{statusLabel[journal.status]}</Badge>
                        </div>
                        <h3 className="mt-1 text-[12px] font-semibold text-ink">{journal.description}</h3>
                        <p className="mt-1 text-[10px] text-muted">{dateLabel(journal.journal_date)}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-[11.5px] font-semibold tabular-nums text-ink">{rupiah(journal.total_debit)}</div>
                        <div className="text-[9.5px] text-muted2">Total debit</div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-10">
                  <EmptyState title="Belum ada jurnal" body="Buat jurnal draf, ajukan untuk pemeriksaan, lalu posting setelah disetujui." />
                </div>
              )}
              <div className="flex flex-wrap gap-2 border-t border-line p-3">
                <Link href="/app/keuangan/jurnal" className="sb-btn sb-btn-outline !h-8 !px-3 text-[10px]">
                  Buka jurnal <ArrowRight size={12} />
                </Link>
                <Link href="/app/keuangan/buku-besar" className="sb-btn sb-btn-ghost !h-8 !px-3 text-[10px]">
                  Buku besar <ArrowRight size={12} />
                </Link>
              </div>
            </Card>

            <div className="grid gap-3">
              <Card>
                <CardHeader title="Kontrol debit-kredit" action={<Scale size={16} className="text-muted" />} />
                <div className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-muted">Akumulasi debit terposting</span>
                    <strong className="tabular-nums text-ink">{rupiah(overview.posted_debit_total)}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-muted">Akumulasi kredit terposting</span>
                    <strong className="tabular-nums text-ink">{rupiah(overview.posted_credit_total)}</strong>
                  </div>
                  <div className="rounded-lg bg-paper px-3 py-2 text-[10.5px] leading-relaxed text-muted">
                    Ini total pergerakan debit/kredit jurnal terposting, bukan saldo kas atau uang tersedia.
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader title="Kas & bank dari buku besar" action={<Landmark size={16} className="text-muted" />} />
                <div className="p-4">
                  <div className="text-[10px] text-muted">Saldo buku besar register aktif (IDR)</div>
                  <div className="mt-1 font-display text-[21px] font-extrabold tabular-nums text-ink">
                    {rupiah(overview.active_idr_ledger_balance)}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-3 text-[10.5px]">
                    <div>
                      <div className="text-muted2">Register aktif</div>
                      <div className="mt-0.5 font-bold text-ink">{overview.active_cash_register_count}</div>
                    </div>
                    <div>
                      <div className="text-muted2">Pemetaan draf</div>
                      <div className="mt-0.5 font-bold text-ink">{overview.draft_cash_register_count}</div>
                    </div>
                  </div>
                  <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-[10px] leading-relaxed text-muted">
                    Hanya akun ber-IDR yang dijumlahkan. Saldo dihitung dari jurnal terposting, bukan rekonsiliasi rekening koran.
                    {overview.non_idr_cash_register_count > 0
                      ? " " + overview.non_idr_cash_register_count + " register mata uang lain tidak dicampur ke jumlah IDR."
                      : ""}
                  </p>
                  <Link href="/app/keuangan/kas-bank" className="mt-3 inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">
                    Kelola register kas/bank <ArrowRight size={11} />
                  </Link>
                </div>
              </Card>

              <Card>
                <CardHeader title="Anggaran yang disetujui" action={<ClipboardList size={16} className="text-muted" />} />
                <div className="p-4">
                  <div className="text-[10px] text-muted">Rencana belanja</div>
                  <div className="mt-1 font-display text-[20px] font-extrabold tabular-nums text-ink">
                    {rupiah(overview.approved_budget_planned_total)}
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10.5px]">
                    <span className="text-muted">Realisasi jurnal terposting</span>
                    <strong className="tabular-nums text-ink">{rupiah(overview.approved_budget_actual_total)}</strong>
                  </div>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-[#edf1eb]"
                    role="img"
                    aria-label="Perbandingan realisasi dengan rencana anggaran"
                  >
                    <div
                      className="h-full rounded-full bg-[#397b4e]"
                      style={{
                        width: String(
                          overview.approved_budget_planned_total === "0"
                            ? 0
                            : Math.min(
                                100,
                                Math.max(
                                  0,
                                  Number(overview.approved_budget_actual_total) /
                                    Number(overview.approved_budget_planned_total) * 100,
                                ),
                              ),
                        ) + "%",
                      }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-muted2">
                    <span>{overview.approved_budget_count} anggaran disetujui</span>
                    <Link href="/app/keuangan/anggaran" className="font-semibold text-primary-700">
                      Buka anggaran <ArrowRight size={10} className="inline" />
                    </Link>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className="mt-4 rounded-[12px] border border-line bg-white px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-semibold text-ink">Periode akuntansi</div>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  {overview.configured_period_count === 0
                    ? "Kalender periode belum dibuat; penguncian tanggal belum aktif."
                    : overview.current_open_period_count > 0
                      ? "Ada periode terbuka yang mencakup tanggal hari ini."
                      : "Tidak ada periode terbuka yang mencakup tanggal hari ini."}
                </p>
              </div>
              <Badge
                tone={overview.configured_period_count === 0
                  ? "warning"
                  : overview.current_open_period_count > 0
                    ? "success"
                    : "danger"}
              >
                {overview.configured_period_count === 0
                  ? "Belum disiapkan"
                  : overview.current_open_period_count > 0
                    ? "Terbuka"
                    : "Tidak ada periode aktif"}
              </Badge>
              <Link href="/app/keuangan/pengaturan" className="text-[10.5px] font-semibold text-primary-700">
                Pengaturan periode <ArrowRight size={10} className="inline" />
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Notice tone="warning" title="Rancangan COA belum menjadi kebijakan resmi">
              Bagan akun awal berstatus draf. Ketua dan Bendahara perlu meninjau klasifikasi akun,
              termasuk rekening bank, dana terbatas, iuran, dan perlakuan pajak sebelum aktivasi.
            </Notice>
            <Notice tone="info" title="Batas tahap implementasi">
              Bagan akun, jurnal berpasangan, serta register Kas/Bank sudah tersedia. Rekonsiliasi rekening koran,
              sub-ledger iuran per anggota, utang/piutang terperinci, dan posting otomatis dari POS atau transaksi usaha
              masih memerlukan alur serta kontrol data tersendiri.
            </Notice>
          </div>

          <SummaryStrip
            title="Ringkasan keuangan"
            subtitle="Angka ringkas dengan arah tindak lanjut — sumber buku besar dan antrean proses ditampilkan terpisah."
            items={[
              { label: "Akun aktif", value: overview.active_account_count, note: overview.account_count + " akun terdaftar", href: "/app/keuangan/bagan-akun", action: "Buka bagan akun" },
              { label: "Jurnal terposting", value: overview.posted_journal_count, note: "Menjadi sumber buku besar", href: "/app/keuangan/buku-besar", action: "Buka buku besar" },
              { label: "Menunggu pemeriksaan", value: overview.submitted_journal_count, note: "Menunggu keputusan reviewer", href: "/app/keuangan/jurnal", action: "Tinjau jurnal" },
              { label: "Draf jurnal", value: overview.draft_journal_count, note: "Belum memengaruhi saldo", href: "/app/keuangan/jurnal", action: "Selesaikan draf" },
            ]}
          />
        </>
      ) : null}
    </div>
  );
}

function QueueCard({
  label,
  value,
  note,
  href,
  action,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  href: string;
  action: string;
  tone: "warning" | "info" | "danger";
}) {
  const borderClass = tone === "danger"
    ? "border-[#efd1cf]"
    : tone === "info"
      ? "border-[#d7e5ed]"
      : "border-[#eadfc8]";
  const valueClass = tone === "danger"
    ? "text-[#9b302c]"
    : tone === "info"
      ? "text-[#26617e]"
      : "text-[#8a6425]";
  return (
    <div className={"rounded-[12px] border " + borderClass + " bg-white p-3.5"}>
      <div className="text-[10px] font-semibold text-muted">{label}</div>
      <div className={"mt-1 font-display text-[24px] font-extrabold tabular-nums " + valueClass}>
        {value.toLocaleString("id-ID")}
      </div>
      <p className="mt-1 min-h-[28px] text-[10px] leading-relaxed text-muted2">{note}</p>
      <Link href={href} className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">
        {action} <ArrowRight size={11} />
      </Link>
    </div>
  );
}
