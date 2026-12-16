/**
 * finance-monthly-reports — perhitungan Laporan Bulanan otomatis (langkah 29):
 * Laba Rugi, Neraca, dan Arus Kas untuk satu bulan, semuanya dari jurnal
 * berstatus posted. Murni kalkulasi atas data yang diambil lewat executor
 * kueri yang disuntikkan (agar dapat diuji dengan PGlite).
 *
 * Konvensi (konsisten dengan Bab 28 — tanpa jurnal penutup kecuali TUTUP
 * tahunan 0100):
 *   - Laba Rugi: mutasi periode akun pendapatan & beban.
 *   - Neraca: posisi akun aset/kewajiban/ekuitas s.d. akhir bulan, ditambah
 *     baris "Saldo laba belum ditutup" (kumulatif pendapatan − beban yang
 *     belum dipindahkan ke ekuitas) sehingga aset = kewajiban + ekuitas + laba.
 *   - Arus Kas: mutasi akun kas/bank/e-wallet (register kas 0019 atau grup
 *     "Kas & Setara Kas") — metode langsung: saldo awal + masuk − keluar.
 */

export interface MonthlyReportRow {
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  group_label: string;
  opening_balance: number;
  period_debit: number;
  period_credit: number;
  closing_balance: number;
}

export interface MonthlyReports {
  month: string;
  dateStart: string;
  dateEnd: string;
  labaRugi: {
    revenueRows: MonthlyReportRow[];
    expenseRows: MonthlyReportRow[];
    revenueTotal: number;
    expenseTotal: number;
    surplus: number;
  };
  neraca: {
    assetRows: MonthlyReportRow[];
    liabilityRows: MonthlyReportRow[];
    equityRows: MonthlyReportRow[];
    assetTotal: number;
    liabilityTotal: number;
    equityTotal: number;
    retainedEarnings: number;
    balanced: boolean;
  };
  arusKas: {
    rows: MonthlyReportRow[];
    openingTotal: number;
    inflowTotal: number;
    outflowTotal: number;
    closingTotal: number;
  };
  postedJournalCount: number;
}

export interface QueryExecutor {
  (strings: TemplateStringsArray, ...params: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

const CASH_GROUP = "Kas & Setara Kas";

/** Memvalidasi dan memecah "YYYY-MM" menjadi rentang tanggal bulan itu. */
export function monthlyReportRange(month: string): { dateStart: string; dateEnd: string } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, mon] = month.split("-").map(Number);
  const dateStart = `${month}-01`;
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const dateEnd = `${month}-${String(lastDay).padStart(2, "0")}`;
  return { dateStart, dateEnd };
}

function toNumber(value: unknown): number {
  return Number(value ?? 0) || 0;
}

function signedBalance(row: {
  normal_balance: string;
  opening_debit: number;
  opening_credit: number;
  period_debit: number;
  period_credit: number;
  closing_debit: number;
  closing_credit: number;
}): {
  opening_balance: number;
  period_debit: number;
  period_credit: number;
  closing_balance: number;
} {
  const sign = row.normal_balance === "credit" ? -1 : 1;
  return {
    opening_balance: sign * (toNumber(row.opening_debit) - toNumber(row.opening_credit)),
    period_debit: toNumber(row.period_debit),
    period_credit: toNumber(row.period_credit),
    closing_balance: sign * (toNumber(row.closing_debit) - toNumber(row.closing_credit)),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Memuat seluruh data Laporan Bulanan untuk satu bulan (YYYY-MM).
 */
export async function loadMonthlyReports(
  executor: QueryExecutor,
  organizationId: string,
  month: string,
): Promise<MonthlyReports | null> {
  const range = monthlyReportRange(month);
  if (!range) return null;
  const { dateStart, dateEnd } = range;

  const activityResult = await executor`
    SELECT
      account.account_code,
      account.account_name,
      account.account_type,
      account.normal_balance,
      COALESCE(account.group_label, '') AS group_label,
      COALESCE(sum(line.debit) FILTER (
        WHERE journal.id IS NOT NULL AND journal.journal_date < ${dateStart}::date
      ), 0)::numeric(18,2) AS opening_debit,
      COALESCE(sum(line.credit) FILTER (
        WHERE journal.id IS NOT NULL AND journal.journal_date < ${dateStart}::date
      ), 0)::numeric(18,2) AS opening_credit,
      COALESCE(sum(line.debit) FILTER (
        WHERE journal.id IS NOT NULL
          AND journal.journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
      ), 0)::numeric(18,2) AS period_debit,
      COALESCE(sum(line.credit) FILTER (
        WHERE journal.id IS NOT NULL
          AND journal.journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
      ), 0)::numeric(18,2) AS period_credit,
      COALESCE(sum(line.debit) FILTER (
        WHERE journal.id IS NOT NULL AND journal.journal_date <= ${dateEnd}::date
      ), 0)::numeric(18,2) AS closing_debit,
      COALESCE(sum(line.credit) FILTER (
        WHERE journal.id IS NOT NULL AND journal.journal_date <= ${dateEnd}::date
      ), 0)::numeric(18,2) AS closing_credit
    FROM v9.finance_accounts AS account
    LEFT JOIN v9.finance_journal_lines AS line
      ON line.account_id = account.id
      AND line.organization_id = account.organization_id
    LEFT JOIN v9.finance_journals AS journal
      ON journal.id = line.journal_id
      AND journal.organization_id = line.organization_id
      AND journal.status = 'posted'
    WHERE account.organization_id = ${organizationId}::uuid
      AND account.status = 'active'
    GROUP BY
      account.account_code, account.account_name, account.account_type,
      account.normal_balance, account.group_label
    ORDER BY account.account_code
  `;

  const cashResult = await executor`
    SELECT DISTINCT account.account_code
    FROM v9.finance_accounts AS account
    LEFT JOIN v9.finance_cash_accounts AS cash
      ON cash.ledger_account_id = account.id
      AND cash.organization_id = account.organization_id
    WHERE account.organization_id = ${organizationId}::uuid
      AND (cash.id IS NOT NULL OR account.group_label = ${CASH_GROUP})
  `;

  const journalCountResult = await executor`
    SELECT count(*)::int AS n
    FROM v9.finance_journals AS journal
    WHERE journal.organization_id = ${organizationId}::uuid
      AND journal.status = 'posted'
      AND journal.journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
  `;

  const rawRows = activityResult.rows as unknown as (MonthlyReportRow & {
    opening_debit: number;
    opening_credit: number;
    closing_debit: number;
    closing_credit: number;
    period_debit: number;
    period_credit: number;
  })[];
  const cashCodes = new Set(cashResult.rows.map((row) => String(row.account_code)));

  const rows: MonthlyReportRow[] = rawRows.map((row) => ({
    account_code: row.account_code,
    account_name: row.account_name,
    account_type: row.account_type,
    normal_balance: row.normal_balance,
    group_label: row.group_label,
    ...signedBalance(row),
  }));

  const hasMovement = (row: MonthlyReportRow): boolean =>
    row.period_debit !== 0 || row.period_credit !== 0 || row.closing_balance !== 0 || row.opening_balance !== 0;

  // Laba Rugi — mutasi periode.
  const revenueRows = rows.filter((row) => row.account_type === "pendapatan" && (row.period_debit !== 0 || row.period_credit !== 0));
  const expenseRows = rows.filter((row) => row.account_type === "beban" && (row.period_debit !== 0 || row.period_credit !== 0));
  const revenueTotal = round2(revenueRows.reduce((total, row) => total + row.period_credit - row.period_debit, 0));
  const expenseTotal = round2(expenseRows.reduce((total, row) => total + row.period_debit - row.period_credit, 0));

  // Neraca — posisi s.d. akhir bulan. Saldo laba belum ditutup = kumulatif
  // pendapatan − beban yang tersisa di akun laba rugi (setelah jurnal penutup
  // tahunan terposting, baris ini kembali nol dan saldo laba berada di ekuitas).
  const assetRows = rows.filter((row) => row.account_type === "aset" && hasMovement(row));
  const liabilityRows = rows.filter((row) => row.account_type === "kewajiban" && hasMovement(row));
  const equityRows = rows.filter((row) => row.account_type === "ekuitas" && hasMovement(row));
  const cumulativeSurplus = round2(
    rows.filter((row) => row.account_type === "pendapatan").reduce((total, row) => total + row.closing_balance, 0) -
    rows.filter((row) => row.account_type === "beban").reduce((total, row) => total + row.closing_balance, 0),
  );
  const assetTotal = round2(assetRows.reduce((total, row) => total + row.closing_balance, 0));
  const liabilityTotal = round2(liabilityRows.reduce((total, row) => total + row.closing_balance, 0));
  const equityTotal = round2(equityRows.reduce((total, row) => total + row.closing_balance, 0));

  // Arus Kas — metode langsung atas akun kas/bank/e-wallet.
  const cashRowsAll = rows.filter((row) => cashCodes.has(row.account_code) && hasMovement(row));
  const openingTotal = round2(cashRowsAll.reduce((total, row) => total + row.opening_balance, 0));
  const inflowTotal = round2(cashRowsAll.reduce((total, row) => total + row.period_debit, 0));
  const outflowTotal = round2(cashRowsAll.reduce((total, row) => total + row.period_credit, 0));
  const closingTotal = round2(cashRowsAll.reduce((total, row) => total + row.closing_balance, 0));

  return {
    month,
    dateStart,
    dateEnd,
    labaRugi: { revenueRows, expenseRows, revenueTotal, expenseTotal, surplus: round2(revenueTotal - expenseTotal) },
    neraca: {
      assetRows,
      liabilityRows,
      equityRows,
      assetTotal,
      liabilityTotal,
      equityTotal,
      retainedEarnings: cumulativeSurplus,
      balanced: Math.abs(assetTotal - (liabilityTotal + equityTotal + cumulativeSurplus)) < 0.005,
    },
    arusKas: {
      rows: cashRowsAll.map((row) => ({ ...row })),
      openingTotal,
      inflowTotal,
      outflowTotal,
      closingTotal,
    },
    postedJournalCount: toNumber(journalCountResult.rows[0]?.n),
  };
}
