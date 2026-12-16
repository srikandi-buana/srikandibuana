'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  rincianJurnalPenutup,
  validasiTahunBuku,
  pesanGalatPenutup,
  type BarisSaldoAkun,
} from "@/lib/finance-closing";

/**
 * Jurnal penutup tahunan (migrasi 0100) — terpisah dari penguncian periode.
 * Saldo pendapatan & beban tahun buku ditutup ke Saldo Dana Operasional
 * (3-1100) dalam satu jurnal draft bersumber 'closing' ('TUTUP-YYYY', tanggal
 * 31 Desember). Jurnal penutup lalu mengikuti alur persetujuan formal yang
 * sama seperti jurnal lainnya (penyetuju ≠ pembuat) — persetujuan itulah
 * pengesahan laporan keuangan tahunan.
 */

interface MutationRow {
  id: string;
  reference_no?: string;
  [key: string]: unknown;
}

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  console.warn(`[${area}] Unavailable`, errorType);
}

function closingPath(result: string): string {
  return `/app/keuangan/pengaturan?result=${result}`;
}

export async function createFinanceYearEndClosing(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:write")) redirect("/app");

  const fiscalYear = Number(String(formData.get("fiscal_year") ?? "").trim());
  if (validasiTahunBuku(fiscalYear) !== "ok") redirect(closingPath("closing-invalid"));

  const sourceReference = `TUTUP-${fiscalYear}`;
  const journalDate = `${fiscalYear}-12-31`;

  let barisJson = "[]";
  let labaRugi = 0;
  let siap = false;
  let hasilKonteks: string | null = null;
  try {
    const sql = getV9Sql();
    const pendingRows = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = ${identity.organizationId}::uuid
        AND journal.journal_date BETWEEN make_date(${fiscalYear}::int, 1, 1) AND make_date(${fiscalYear}::int, 12, 31)
        AND journal.status <> 'posted'
        AND journal.source_type <> 'closing'
    `);
    const existingRows = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = ${identity.organizationId}::uuid
        AND journal.source_type = 'closing'
        AND journal.source_reference = ${sourceReference}
    `);
    const equityRows = rowsFromResult<{ id: string; account_code: string }>(await sql`
      SELECT account.id::text AS id, account.account_code
      FROM v9.finance_accounts AS account
      WHERE account.organization_id = ${identity.organizationId}::uuid
        AND account.account_code = '3-1100'
        AND account.account_type = 'ekuitas'
        AND account.status = 'active'
        AND account.is_postable = true
    `);
    const saldoRows = rowsFromResult<{ id: string; account_type: string; debit: string; credit: string }>(await sql`
      SELECT account.id::text AS id, account.account_type,
        COALESCE(sum(line.debit), 0)::text AS debit,
        COALESCE(sum(line.credit), 0)::text AS credit
      FROM v9.finance_accounts AS account
      INNER JOIN v9.finance_journal_lines AS line
        ON line.account_id = account.id
        AND line.organization_id = account.organization_id
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = line.journal_id
        AND journal.organization_id = account.organization_id
      WHERE account.organization_id = ${identity.organizationId}::uuid
        AND account.account_type IN ('pendapatan', 'beban')
        AND journal.status = 'posted'
        AND journal.source_type <> 'closing'
        AND journal.journal_date BETWEEN make_date(${fiscalYear}::int, 1, 1) AND make_date(${fiscalYear}::int, 12, 31)
      GROUP BY account.id, account.account_type
      ORDER BY account.account_type, account.id
    `);
    if ((pendingRows[0]?.n ?? 0) > 0) {
      hasilKonteks = "closing-journals-pending";
    } else if ((existingRows[0]?.n ?? 0) > 0) {
      hasilKonteks = "closing-exists";
    } else if (!equityRows[0]) {
      hasilKonteks = "closing-account-missing";
    } else {
      const saldo: BarisSaldoAkun[] = saldoRows.map((row) => ({
        accountId: row.id,
        accountType: row.account_type === "pendapatan" ? "pendapatan" : "beban",
        debit: Number(row.debit),
        credit: Number(row.credit),
      }));
      const rincian = rincianJurnalPenutup(saldo, {
        accountId: equityRows[0].id,
        accountCode: equityRows[0].account_code,
      });
      if (rincian.baris.length < 2) {
        hasilKonteks = "closing-empty";
      } else {
        barisJson = JSON.stringify(rincian.baris.map((baris) => ({
          account_id: baris.accountId,
          line_number: baris.lineNumber,
          memo: baris.memo,
          debit: baris.debit,
          credit: baris.credit,
        })));
        labaRugi = rincian.labaRugi;
        siap = true;
      }
    }
  } catch (reason) {
    fail("finance-year-end-context", reason);
    redirect(closingPath("closing-blocked"));
  }
  if (hasilKonteks) redirect(closingPath(hasilKonteks));
  if (!siap) redirect(closingPath("closing-blocked"));

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_journals (
          organization_id, journal_date, description, source_type,
          source_reference, idempotency_key, status, created_by
        )
        SELECT
          ${identity.organizationId}::uuid,
          ${journalDate}::date,
          ${"Jurnal penutup tahunan " + fiscalYear},
          'closing',
          ${sourceReference},
          ${"year-end-closing-" + fiscalYear},
          'draft',
          ${identity.userId}::uuid
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.finance_journals AS existing
          WHERE existing.organization_id = ${identity.organizationId}::uuid
            AND existing.source_type = 'closing'
            AND existing.source_reference = ${sourceReference}
        )
        RETURNING id, reference_no
      ),
      line_input AS (
        SELECT x.account_id, x.line_number, x.memo, x.debit, x.credit
        FROM jsonb_to_recordset(${barisJson}::jsonb)
          AS x(account_id uuid, line_number int, memo text, debit numeric, credit numeric)
      ),
      inserted_lines AS (
        INSERT INTO v9.finance_journal_lines (
          organization_id, journal_id, account_id, line_number, memo, debit, credit
        )
        SELECT
          ${identity.organizationId}::uuid, inserted.id,
          line_input.account_id, line_input.line_number, line_input.memo,
          line_input.debit, line_input.credit
        FROM inserted
        CROSS JOIN line_input
        RETURNING journal_id, debit, credit
      ),
      totals AS (
        SELECT journal_id,
          sum(debit)::numeric(18,2) AS debit_total,
          sum(credit)::numeric(18,2) AS credit_total
        FROM inserted_lines
        GROUP BY journal_id
      ),
      updated AS (
        SELECT journal.id, journal.reference_no, 'draft'::text AS status,
          totals.debit_total AS total_debit, totals.credit_total AS total_credit
        FROM inserted AS journal
        INNER JOIN totals ON totals.journal_id = journal.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}::uuid, ${identity.userId}::uuid, 'finance_journal.draft_created',
          'finance_journal', updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no, 'status', updated.status,
            'total_debit', updated.total_debit, 'total_credit', updated.total_credit,
            'fiscal_year', ${fiscalYear}::int, 'laba_rugi_tahun', ${labaRugi}::numeric)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.reference_no
      FROM updated
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    fail("finance-year-end-closing", reason);
    const pesan = reason instanceof Error ? reason.message : "";
    redirect(closingPath(`closing-${pesanGalatPenutup(pesan)}`));
  }

  if (!created) redirect(closingPath("closing-exists"));
  revalidatePath("/app/keuangan/pengaturan");
  revalidatePath("/app/keuangan/jurnal");
  redirect(closingPath("closing-created"));
}
