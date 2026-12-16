"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";

function fail(area: string, reason: unknown): void {
  const errorType =
    reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
      ? reason.name
      : "UnknownError";
  const detail = reason instanceof Error ? reason.message : String(reason ?? "");
  console.warn(`[${area}] Unavailable`, errorType, detail);
}

function laporanPath(result: string): string {
  return `/app/keuangan/laporan?result=${result}`;
}

function pengaturanPath(result: string): string {
  return `/app/keuangan/pengaturan?result=${result}`;
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

interface SignerSeatInput {
  position: number;
  roleLabel: string;
  signerUserId: string;
}

function parseSeats(formData: FormData): SignerSeatInput[] {
  const seats: SignerSeatInput[] = [];
  for (const position of [1, 2, 3]) {
    const roleLabel = normalize(String(formData.get(`role_label_${position}`) ?? ""));
    const signerUserId = String(formData.get(`signer_user_id_${position}`) ?? "").trim();
    if (!roleLabel && !signerUserId) continue;
    if (!roleLabel || roleLabel.length < 2 || roleLabel.length > 80) return [];
    if (!signerUserId) return [];
    seats.push({ position, roleLabel, signerUserId });
  }
  return seats;
}

/**
 * Mengonfigurasi penandatangan laporan keuangan formal (maksimal 3 kursi).
 * Mengikuti keputusan kebijakan Bab 28: aplikasi tidak menetapkan siapa
 * penandatangan — pengurus yang mengisi konfigurasi ini.
 */
export async function configureFinanceReportSigners(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:journal:approve")) redirect("/app");

  const clearing = String(formData.get("clear") ?? "") === "1";
  const seats = clearing ? [] : parseSeats(formData);
  if (!seats.length && !clearing) {
    redirect(pengaturanPath("signer-config-invalid"));
  }

  try {
    const sql = getV9Sql();
    await sql`DELETE FROM v9.finance_report_signers WHERE organization_id = ${identity.organizationId}::uuid`;
    for (const seat of seats) {
      await sql`
        INSERT INTO v9.finance_report_signers (
          organization_id, position, role_label, signer_user_id, set_by
        ) VALUES (
          ${identity.organizationId}::uuid, ${seat.position}::smallint,
          ${seat.roleLabel}, ${seat.signerUserId}::uuid, ${identity.userId}::uuid
        )
      `;
    }
    await sql`
      INSERT INTO v9.audit_events (
        organization_id, actor_user_id, action, entity_type, entity_id, after_state
      ) VALUES (
        ${identity.organizationId}::uuid, ${identity.userId}::uuid,
        'finance_report_signer.configured', 'finance_report_signers',
        ${identity.organizationId},
        jsonb_build_object('seats', ${JSON.stringify(seats)}::jsonb)
      )
    `;
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-report-signers-configure", reason);
    redirect(pengaturanPath("signer-config-blocked"));
  }

  revalidatePath("/app/keuangan/pengaturan");
  redirect(pengaturanPath("signer-config-saved"));
}

interface SnapshotAccount {
  account_code: string;
  account_name: string;
  balance: string;
}

/**
 * Mengajukan laporan keuangan (rentang tanggal) untuk pengesahan formal.
 * Angka laporan dibekukan sebagai snapshot pada saat pengajuan.
 */
export async function createFinanceReportRatification(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:period:close")) redirect("/app");

  const title = normalize(String(formData.get("title") ?? ""));
  const dateStart = String(formData.get("date_start") ?? "").trim();
  const dateEnd = String(formData.get("date_end") ?? "").trim();
  if (title.length < 3 || title.length > 160) redirect(laporanPath("report-invalid"));
  if (!validDate(dateStart) || !validDate(dateEnd) || dateStart > dateEnd) {
    redirect(laporanPath("report-invalid"));
  }

  try {
    const sql = getV9Sql();
    const signerCount = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n FROM v9.finance_report_signers
      WHERE organization_id = ${identity.organizationId}::uuid
    `)[0]?.n ?? 0;
    if (signerCount < 1) redirect(laporanPath("report-no-signers"));

    const accounts = rowsFromResult<SnapshotAccount>(await sql`
      WITH account_activity AS (
        SELECT
          account.account_code, account.account_name, account.account_type, account.normal_balance,
          COALESCE(sum(line.debit) FILTER (
            WHERE journal.id IS NOT NULL
              AND journal.journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
          ), 0)::numeric(18,2) AS period_debit,
          COALESCE(sum(line.credit) FILTER (
            WHERE journal.id IS NOT NULL
              AND journal.journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
          ), 0)::numeric(18,2) AS period_credit,
          COALESCE(sum(line.debit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_debit,
          COALESCE(sum(line.credit) FILTER (WHERE journal.id IS NOT NULL), 0)::numeric(18,2) AS closing_credit
        FROM v9.finance_accounts AS account
        LEFT JOIN v9.finance_journal_lines AS line
          ON line.account_id = account.id
          AND line.organization_id = account.organization_id
        LEFT JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id
          AND journal.organization_id = line.organization_id
          AND journal.status = 'posted'
          AND journal.journal_date <= ${dateEnd}::date
        WHERE account.organization_id = ${identity.organizationId}::uuid
          AND account.status = 'active'
        GROUP BY account.account_code, account.account_name, account.account_type, account.normal_balance
      )
      SELECT
        account_code, account_name,
        CASE WHEN account_type IN ('pendapatan','beban')
          THEN (
            CASE WHEN normal_balance = 'credit'
              THEN period_credit - period_debit
              ELSE period_debit - period_credit
            END
          )::text
          ELSE (
            CASE WHEN normal_balance = 'credit'
              THEN closing_credit - closing_debit
              ELSE closing_debit - closing_credit
            END
          )::text
        END AS balance,
        account_type
      FROM account_activity
      WHERE account_type IN ('pendapatan','beban','aset','kewajiban','ekuitas')
      ORDER BY account_type, account_code
    `);

    const sumBalances = (type: string): string =>
      accounts
        .filter((row) => (row as SnapshotAccount & { account_type: string }).account_type === type)
        .reduce((total, row) => total + Number(row.balance), 0)
        .toFixed(2);

    const revenueTotal = sumBalances("pendapatan");
    const expenseTotal = sumBalances("beban");
    const journalCount = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n FROM v9.finance_journals
      WHERE organization_id = ${identity.organizationId}::uuid
        AND status = 'posted'
        AND journal_date BETWEEN ${dateStart}::date AND ${dateEnd}::date
    `)[0]?.n ?? 0;

    const snapshot = {
      period: { date_start: dateStart, date_end: dateEnd, title },
      summary: {
        revenue_total: revenueTotal,
        expense_total: expenseTotal,
        surplus: (Number(revenueTotal) - Number(expenseTotal)).toFixed(2),
        asset_balance: sumBalances("aset"),
        liability_balance: sumBalances("kewajiban"),
        equity_balance: sumBalances("ekuitas"),
        posted_journal_count: journalCount,
      },
      revenues: accounts
        .filter((row) => (row as SnapshotAccount & { account_type: string }).account_type === "pendapatan")
        .map(({ account_code, account_name, balance }) => ({ account_code, account_name, balance })),
      expenses: accounts
        .filter((row) => (row as SnapshotAccount & { account_type: string }).account_type === "beban")
        .map(({ account_code, account_name, balance }) => ({ account_code, account_name, balance })),
      generated_at: new Date().toISOString(),
    };

    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_report_ratifications (
          organization_id, title, date_start, date_end, snapshot, created_by
        ) VALUES (
          ${identity.organizationId}::uuid, ${title}, ${dateStart}::date, ${dateEnd}::date,
          ${JSON.stringify(snapshot)}::jsonb, ${identity.userId}::uuid
        )
        RETURNING id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_report_ratification.submitted', 'finance_report_ratification',
          inserted.id::text,
          jsonb_build_object('reference_no', inserted.reference_no, 'title', ${title}::text,
            'date_start', ${dateStart}::text, 'date_end', ${dateEnd}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    if (!rowsFromResult<{ id: string }>(result)[0]) redirect(laporanPath("report-blocked"));
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-report-ratification-create", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("books are already closed")) {
      redirect(laporanPath("report-locked"));
    }
    redirect(laporanPath("report-blocked"));
  }

  revalidatePath("/app/keuangan/laporan");
  redirect(laporanPath("report-submitted"));
}

/**
 * Menandatangani laporan formal sebagai penandatangan yang dikonfigurasi
 * untuk kursi tersebut. Tanda tangan terakhir menetapkan status "ratified".
 */
export async function signFinanceReportRatification(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");

  const ratificationId = String(formData.get("ratification_id") ?? "").trim();
  const position = Number(String(formData.get("position") ?? "").trim());
  if (!ratificationId || ![1, 2, 3].includes(position)) redirect(laporanPath("report-invalid"));

  let finalized = false;
  try {
    const sql = getV9Sql();
    const seat = rowsFromResult<{ role_label: string; signer_user_id: string }>(await sql`
      SELECT role_label, signer_user_id::text AS signer_user_id
      FROM v9.finance_report_signers
      WHERE organization_id = ${identity.organizationId}::uuid
        AND position = ${position}::smallint
    `)[0];
    if (!seat) redirect(laporanPath("report-not-signer"));
    if (seat.signer_user_id !== identity.userId) redirect(laporanPath("report-not-signer"));

    const inserted = rowsFromResult<{ id: string }>(await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_report_signatures (
          organization_id, ratification_id, position, role_label, signer_user_id
        ) VALUES (
          ${identity.organizationId}::uuid, ${ratificationId}::uuid,
          ${position}::smallint, ${seat.role_label}, ${identity.userId}::uuid
        )
        RETURNING id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_report_signature.signed', 'finance_report_signature',
          inserted.id::text,
          jsonb_build_object('ratification_id', ${ratificationId}::text,
            'position', ${position}::smallint, 'role_label', ${seat.role_label}::text)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted
      WHERE (SELECT count(*) FROM audit) = 1
    `)[0];
    if (!inserted) redirect(laporanPath("report-blocked"));

    const finalizedRow = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.finance_report_ratifications AS ratification
      SET status = 'ratified', ratified_at = now()
      WHERE ratification.id = ${ratificationId}::uuid
        AND ratification.organization_id = ${identity.organizationId}::uuid
        AND ratification.status = 'collecting'
        AND (
          SELECT count(*) FROM v9.finance_report_signatures AS signature
          WHERE signature.ratification_id = ratification.id
        ) = (
          SELECT count(*) FROM v9.finance_report_signers AS signer
          WHERE signer.organization_id = ratification.organization_id
        )
      RETURNING ratification.id::text AS id
    `)[0];
    finalized = Boolean(finalizedRow);
    if (finalizedRow) {
      await sql`
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        ) VALUES (
          ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_report_ratification.ratified', 'finance_report_ratification',
          ${ratificationId}, jsonb_build_object('status', 'ratified')
        )
      `;
    }
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-report-ratification-sign", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    if (message.includes("books are already closed")) {
      redirect(laporanPath("report-locked"));
    }
    if (message.includes("already") || message.includes("unique")) {
      redirect(laporanPath("report-not-eligible"));
    }
    redirect(laporanPath("report-blocked"));
  }

  revalidatePath("/app/keuangan/laporan");
  redirect(laporanPath(finalized ? "report-ratified" : "report-signed"));
}

/**
 * Membatalkan pengajuan laporan formal selama belum sepenuhnya ditandatangani.
 */
export async function cancelFinanceReportRatification(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:period:close")) redirect("/app");

  const ratificationId = String(formData.get("ratification_id") ?? "").trim();
  const cancelNote = normalize(String(formData.get("cancel_note") ?? ""));
  if (!ratificationId || cancelNote.length < 3) redirect(laporanPath("report-invalid"));

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.finance_report_ratifications AS ratification
        SET status = 'cancelled',
          cancelled_by = ${identity.userId}::uuid,
          cancelled_at = now(),
          cancel_note = ${cancelNote}
        WHERE ratification.id = ${ratificationId}::uuid
          AND ratification.organization_id = ${identity.organizationId}::uuid
          AND ratification.status = 'collecting'
        RETURNING ratification.id, ratification.reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid,
          'finance_report_ratification.cancelled', 'finance_report_ratification',
          updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no,
            'status', 'cancelled', 'cancel_note', ${cancelNote}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    if (!rowsFromResult<{ id: string }>(result)[0]) redirect(laporanPath("report-not-eligible"));
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-report-ratification-cancel", reason);
    redirect(laporanPath("report-blocked"));
  }

  revalidatePath("/app/keuangan/laporan");
  redirect(laporanPath("report-cancelled"));
}
