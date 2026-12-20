'use server';
import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { cekModulLangganan } from "@/lib/subscription";
import {
  hashBaris,
  parseMutasiBankCsv,
  pasangOtomatis,
  type KandidatJurnal,
  type MutasiUntukPasang,
} from "@/lib/bank-reconciliation";

/**
 * Import mutasi bank & Rekonsiliasi bank (Kas & Bank) — impor CSV rekening
 * koran lokal (tanpa layanan API berbayar) dan pencocokan ke baris jurnal
 * terposting pada akun buku besar register. Pencocokan hanya menautkan
 * catatan; saldo buku besar tidak pernah diubah di sini.
 */

type Hasil = { ok: boolean; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function teks(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function galatRingkas(daftar: { baris: number; pesan: string }[]): string {
  return daftar.slice(0, 3).map((item) => `baris ${item.baris}: ${item.pesan}`).join(" · ");
}

async function akunRegisterMilikOrganisasi(organizationId: string, cashAccountId: string): Promise<{ ledger_account_id: string } | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ ledger_account_id: string }>(await sql`
    SELECT ledger_account_id FROM v9.finance_cash_accounts
    WHERE id = ${cashAccountId} AND organization_id = ${organizationId}
  `);
  return rows[0] ?? null;
}

/** Impor baris mutasi rekening koran (CSV) ke register kas/bank. Baris duplikat
 * (kunci tanggal|deskripsi|referensi|arah|nilai) dilewati, bukan digandakan. */
export async function importMutasiBank(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "bank");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan };
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Impor mutasi bank hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const cashAccountId = teks(form, "cash_account_id");
  const csvText = String(form.get("csv_text") ?? "");
  if (!UUID.test(cashAccountId)) return { ok: false, message: "Register kas/bank tidak dikenal. Muat ulang halaman." };
  if (!csvText.trim() || csvText.length > 100_000) return { ok: false, message: "Teks CSV kosong atau terlalu besar (maksimal 100 ribu karakter)." };

  try {
    const akun = await akunRegisterMilikOrganisasi(identity.organizationId, cashAccountId);
    if (!akun) return { ok: false, message: "Register kas/bank tidak ditemukan pada organisasi ini." };

    const hasil = parseMutasiBankCsv(csvText);
    if (!hasil.rows.length) {
      return { ok: false, message: `Tidak ada baris mutasi yang valid. ${galatRingkas(hasil.galat) || "Periksa format kolom."}` };
    }
    const sql = getV9Sql();
    let masuk = 0;
    for (const row of hasil.rows) {
      const inserted = rowsFromResult<{ id: string }>(await sql`
        INSERT INTO v9.bank_statement_mutations (
          organization_id, cash_account_id, statement_line_hash, mutation_date,
          description, reference_no, direction, amount, created_by
        )
        VALUES (
          ${identity.organizationId}, ${cashAccountId}, ${hashBaris(row)}, ${row.tanggal}::date,
          ${row.deskripsi}, ${row.referensi || null}, ${row.arah}, ${row.nilai}::numeric, ${identity.userId}
        )
        ON CONFLICT (cash_account_id, statement_line_hash) DO NOTHING
        RETURNING id
      `);
      if (inserted.length) masuk += 1;
    }
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'bank_statement.imported', 'bank_statement', ${cashAccountId},
        jsonb_build_object(
          'cash_account_id', ${cashAccountId}::text,
          'diimpor', ${masuk}::int,
          'total_baris', ${hasil.rows.length}::int,
          'baris_salah', ${hasil.galat.length}::int
        )
      )
    `;
    const duplikat = hasil.rows.length - masuk;
    const pesanGalat = hasil.galat.length ? ` ${hasil.galat.length} baris tidak valid (${galatRingkas(hasil.galat)}).` : "";
    return {
      ok: true,
      message: `${masuk} mutasi terimpor${duplikat ? `, ${duplikat} baris duplikat dilewati` : ""}.${pesanGalat}`,
    };
  } catch {
    console.warn("[bank-reconciliation] Import unavailable");
    return { ok: false, message: "Impor belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Cocokkan otomatis mutasi terbuka ke baris jurnal terposting yang unik
 * (arah & nilai persis, tanggal dalam 7 hari, belum dipakai). Ambigu tetap terbuka. */
export async function cocokkanOtomatisMutasiBank(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "bank");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan };
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Rekonsiliasi bank hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const cashAccountId = teks(form, "cash_account_id");
  if (!UUID.test(cashAccountId)) return { ok: false, message: "Register kas/bank tidak dikenal. Muat ulang halaman." };

  try {
    const akun = await akunRegisterMilikOrganisasi(identity.organizationId, cashAccountId);
    if (!akun) return { ok: false, message: "Register kas/bank tidak ditemukan pada organisasi ini." };
    const sql = getV9Sql();
    const mutasiRows = rowsFromResult<{ id: string; mutation_date: string; direction: "masuk" | "keluar"; amount: string }>(await sql`
      SELECT id::text, mutation_date::text, direction, amount::text
      FROM v9.bank_statement_mutations
      WHERE organization_id = ${identity.organizationId} AND cash_account_id = ${cashAccountId} AND status = 'terbuka'
    `);
    const lineRows = rowsFromResult<{ id: string; journal_date: string; direction: "masuk" | "keluar"; amount: string; label: string }>(await sql`
      SELECT
        line.id::text AS id,
        journal.journal_date::text AS journal_date,
        CASE WHEN line.debit > 0 THEN 'masuk' ELSE 'keluar' END AS direction,
        COALESCE(NULLIF(line.debit, 0), line.credit)::text AS amount,
        left(COALESCE(journal.reference_no, '') || ' ' || COALESCE(journal.description, '') || ' ' || COALESCE(line.memo, ''), 160) AS label
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = line.journal_id AND journal.organization_id = line.organization_id
      WHERE line.organization_id = ${identity.organizationId}
        AND line.account_id = ${akun.ledger_account_id}
        AND journal.status = 'posted'
        AND NOT EXISTS (
          SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = line.id
        )
    `);
    const mutations: MutasiUntukPasang[] = mutasiRows.map((row) => ({
      id: row.id,
      tanggal: row.mutation_date.slice(0, 10),
      arah: row.direction,
      nilai: Number(row.amount),
    }));
    const lines: KandidatJurnal[] = lineRows.map((row) => ({
      lineId: row.id,
      tanggal: row.journal_date.slice(0, 10),
      arah: row.direction,
      nilai: Number(row.amount),
      label: row.label.trim() || "Baris jurnal terposting",
    }));
    const pasangan = pasangOtomatis(mutations, lines, 7);
    let terpasang = 0;
    for (const [mutationId, lineId] of pasangan) {
      const updated = rowsFromResult<{ id: string }>(await sql`
        UPDATE v9.bank_statement_mutations
        SET status = 'cocok', matched_journal_line_id = ${lineId}, matched_at = now(),
          matched_by = ${identity.userId}, skip_reason = NULL, updated_at = now()
        WHERE id = ${mutationId} AND organization_id = ${identity.organizationId} AND status = 'terbuka'
          AND NOT EXISTS (
            SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = ${lineId}
          )
        RETURNING id
      `);
      if (updated.length) terpasang += 1;
    }
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'bank_statement.auto_matched', 'bank_statement', ${cashAccountId},
        jsonb_build_object(
          'cash_account_id', ${cashAccountId}::text,
          'dipasangkan', ${terpasang}::int,
          'kandidat_dinilai', ${mutations.length}::int
        )
      )
    `;
    return {
      ok: true,
      message: terpasang
        ? `${terpasang} mutasi dipasangkan otomatis dengan baris jurnal terposting.`
        : "Tidak ada pasangan otomatis yang unik — cocokkan manual dari daftar kandidat.",
    };
  } catch {
    console.warn("[bank-reconciliation] Auto-match unavailable");
    return { ok: false, message: "Pencocokan otomatis belum dapat dijalankan. Periksa koneksi lalu coba kembali." };
  }
}

/** Cocokkan manual satu mutasi ke satu baris jurnal terposting (arah, nilai,
 * akun, dan kedekatan tanggal wajib cocok; satu baris hanya untuk satu mutasi). */
export async function cocokkanMutasiBank(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "bank");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan };
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Rekonsiliasi bank hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const mutationId = teks(form, "mutation_id");
  const lineId = teks(form, "journal_line_id");
  if (!UUID.test(mutationId) || !UUID.test(lineId)) return { ok: false, message: "Referensi mutasi atau baris jurnal tidak valid." };
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ changed: number }>(await sql`
      WITH target AS MATERIALIZED (
        SELECT mutation.id, mutation.amount, mutation.direction, mutation.mutation_date, cash.ledger_account_id
        FROM v9.bank_statement_mutations AS mutation
        INNER JOIN v9.finance_cash_accounts AS cash
          ON cash.id = mutation.cash_account_id AND cash.organization_id = mutation.organization_id
        WHERE mutation.id = ${mutationId} AND mutation.organization_id = ${identity.organizationId}
          AND mutation.status = 'terbuka'
      ), eligible AS MATERIALIZED (
        SELECT line.id
        FROM v9.finance_journal_lines AS line
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = line.journal_id AND journal.organization_id = line.organization_id
        INNER JOIN target ON true
        WHERE line.id = ${lineId} AND line.organization_id = ${identity.organizationId}
          AND line.account_id = target.ledger_account_id
          AND journal.status = 'posted'
          AND ((target.direction = 'masuk' AND line.debit = target.amount AND line.credit = 0)
            OR (target.direction = 'keluar' AND line.credit = target.amount AND line.debit = 0))
          AND abs(journal.journal_date - target.mutation_date) <= 92
          AND NOT EXISTS (
            SELECT 1 FROM v9.bank_statement_mutations AS used WHERE used.matched_journal_line_id = line.id
          )
      ), updated AS (
        UPDATE v9.bank_statement_mutations AS mutation
        SET status = 'cocok', matched_journal_line_id = ${lineId}, matched_at = now(),
          matched_by = ${identity.userId}, skip_reason = NULL, updated_at = now()
        WHERE mutation.id = ${mutationId} AND mutation.status = 'terbuka'
          AND EXISTS (SELECT 1 FROM eligible)
        RETURNING id
      ), audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'bank_statement.matched', 'bank_statement', updated.id::text,
          jsonb_build_object('mutation_id', updated.id::text, 'matched_journal_line_id', ${lineId}::text)
        FROM updated RETURNING id
      )
      SELECT count(*)::int AS changed FROM updated
    `);
    if (!rows[0]?.changed) {
      return { ok: false, message: "Pencocokan ditolak — mutasi sudah tertutup, atau baris jurnal tidak sesuai akun/arah/nilai/tanggal, atau sudah dipakai mutasi lain." };
    }
    revalidatePath("/app/keuangan/kas-bank");
    revalidatePath("/app/keuangan/kas-bank/" + teks(form, "cash_account_id") + "/rekonsiliasi");
    return { ok: true, message: "Mutasi cocok dengan baris jurnal terposting." };
  } catch {
    console.warn("[bank-reconciliation] Match unavailable");
    return { ok: false, message: "Pencocokan belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Lepaskan resolusi mutasi: pasangan dibuka kembali ('cocok' → 'terbuka')
 * atau status dilewati dibatalkan ('dilewati' → 'terbuka'). */
export async function lepasMutasiBank(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "bank");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan };
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Rekonsiliasi bank hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const mutationId = teks(form, "mutation_id");
  const cashAccountId = teks(form, "cash_account_id");
  if (!UUID.test(mutationId)) return { ok: false, message: "Referensi mutasi tidak valid." };
  try {
    const sql = getV9Sql();
    const dibuka = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.bank_statement_mutations
      SET status = 'terbuka', matched_journal_line_id = NULL, matched_at = NULL, matched_by = NULL, updated_at = now()
      WHERE id = ${mutationId} AND organization_id = ${identity.organizationId} AND status = 'cocok'
      RETURNING id
    `);
    if (dibuka.length) {
      await sql`
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        VALUES (
          ${identity.organizationId}, ${identity.userId}, 'bank_statement.unmatched', 'bank_statement', ${mutationId},
          jsonb_build_object('mutation_id', ${mutationId}::text)
        )
      `;
      revalidatePath("/app/keuangan/kas-bank");
      if (UUID.test(cashAccountId)) revalidatePath("/app/keuangan/kas-bank/" + cashAccountId + "/rekonsiliasi");
      return { ok: true, message: "Pencocokan dilepas — mutasi kembali terbuka." };
    }
    const dibukaKembali = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.bank_statement_mutations
      SET status = 'terbuka', skip_reason = NULL, updated_at = now()
      WHERE id = ${mutationId} AND organization_id = ${identity.organizationId} AND status = 'dilewati'
      RETURNING id
    `);
    if (dibukaKembali.length) {
      await sql`
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        VALUES (
          ${identity.organizationId}, ${identity.userId}, 'bank_statement.reopened', 'bank_statement', ${mutationId},
          jsonb_build_object('mutation_id', ${mutationId}::text)
        )
      `;
      revalidatePath("/app/keuangan/kas-bank");
      if (UUID.test(cashAccountId)) revalidatePath("/app/keuangan/kas-bank/" + cashAccountId + "/rekonsiliasi");
      return { ok: true, message: "Status dilewati dibatalkan — mutasi kembali terbuka." };
    }
    return { ok: false, message: "Mutasi tidak dalam status yang dapat dilepas." };
  } catch {
    console.warn("[bank-reconciliation] Release unavailable");
    return { ok: false, message: "Pelepasan belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Tandai mutasi 'dilewati' dengan alasan (mis. biaya bank yang belum dibukukan). */
export async function lewatiMutasiBank(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity("finance:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "bank");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan };
  if (!can(identity, "finance:accounts:write")) {
    return { ok: false, message: "Rekonsiliasi bank hanya untuk bendahara dan pemegang kewenangan akun keuangan." };
  }
  const mutationId = teks(form, "mutation_id");
  const cashAccountId = teks(form, "cash_account_id");
  const reason = teks(form, "reason");
  if (!UUID.test(mutationId)) return { ok: false, message: "Referensi mutasi tidak valid." };
  if (reason.length < 3 || reason.length > 300) return { ok: false, message: "Alasan pelewatan wajib 3–300 karakter." };
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      UPDATE v9.bank_statement_mutations
      SET status = 'dilewati', skip_reason = ${reason}, updated_at = now()
      WHERE id = ${mutationId} AND organization_id = ${identity.organizationId} AND status = 'terbuka'
      RETURNING id
    `);
    if (!rows.length) return { ok: false, message: "Mutasi tidak dalam status terbuka — pelewatan ditolak." };
    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'bank_statement.skipped', 'bank_statement', ${mutationId},
        jsonb_build_object('status', 'terbuka'),
        jsonb_build_object('mutation_id', ${mutationId}::text, 'status', 'dilewati', 'reason', ${reason}::text)
      )
    `;
    revalidatePath("/app/keuangan/kas-bank");
    if (UUID.test(cashAccountId)) revalidatePath("/app/keuangan/kas-bank/" + cashAccountId + "/rekonsiliasi");
    return { ok: true, message: "Mutasi ditandai dilewati dengan alasan tercatat." };
  } catch {
    console.warn("[bank-reconciliation] Skip unavailable");
    return { ok: false, message: "Pelewatan belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}
