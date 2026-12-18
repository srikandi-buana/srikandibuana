/**
 * Ringkasan anggaran vs realisasi per program (langkah 32).
 *
 * Semantik angka (konsisten dengan halaman /app/keuangan/anggaran):
 * - Anggaran  = plafon baris anggaran (finance_budget_lines) milik budget
 *   berstatus `approved`/`closed` yang dipetakan ke program via
 *   v9.field_budget_line_programs. Budget `draft`/`submitted` TIDAK dihitung.
 * - Realisasi = jurnal `posted` yang ditautkan ke baris anggaran program
 *   (journal.budget_id + akun cocok) — jurnal tak tertaut tidak dihitung.
 * - Komitmen terbuka = finance_budget_commitments.status='open' pada baris
 *   anggaran program; mengurangi sisa plafon.
 * - Realisasi non-anggaran = jurnal `posted` bertag program tanpa tautan
 *   anggaran (program_id terisi, budget_id NULL) pada akun beban — informasi,
 *   TIDAK mengurangi sisa plafon.
 * - Baris "Tanpa program" merangkum baris anggaran yang belum dipetakan agar
 *   total ringkasan tetap berimpit dengan halaman anggaran.
 */

export interface QueryExecutor {
  (strings: TemplateStringsArray, ...params: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export interface ProgramBudgetRow {
  kind: "program" | "unmapped";
  programId: string | null;
  referenceNo: string | null;
  title: string;
  status: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  plannedTotal: number;
  actualTotal: number;
  openCommitmentTotal: number;
  availableTotal: number;
  realizationPercent: number | null;
  unbudgetedActualTotal: number;
}

export interface ProgramBudgetSummary {
  fiscalYears: number[];
  fiscalYear: number | null;
  rows: ProgramBudgetRow[];
  totals: {
    plannedTotal: number;
    actualTotal: number;
    openCommitmentTotal: number;
    availableTotal: number;
    realizationPercent: number | null;
    unbudgetedActualTotal: number;
  };
}

function toNumber(value: unknown): number {
  return Number(value ?? 0) || 0;
}

function toText(value: unknown): string {
  return value == null ? "" : String(value);
}

function percentOf(actual: number, planned: number): number | null {
  if (planned <= 0) return null;
  return Math.round((actual / planned) * 1000) / 10;
}

function finalize(
  base: Omit<ProgramBudgetRow, "availableTotal" | "realizationPercent">,
): ProgramBudgetRow {
  return {
    ...base,
    availableTotal: base.plannedTotal - base.actualTotal - base.openCommitmentTotal,
    realizationPercent: percentOf(base.actualTotal, base.plannedTotal),
  };
}

/**
 * Memuat ringkasan anggaran vs realisasi seluruh program organisasi.
 * `fiscalYear` menyaring ke budget tahun buku itu (realisasi/komitmen ikut
 * lewat baris anggaran budget bersangkutan; realisasi non-anggaran ikut tahun
 * jurnalnya). Tanpa filter, seluruh tahun dihitung.
 */
export async function loadProgramBudgetSummary(
  executor: QueryExecutor,
  organizationId: string,
  fiscalYear?: number | null,
): Promise<ProgramBudgetSummary> {
  const tahun = fiscalYear == null || !Number.isFinite(fiscalYear) ? null : Math.trunc(fiscalYear);

  const [yearResult, programResult, unmappedResult] = await Promise.all([
    executor`
      SELECT DISTINCT budget.fiscal_year::int AS y
      FROM v9.finance_budgets AS budget
      WHERE budget.organization_id = ${organizationId}
      ORDER BY y DESC
    `,
    executor`
      WITH planned AS (
        SELECT link.field_program_id AS program_id,
               sum(line.planned_amount)::numeric(18,2) AS amount
        FROM v9.finance_budget_lines AS line
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = line.budget_id
         AND budget.organization_id = line.organization_id
         AND budget.status IN ('approved','closed')
         AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
        INNER JOIN v9.field_budget_line_programs AS link
          ON link.budget_line_id = line.id
         AND link.organization_id = line.organization_id
        WHERE line.organization_id = ${organizationId}
        GROUP BY link.field_program_id
      ),
      actual AS (
        SELECT link.field_program_id AS program_id,
               sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS amount
        FROM v9.finance_journals AS journal
        INNER JOIN v9.finance_journal_lines AS journal_line
          ON journal_line.journal_id = journal.id
         AND journal_line.organization_id = journal.organization_id
        INNER JOIN v9.finance_budget_lines AS line
          ON line.organization_id = journal.organization_id
         AND line.budget_id = journal.budget_id
         AND line.account_id = journal_line.account_id
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = journal.budget_id
         AND budget.organization_id = journal.organization_id
         AND budget.status IN ('approved','closed')
        INNER JOIN v9.field_budget_line_programs AS link
          ON link.budget_line_id = line.id
         AND link.organization_id = line.organization_id
        WHERE journal.organization_id = ${organizationId}
          AND journal.status = 'posted'
          AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
        GROUP BY link.field_program_id
      ),
      committed AS (
        SELECT link.field_program_id AS program_id,
               sum(commitment.amount)::numeric(18,2) AS amount
        FROM v9.finance_budget_commitments AS commitment
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = commitment.budget_id
         AND budget.organization_id = commitment.organization_id
         AND budget.status IN ('approved','closed')
        INNER JOIN v9.field_budget_line_programs AS link
          ON link.budget_line_id = commitment.budget_line_id
         AND link.organization_id = commitment.organization_id
        WHERE commitment.organization_id = ${organizationId}
          AND commitment.status = 'open'
          AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
        GROUP BY link.field_program_id
      ),
      unbudgeted AS (
        SELECT journal.program_id AS program_id,
               sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS amount
        FROM v9.finance_journals AS journal
        INNER JOIN v9.finance_journal_lines AS journal_line
          ON journal_line.journal_id = journal.id
         AND journal_line.organization_id = journal.organization_id
        INNER JOIN v9.finance_accounts AS account
          ON account.id = journal_line.account_id
         AND account.organization_id = journal_line.organization_id
         AND account.account_type = 'beban'
        WHERE journal.organization_id = ${organizationId}
          AND journal.status = 'posted'
          AND journal.program_id IS NOT NULL
          AND journal.budget_id IS NULL
          AND (${tahun}::int IS NULL OR EXTRACT(YEAR FROM journal.journal_date)::int = ${tahun}::int)
        GROUP BY journal.program_id
      )
      SELECT program.id::text AS program_id,
             program.reference_no,
             program.title,
             program.status,
             program.period_start::text AS period_start,
             program.period_end::text AS period_end,
             COALESCE(planned.amount, 0)::text AS planned_total,
             COALESCE(actual.amount, 0)::text AS actual_total,
             COALESCE(committed.amount, 0)::text AS open_commitment_total,
             COALESCE(unbudgeted.amount, 0)::text AS unbudgeted_actual_total
      FROM v9.field_programs AS program
      LEFT JOIN planned ON planned.program_id = program.id
      LEFT JOIN actual ON actual.program_id = program.id
      LEFT JOIN committed ON committed.program_id = program.id
      LEFT JOIN unbudgeted ON unbudgeted.program_id = program.id
      WHERE program.organization_id = ${organizationId}
      ORDER BY program.reference_no
    `,
    executor`
      WITH planned AS (
        SELECT sum(line.planned_amount)::numeric(18,2) AS amount
        FROM v9.finance_budget_lines AS line
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = line.budget_id
         AND budget.organization_id = line.organization_id
         AND budget.status IN ('approved','closed')
         AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
        WHERE line.organization_id = ${organizationId}
          AND NOT EXISTS (
            SELECT 1 FROM v9.field_budget_line_programs AS link
            WHERE link.budget_line_id = line.id
              AND link.organization_id = line.organization_id
          )
      ),
      actual AS (
        SELECT sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS amount
        FROM v9.finance_journals AS journal
        INNER JOIN v9.finance_journal_lines AS journal_line
          ON journal_line.journal_id = journal.id
         AND journal_line.organization_id = journal.organization_id
        INNER JOIN v9.finance_budget_lines AS line
          ON line.organization_id = journal.organization_id
         AND line.budget_id = journal.budget_id
         AND line.account_id = journal_line.account_id
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = journal.budget_id
         AND budget.organization_id = journal.organization_id
         AND budget.status IN ('approved','closed')
        WHERE journal.organization_id = ${organizationId}
          AND journal.status = 'posted'
          AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
          AND NOT EXISTS (
            SELECT 1 FROM v9.field_budget_line_programs AS link
            WHERE link.budget_line_id = line.id
              AND link.organization_id = line.organization_id
          )
      ),
      committed AS (
        SELECT sum(commitment.amount)::numeric(18,2) AS amount
        FROM v9.finance_budget_commitments AS commitment
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = commitment.budget_id
         AND budget.organization_id = commitment.organization_id
         AND budget.status IN ('approved','closed')
        WHERE commitment.organization_id = ${organizationId}
          AND commitment.status = 'open'
          AND (${tahun}::int IS NULL OR budget.fiscal_year = ${tahun}::int)
          AND NOT EXISTS (
            SELECT 1 FROM v9.field_budget_line_programs AS link
            WHERE link.budget_line_id = commitment.budget_line_id
              AND link.organization_id = commitment.organization_id
          )
      )
      SELECT COALESCE((SELECT amount FROM planned), 0)::text AS planned_total,
             COALESCE((SELECT amount FROM actual), 0)::text AS actual_total,
             COALESCE((SELECT amount FROM committed), 0)::text AS open_commitment_total
    `,
  ]);

  const rows: ProgramBudgetRow[] = programResult.rows.map((row) =>
    finalize({
      kind: "program",
      programId: row.program_id == null ? null : toText(row.program_id),
      referenceNo: row.reference_no == null ? null : toText(row.reference_no),
      title: toText(row.title),
      status: row.status == null ? null : toText(row.status),
      periodStart: row.period_start == null ? null : toText(row.period_start),
      periodEnd: row.period_end == null ? null : toText(row.period_end),
      plannedTotal: toNumber(row.planned_total),
      actualTotal: toNumber(row.actual_total),
      openCommitmentTotal: toNumber(row.open_commitment_total),
      unbudgetedActualTotal: toNumber(row.unbudgeted_actual_total),
    }),
  );

  const unmappedRow = unmappedResult.rows[0];
  const unmappedPlanned = toNumber(unmappedRow?.planned_total);
  const unmappedActual = toNumber(unmappedRow?.actual_total);
  const unmappedCommitted = toNumber(unmappedRow?.open_commitment_total);
  if (unmappedPlanned !== 0 || unmappedActual !== 0 || unmappedCommitted !== 0) {
    rows.push(
      finalize({
        kind: "unmapped",
        programId: null,
        referenceNo: null,
        title: "Baris anggaran tanpa program",
        status: null,
        periodStart: null,
        periodEnd: null,
        plannedTotal: unmappedPlanned,
        actualTotal: unmappedActual,
        openCommitmentTotal: unmappedCommitted,
        unbudgetedActualTotal: 0,
      }),
    );
  }

  const totals = rows.reduce(
    (acc, row) => ({
      plannedTotal: acc.plannedTotal + row.plannedTotal,
      actualTotal: acc.actualTotal + row.actualTotal,
      openCommitmentTotal: acc.openCommitmentTotal + row.openCommitmentTotal,
      availableTotal: acc.availableTotal + row.availableTotal,
      unbudgetedActualTotal: acc.unbudgetedActualTotal + row.unbudgetedActualTotal,
    }),
    { plannedTotal: 0, actualTotal: 0, openCommitmentTotal: 0, availableTotal: 0, unbudgetedActualTotal: 0 },
  );

  return {
    fiscalYears: yearResult.rows.map((row) => toNumber(row.y)),
    fiscalYear: tahun,
    rows,
    totals: { ...totals, realizationPercent: percentOf(totals.actualTotal, totals.plannedTotal) },
  };
}
