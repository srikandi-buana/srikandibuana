'use server';
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { bulat2, tanggalIsoSah, validasiBarisFaktur, validasiTermin } from "@/lib/invoice-aging";

/**
 * Rincian Faktur — sub-ledger pihak ketiga (piutang/utang): pencatatan faktur
 * dengan rincian baris dan jadwal termin, penerimaan/pembayaran cicilan, dan
 * pembatalan. Catatan faktur TIDAK mengubah saldo buku besar — saldo tetap
 * dihitung dari jurnal terposting.
 */

type Hasil = { ok: boolean; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function teks(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function muatJson(form: FormData, name: string): unknown {
  const mentah = String(form.get(name) ?? "");
  if (!mentah || mentah.length > 100_000) return null;
  try {
    return JSON.parse(mentah);
  } catch {
    return null;
  }
}

/** Catat faktur baru (header + rincian baris + jadwal termin) secara utuh. */
export async function buatInvoice(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Pencatatan faktur hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const direction = teks(form, "direction");
  const invoiceNo = teks(form, "invoice_no");
  const counterparty = teks(form, "counterparty_name");
  const invoiceDate = teks(form, "invoice_date");
  const description = teks(form, "description");
  if (direction !== "piutang" && direction !== "utang") return { ok: false, message: "Arah faktur wajib piutang atau utang." };
  if (invoiceNo.length < 1 || invoiceNo.length > 40) return { ok: false, message: "Nomor faktur wajib 1–40 karakter." };
  if (counterparty.length < 1 || counterparty.length > 160) return { ok: false, message: "Nama pihak wajib 1–160 karakter." };
  if (!tanggalIsoSah(invoiceDate)) return { ok: false, message: "Tanggal faktur wajib tanggal kalender YYYY-MM-DD." };
  if (description.length < 1 || description.length > 500) return { ok: false, message: "Catatan faktur wajib 1–500 karakter." };

  const barisHasil = validasiBarisFaktur(muatJson(form, "lines_json"));
  if (barisHasil.galat.length) return { ok: false, message: barisHasil.galat.join(" · ") };
  const terminHasil = validasiTermin(muatJson(form, "terms_json"), barisHasil.total, invoiceDate);
  if (terminHasil.galat.length) return { ok: false, message: terminHasil.galat.join(" · ") };

  try {
    const sql = getV9Sql();
    const kembar = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.finance_invoices
      WHERE organization_id = ${identity.organizationId} AND invoice_no = ${invoiceNo}
    `);
    if (kembar.length) return { ok: false, message: "Nomor faktur sudah dipakai pada organisasi ini." };

    const dibuat = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO v9.finance_invoices (
        organization_id, direction, invoice_no, counterparty_name,
        invoice_date, description, total_amount, created_by
      )
      VALUES (
        ${identity.organizationId}, ${direction}, ${invoiceNo}, ${counterparty},
        ${invoiceDate}::date, ${description}, ${barisHasil.total}::numeric, ${identity.userId}
      )
      RETURNING id
    `);
    const invoiceId = dibuat[0].id;

    const baris = muatJson(form, "lines_json") as { deskripsi: string; qty: number; unitPrice: number }[];
    for (let index = 0; index < baris.length; index += 1) {
      const item = baris[index];
      const nilai = bulat2(item.qty * item.unitPrice);
      await sql`
        INSERT INTO v9.finance_invoice_lines (
          organization_id, invoice_id, line_number, description, qty, unit_price, amount
        )
        VALUES (
          ${identity.organizationId}, ${invoiceId}, ${index + 1}, ${String(item.deskripsi).trim()},
          ${item.qty}::numeric, ${item.unitPrice}::numeric, ${nilai}::numeric
        )
      `;
    }

    const terms = muatJson(form, "terms_json") as { dueDate: string; amount: number }[];
    for (let index = 0; index < terms.length; index += 1) {
      const item = terms[index];
      await sql`
        INSERT INTO v9.finance_invoice_terms (
          organization_id, invoice_id, term_number, due_date, amount
        )
        VALUES (
          ${identity.organizationId}, ${invoiceId}, ${index + 1}, ${item.dueDate}::date, ${item.amount}::numeric
        )
      `;
    }

    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'invoice.created', 'invoice', ${invoiceId},
        jsonb_build_object(
          'invoice_no', ${invoiceNo}::text,
          'direction', ${direction}::text,
          'counterparty_name', ${counterparty}::text,
          'total_amount', ${String(barisHasil.total)}::text,
          'jumlah_rincian', ${barisHasil.jumlah}::int,
          'jumlah_termin', ${terminHasil.jumlah}::int
        )
      )
    `;
    revalidatePath("/app/keuangan/piutang-utang");
    return { ok: true, message: `Faktur ${invoiceNo} tercatat — ${barisHasil.jumlah} rincian, ${terminHasil.jumlah} termin.` };
  } catch {
    console.warn("[finance-invoices] Create unavailable");
    return { ok: false, message: "Faktur belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Tandai satu termin sebagai dibayar (penerimaan/pembayaran cicilan). */
export async function bayarTerminInvoice(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Pembayaran termin hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const termId = teks(form, "term_id");
  const paidNote = teks(form, "paid_note");
  if (!UUID.test(termId)) return { ok: false, message: "Referensi termin tidak valid." };
  if (paidNote.length > 200) return { ok: false, message: "Catatan pembayaran maksimal 200 karakter." };

  try {
    const sql = getV9Sql();
    const dibayar = rowsFromResult<{ invoice_id: string; term_number: number; amount: string; invoice_no: string }>(await sql`
      UPDATE v9.finance_invoice_terms AS term
      SET paid_at = now(),
          paid_note = CASE WHEN ${paidNote}::text = '' THEN NULL ELSE ${paidNote}::text END
      FROM v9.finance_invoices AS invoice
      WHERE term.id = ${termId}
        AND term.organization_id = ${identity.organizationId}
        AND term.paid_at IS NULL
        AND invoice.id = term.invoice_id
        AND invoice.status = 'terbuka'
      RETURNING term.invoice_id, term.term_number, term.amount::text, invoice.invoice_no
    `);
    const baris = dibayar[0];
    if (!baris) {
      return { ok: false, message: "Termin tidak dapat ditandai dibayar — sudah dibayar, tidak ditemukan, atau fakturnya tidak lagi terbuka." };
    }
    const sisa = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n FROM v9.finance_invoice_terms
      WHERE invoice_id = ${baris.invoice_id} AND paid_at IS NULL
    `);
    if (!sisa[0].n) {
      await sql`
        UPDATE v9.finance_invoices SET status = 'lunas', updated_at = now()
        WHERE id = ${baris.invoice_id} AND organization_id = ${identity.organizationId} AND status = 'terbuka'
      `;
    }
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'invoice_term.paid', 'invoice', ${baris.invoice_id},
        jsonb_build_object(
          'invoice_no', ${baris.invoice_no}::text,
          'term_number', ${String(baris.term_number)}::int,
          'amount', ${baris.amount}::text,
          'catatan', ${paidNote || ""}::text,
          'sisa_termin', ${sisa[0].n}::int
        )
      )
    `;
    revalidatePath("/app/keuangan/piutang-utang");
    return {
      ok: true,
      message: sisa[0].n
        ? `Termin ${baris.term_number} faktur ${baris.invoice_no} ditandai dibayar — ${sisa[0].n} termin belum lunas.`
        : `Termin ${baris.term_number} faktur ${baris.invoice_no} dibayar — faktur lunas.`,
    };
  } catch {
    console.warn("[finance-invoices] Term payment unavailable");
    return { ok: false, message: "Pembayaran termin belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Batalkan faktur berstatus terbuka yang belum menerima cicilan sama sekali. */
export async function batalkanInvoice(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Pembatalan faktur hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const invoiceId = teks(form, "invoice_id");
  if (!UUID.test(invoiceId)) return { ok: false, message: "Referensi faktur tidak valid." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ invoice_no: string }>(await sql`
      UPDATE v9.finance_invoices
      SET status = 'batal', updated_at = now()
      WHERE id = ${invoiceId} AND organization_id = ${identity.organizationId} AND status = 'terbuka'
        AND NOT EXISTS (
          SELECT 1 FROM v9.finance_invoice_terms AS term
          WHERE term.invoice_id = ${invoiceId} AND term.paid_at IS NOT NULL
        )
      RETURNING invoice_no
    `);
    const baris = rows[0];
    if (!baris) {
      return { ok: false, message: "Faktur tidak dapat dibatalkan — sudah lunas, sudah batal, atau memiliki termin yang sudah dibayar." };
    }
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'invoice.cancelled', 'invoice', ${invoiceId},
        jsonb_build_object('status', 'terbuka'),
        jsonb_build_object('invoice_no', ${baris.invoice_no}::text, 'status', 'batal')
      )
    `;
    revalidatePath("/app/keuangan/piutang-utang");
    return { ok: true, message: `Faktur ${baris.invoice_no} dibatalkan.` };
  } catch {
    console.warn("[finance-invoices] Cancel unavailable");
    return { ok: false, message: "Pembatalan faktur belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}
