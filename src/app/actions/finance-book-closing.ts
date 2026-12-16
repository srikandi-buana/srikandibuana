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

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function mapClosingError(message: string): string {
  if (message.includes("ratified report") || message.includes("must reference a report")) {
    return "closing-not-eligible";
  }
  if (message.includes("already closed for an overlapping")) return "closing-overlap";
  if (message.includes("must be posted")) return "closing-unposted";
  return "closing-blocked";
}

/**
 * Menutup buku periode yang dilaporkan (langkah 23): berjangkar pada laporan
 * (LPJ) yang telah disahkan dengan rentang tanggal persis sama. Setelah buku
 * ditutup, laporan terkunci dan jurnal pada rentang tersebut dibekukan.
 */
export async function closeFinanceBooks(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:period:close")) redirect("/app");

  const ratificationId = String(formData.get("ratification_id") ?? "").trim();
  const closeNote = normalize(String(formData.get("close_note") ?? ""));
  if (!ratificationId || closeNote.length < 3 || closeNote.length > 1000) {
    redirect(laporanPath("closing-invalid"));
  }

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH inserted AS (
        INSERT INTO v9.finance_book_closings (
          organization_id, ratification_id, date_start, date_end,
          close_note, closed_by
        )
        SELECT
          ratification.organization_id, ratification.id,
          ratification.date_start, ratification.date_end,
          ${closeNote}, ${identity.userId}::uuid
        FROM v9.finance_report_ratifications AS ratification
        WHERE ratification.id = ${ratificationId}::uuid
          AND ratification.organization_id = ${identity.organizationId}::uuid
        RETURNING id, organization_id, reference_no, ratification_id,
          date_start, date_end
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          inserted.organization_id, ${identity.userId}::uuid,
          'finance_book_closing.closed', 'finance_book_closing', inserted.id::text,
          jsonb_build_object(
            'reference_no', inserted.reference_no,
            'ratification_id', inserted.ratification_id::text,
            'date_start', inserted.date_start,
            'date_end', inserted.date_end,
            'close_note', ${closeNote}::text
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.reference_no
      FROM inserted
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    if (!rowsFromResult<{ id: string }>(result)[0]) {
      redirect(laporanPath("closing-not-eligible"));
    }
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-book-closing-close", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(laporanPath(mapClosingError(message)));
  }

  revalidatePath("/app/keuangan/laporan");
  redirect(laporanPath("closing-created"));
}

/**
 * Membuka kembali buku yang pernah ditutup (dengan alasan) — rentang kembali
 * menerima jurnal dan laporan. Riwayat penutupan tetap tersimpan; penutupan
 * ulang mencatat baris baru.
 */
export async function reopenFinanceBooks(formData: FormData): Promise<void> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:period:close")) redirect("/app");

  const closingId = String(formData.get("closing_id") ?? "").trim();
  const reopenNote = normalize(String(formData.get("reopen_note") ?? ""));
  if (!closingId || reopenNote.length < 3 || reopenNote.length > 1000) {
    redirect(laporanPath("closing-invalid"));
  }

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH updated AS (
        UPDATE v9.finance_book_closings AS closing
        SET
          status = 'reopened',
          reopened_by = ${identity.userId}::uuid,
          reopened_at = now(),
          reopen_note = ${reopenNote}
        WHERE closing.id = ${closingId}::uuid
          AND closing.organization_id = ${identity.organizationId}::uuid
          AND closing.status = 'closed'
        RETURNING id, organization_id, reference_no
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          updated.organization_id, ${identity.userId}::uuid,
          'finance_book_closing.reopened', 'finance_book_closing', updated.id::text,
          jsonb_build_object('reference_no', updated.reference_no, 'reopen_note', ${reopenNote}::text)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated
      WHERE (SELECT count(*) FROM audit) = 1
    `;
    if (!rowsFromResult<{ id: string }>(result)[0]) {
      redirect(laporanPath("closing-not-eligible"));
    }
  } catch (reason) {
    if (reason instanceof Error && "digest" in reason && String((reason as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")) {
      throw reason;
    }
    fail("finance-book-closing-reopen", reason);
    const message = reason instanceof Error ? reason.message.toLowerCase() : "";
    redirect(laporanPath(mapClosingError(message)));
  }

  revalidatePath("/app/keuangan/laporan");
  redirect(laporanPath("closing-reopened"));
}
