import { Link2, Unlink, Wallet } from "lucide-react";
import { Card, CardHeader, EmptyState, Notice, StatusBadge, SummaryStrip } from "@/components/ui";
import type { FieldDef } from "@/config/fields";
import { formatDateID, formatIDR } from "@/lib/format";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  lepasTautanAnggaranBidang, simpanPetaanBarisProgram, tautkanAnggaranBidang,
} from "@/app/actions/field-budgets";

interface UsulanRow {
  id: string; reference_no: string; title: string; status: string;
  budget_request: string; period_start: string | null; period_end: string | null;
}

interface AnggaranRow {
  link_id: string; note: string; budget_id: string; budget_code: string; title: string;
  fiscal_year: number; period_start: string; period_end: string;
  funding_source: string | null; responsible_label: string | null; status: string;
  planned_total: string; actual_total: string; line_count: number; pending_journal_count: number;
}

interface BarisRow {
  id: string; budget_id: string; account_code: string; account_name: string;
  description: string; planned_amount: string; actual_total: string;
  program_id: string | null; program_title: string | null;
}

interface ProgramRow { id: string; reference_no: string; title: string; }

const STATUS_ANGGARAN: Record<string, string> = {
  draft: "Draf", submitted: "Diajukan", approved: "Disahkan", rejected: "Ditolak", closed: "Ditutup",
};

const STATUS_PROGRAM: Record<string, string> = {
  draft: "Draf", planned: "Direncanakan", active: "Aktif",
  completed: "Selesai", paused: "Dijeda", cancelled: "Dibatalkan",
};

function periodLabel(start: string | null, end: string | null): string {
  if (!start && !end) return "—";
  return `${start ?? "?"} s.d. ${end ?? "?"}`;
}

/**
 * Seksi "Anggaran & Realisasi" — anggaran formal bidang.
 *
 * Anggaran organisasi hanya tampil lewat tautan eksplisit
 * v9.field_budget_links; realisasi diturunkan dari jurnal yang sudah
 * diposting pada modul Keuangan (rumus sama dengan halaman Anggaran),
 * termasuk pemetaan baris ke program lewat v9.field_budget_line_programs.
 */
export async function FieldBudgetSection({ field, result }: { field: FieldDef; result?: string }) {
  const identity = await requireIdentity("field:" + field.slug + ":read");
  const canManage =
    can(identity, `field:${field.slug}:budget:write`) || can(identity, "finance:budget:write");
  const sql = getV9Sql();

  const notices: Record<string, string> = {
    linked: "Anggaran organisasi ditautkan ke bidang ini melalui relasi eksplisit.",
    unlinked: "Tautan anggaran dilepas. Bidang ini tidak lagi menampilkan anggaran tersebut.",
    mapped: "Baris anggaran dipetakan ke program bidang.",
    unmapped: "Pemetaan baris anggaran ke program dilepas.",
    duplicate: "Anggaran tersebut sudah ditautkan ke bidang ini.",
    stale: "Data sudah berubah atau tidak ditemukan. Muat ulang halaman.",
    invalid: "Data tidak valid. Periksa kembali formulir.",
    "budget-not-found": "Anggaran tidak ditemukan atau bukan milik organisasi ini.",
  };

  let usulanRows: UsulanRow[] = [];
  let anggaranRows: AnggaranRow[] = [];
  let barisRows: BarisRow[] = [];
  let programRows: ProgramRow[] = [];
  let kandidat: AnggaranRow[] = [];
  let dataTersedia = true;
  try {
    const [usulanResult, anggaranResult, barisResult, programResult, kandidatResult] = await Promise.all([
      sql`
        SELECT id::text AS id, reference_no, title, status,
          budget_request::text AS budget_request,
          period_start::text AS period_start, period_end::text AS period_end
        FROM v9.field_programs
        WHERE organization_id = ${identity.organizationId}
          AND field_key = ${field.slug}
          AND budget_request IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 100
      `,
      sql`
        SELECT taut.id::text AS link_id, taut.note, budget.id::text AS budget_id,
          budget.budget_code, budget.title, budget.fiscal_year,
          budget.period_start::text AS period_start, budget.period_end::text AS period_end,
          budget.funding_source, budget.responsible_label, budget.status,
          COALESCE(planned.planned_total, 0)::text AS planned_total,
          COALESCE(actual.actual_total, 0)::text AS actual_total,
          COALESCE(planned.line_count, 0)::int AS line_count,
          COALESCE(pending.pending_journal_count, 0)::int AS pending_journal_count
        FROM v9.field_budget_links AS taut
        INNER JOIN v9.finance_budgets AS budget
          ON budget.id = taut.budget_id AND budget.organization_id = taut.organization_id
        LEFT JOIN LATERAL (
          SELECT sum(line.planned_amount)::numeric(18,2) AS planned_total, count(*)::int AS line_count
          FROM v9.finance_budget_lines AS line
          WHERE line.organization_id = budget.organization_id AND line.budget_id = budget.id
        ) AS planned ON true
        LEFT JOIN LATERAL (
          SELECT sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS actual_total
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS journal_line
            ON journal_line.journal_id = journal.id AND journal_line.organization_id = journal.organization_id
          INNER JOIN v9.finance_budget_lines AS budget_line
            ON budget_line.organization_id = journal.organization_id
            AND budget_line.budget_id = journal.budget_id
            AND budget_line.account_id = journal_line.account_id
          WHERE journal.organization_id = budget.organization_id
            AND journal.budget_id = budget.id AND journal.status = 'posted'
        ) AS actual ON true
        LEFT JOIN LATERAL (
          SELECT count(*)::int AS pending_journal_count
          FROM v9.finance_journals AS journal
          WHERE journal.organization_id = budget.organization_id
            AND journal.budget_id = budget.id AND journal.status <> 'posted'
        ) AS pending ON true
        WHERE taut.organization_id = ${identity.organizationId}
          AND taut.field_key = ${field.slug}
        ORDER BY budget.period_start DESC
        LIMIT 50
      `,
      sql`
        SELECT line.id::text AS id, line.budget_id::text AS budget_id,
          account.account_code, account.account_name,
          line.description, line.planned_amount::text AS planned_amount,
          COALESCE(actual.actual_total, 0)::text AS actual_total,
          peta.field_program_id::text AS program_id, program.title AS program_title
        FROM v9.field_budget_links AS taut
        INNER JOIN v9.finance_budget_lines AS line
          ON line.budget_id = taut.budget_id AND line.organization_id = taut.organization_id
        INNER JOIN v9.finance_accounts AS account
          ON account.id = line.account_id AND account.organization_id = line.organization_id
        LEFT JOIN v9.field_budget_line_programs AS peta
          ON peta.budget_line_id = line.id AND peta.organization_id = line.organization_id
        LEFT JOIN v9.field_programs AS program ON program.id = peta.field_program_id
        LEFT JOIN LATERAL (
          SELECT sum(journal_line.debit - journal_line.credit)::numeric(18,2) AS actual_total
          FROM v9.finance_journals AS journal
          INNER JOIN v9.finance_journal_lines AS journal_line
            ON journal_line.journal_id = journal.id AND journal_line.organization_id = journal.organization_id
          WHERE journal.organization_id = line.organization_id
            AND journal.budget_id = line.budget_id AND journal.status = 'posted'
            AND journal_line.account_id = line.account_id
        ) AS actual ON true
        WHERE taut.organization_id = ${identity.organizationId}
          AND taut.field_key = ${field.slug}
        ORDER BY line.budget_id, line.line_number
      `,
      sql`
        SELECT id::text AS id, reference_no, title
        FROM v9.field_programs
        WHERE organization_id = ${identity.organizationId}
          AND field_key = ${field.slug}
        ORDER BY created_at DESC
        LIMIT 50
      `,
      canManage
        ? sql`
            SELECT budget.id::text AS budget_id, budget.budget_code, budget.title, budget.fiscal_year,
              budget.period_start::text AS period_start, budget.period_end::text AS period_end,
              budget.funding_source, budget.responsible_label, budget.status
            FROM v9.finance_budgets AS budget
            WHERE budget.organization_id = ${identity.organizationId}
              AND NOT EXISTS (
                SELECT 1 FROM v9.field_budget_links AS taut
                WHERE taut.budget_id = budget.id
                  AND taut.organization_id = budget.organization_id
                  AND taut.field_key = ${field.slug}
              )
            ORDER BY budget.created_at DESC
            LIMIT 30
          `
        : Promise.resolve(null),
    ]);
    usulanRows = rowsFromResult<UsulanRow>(usulanResult);
    anggaranRows = rowsFromResult<AnggaranRow>(anggaranResult);
    barisRows = rowsFromResult<BarisRow>(barisResult);
    programRows = rowsFromResult<ProgramRow>(programResult);
    if (kandidatResult) {
      kandidat = rowsFromResult<AnggaranRow>(kandidatResult).map((row) => ({
        ...row, link_id: "", note: "", planned_total: "0", actual_total: "0",
        line_count: 0, pending_journal_count: 0,
      }));
    }
  } catch {
    dataTersedia = false;
  }

  const barisPerAnggaran = new Map<string, BarisRow[]>();
  for (const row of barisRows) {
    const daftar = barisPerAnggaran.get(row.budget_id) ?? [];
    daftar.push(row);
    barisPerAnggaran.set(row.budget_id, daftar);
  }
  const totalUsulan = usulanRows.reduce((sum, row) => sum + Number(row.budget_request), 0);
  const totalRencana = anggaranRows.reduce((sum, row) => sum + Number(row.planned_total), 0);
  const totalRealisasi = anggaranRows.reduce((sum, row) => sum + Number(row.actual_total), 0);

  return (
    <div>
      {result && notices[result] ? (
        <div role="status" className="mb-4 rounded-[10px] border border-line bg-paper px-4 py-3 text-[12.5px] text-ink2">
          {notices[result]}
        </div>
      ) : null}

      {!dataTersedia ? (
        <Notice tone="warning" title="Data anggaran belum tersedia">
          Sumber anggaran dan program belum dapat dibaca saat ini. Periksa kembali setelah basis
          data organisasi selesai dipasang.
        </Notice>
      ) : (
        <>
          <div id="usulan-program">
            <Card>
              <CardHeader title="Nilai usulan pada program" subtitle="Nilai permintaan yang dicatat saat program dibuat" />
              {usulanRows.length ? (
                <div className="sb-scroll">
                  <table className="sb-table min-w-[760px]">
                    <thead><tr><th>Referensi</th><th>Program</th><th>Periode</th><th>Status program</th><th className="num">Nilai usulan</th></tr></thead>
                    <tbody>
                      {usulanRows.map((row) => (
                        <tr key={row.id}>
                          <td className="font-mono text-[10px] text-muted2">{row.reference_no}</td>
                          <td className="font-medium text-ink">{row.title}</td>
                          <td className="text-muted">{periodLabel(row.period_start, row.period_end)}</td>
                          <td><StatusBadge status={STATUS_PROGRAM[row.status] ?? row.status} /></td>
                          <td className="num whitespace-nowrap font-semibold tabular-nums">{formatIDR(Number(row.budget_request))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4"><EmptyState title="Belum ada nilai usulan program" body="Program tanpa nilai usulan tidak ditafsirkan sebagai anggaran nol atau dana yang telah disetujui." /></div>
              )}
            </Card>
          </div>

          <div id="anggaran-bidang" className="mt-4">
            <Card>
              <CardHeader title="Anggaran formal bidang" subtitle="Anggaran yang ditautkan, beserta rencana dan realisasi dari jurnal yang diposting" action={<Wallet size={16} className="text-muted2" />} />
              {anggaranRows.length ? (
                <div className="divide-y divide-line">
                  {anggaranRows.map((row) => (
                    <div key={row.link_id} className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-ink">
                            <span className="font-mono text-[10px] text-muted2">{row.budget_code}</span> {row.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">
                            {`TA ${row.fiscal_year} · ${periodLabel(row.period_start, row.period_end)}`}
                            {row.funding_source ? ` · Sumber: ${row.funding_source}` : ""}
                            {row.responsible_label ? ` · ${row.responsible_label}` : ""}
                            {row.pending_journal_count > 0 ? ` · ${row.pending_journal_count} jurnal belum diposting` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={STATUS_ANGGARAN[row.status] ?? row.status} />
                          {canManage ? (
                            <form action={lepasTautanAnggaranBidang}>
                              <input type="hidden" name="field_slug" value={field.slug} />
                              <input type="hidden" name="link_id" value={row.link_id} />
                              <button type="submit" className="flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline">
                                <Unlink size={12} /> Lepas
                              </button>
                            </form>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-full border border-line bg-paper px-2 py-0.5 font-semibold tabular-nums text-ink2">Rencana {formatIDR(Number(row.planned_total))}</span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold tabular-nums text-emerald-800">Realisasi {formatIDR(Number(row.actual_total))}</span>
                        <span className="rounded-full border border-line bg-paper px-2 py-0.5 font-semibold tabular-nums text-ink2">Sisa {formatIDR(Number(row.planned_total) - Number(row.actual_total))}</span>
                      </div>
                      {(barisPerAnggaran.get(row.budget_id) ?? []).length ? (
                        <div className="sb-scroll mt-2">
                          <table className="sb-table min-w-[760px]">
                            <thead><tr><th>Akun</th><th>Uraian</th><th className="num">Rencana</th><th className="num">Realisasi</th><th>Program bidang</th></tr></thead>
                            <tbody>
                              {(barisPerAnggaran.get(row.budget_id) ?? []).map((baris) => (
                                <tr key={baris.id}>
                                  <td className="font-mono text-[10px] text-muted2">{baris.account_code} {baris.account_name}</td>
                                  <td className="text-ink">{baris.description}</td>
                                  <td className="num whitespace-nowrap tabular-nums">{formatIDR(Number(baris.planned_amount))}</td>
                                  <td className="num whitespace-nowrap tabular-nums">{formatIDR(Number(baris.actual_total))}</td>
                                  <td>
                                    {canManage ? (
                                      <form action={simpanPetaanBarisProgram} className="flex flex-wrap items-center gap-1.5">
                                        <input type="hidden" name="field_slug" value={field.slug} />
                                        <input type="hidden" name="budget_line_id" value={baris.id} />
                                        <select name="program_id" defaultValue={baris.program_id ?? ""} className="sb-input w-full max-w-[220px] py-1 text-[11px]">
                                          <option value="">Tanpa pemetaan program</option>
                                          {programRows.map((program) => (
                                            <option key={program.id} value={program.id}>{program.title}</option>
                                          ))}
                                        </select>
                                        <button type="submit" className="rounded-[8px] border border-line bg-white px-2 py-1 text-[10.5px] font-semibold text-ink2 hover:bg-paper">Simpan</button>
                                      </form>
                                    ) : (
                                      <span className="text-[11px] text-muted">{baris.program_title ?? "Tanpa pemetaan program"}</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                      {row.note ? <div className="mt-2 text-[10.5px] text-muted">Catatan tautan: {row.note}</div> : null}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-6">
                  <EmptyState
                    title="Belum ada anggaran yang ditautkan"
                    body="Tautkan anggaran organisasi agar anggota bidang dapat melihat rencana, realisasi, dan sisa anggaran di satu tempat."
                  />
                </div>
              )}
            </Card>
          </div>

          {canManage ? (
            <Card className="mt-4">
              <CardHeader title="Tautkan anggaran ke bidang ini" subtitle="Pilih anggaran organisasi yang membiayai kegiatan bidang." action={<Link2 size={16} className="text-muted2" />} />
              {kandidat.length ? (
                <form action={tautkanAnggaranBidang}>
                  <input type="hidden" name="field_slug" value={field.slug} />
                  <div className="divide-y divide-line">
                    {kandidat.map((row) => (
                      <label key={row.budget_id} className="flex cursor-pointer items-start gap-3 px-4 py-2.5 hover:bg-paper">
                        <input type="radio" name="budget_id" value={row.budget_id} required className="mt-1 accent-[var(--sb-primary)]" />
                        <span className="min-w-0">
                          <span className="block text-[12px] font-semibold text-ink">
                            <span className="font-mono text-[10px] text-muted2">{row.budget_code}</span> {row.title}
                          </span>
                          <span className="mt-0.5 block text-[10.5px] text-muted">
                            {`TA ${row.fiscal_year} · ${STATUS_ANGGARAN[row.status] ?? row.status} · ${periodLabel(row.period_start, row.period_end)}`}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="border-t border-line px-4 py-3">
                    <label className="block text-[10.5px] font-semibold uppercase tracking-wide text-muted" htmlFor="field-budget-note">
                      Catatan tautan (opsional)
                    </label>
                    <input
                      id="field-budget-note"
                      name="note"
                      maxLength={500}
                      placeholder="Misalnya: alokasi kegiatan pertanian periode 2026"
                      className="mt-1 w-full rounded-[10px] border border-line bg-white px-3 py-2 text-[12.5px] text-ink"
                    />
                    <button type="submit" className="mt-3 flex w-full items-center justify-center gap-2 rounded-[10px] bg-ink px-4 py-2.5 text-[12.5px] font-semibold text-white hover:opacity-90">
                      <Link2 size={14} /> Tautkan anggaran
                    </button>
                  </div>
                </form>
              ) : (
                <div className="px-4 py-6">
                  <EmptyState title="Semua anggaran sudah ditautkan" body="Tidak ada anggaran organisasi lain yang dapat ditautkan ke bidang ini." />
                </div>
              )}
            </Card>
          ) : (
            <div className="mt-4">
              <Notice tone="info" title="Pengelolaan tautan anggaran">
                Menautkan anggaran dan memetakan baris ke program hanya dapat dilakukan oleh
                koordinator bidang atau pengurus keuangan.
              </Notice>
            </div>
          )}

          <SummaryStrip
            title="Ringkasan anggaran & realisasi"
            subtitle="Realisasi diturunkan dari jurnal yang sudah diposting pada modul Keuangan."
            items={[
              { label: "Program dengan nilai usulan", value: usulanRows.length, note: "Program dengan budget_request", href: "#usulan-program", action: "Buka daftar usulan" },
              { label: "Anggaran ditautkan", value: anggaranRows.length, note: "Rencana " + formatIDR(totalRencana) + " · Realisasi " + formatIDR(totalRealisasi), href: "#anggaran-bidang", action: "Buka anggaran bidang" },
              { label: "Total nilai usulan tercatat", value: formatIDR(totalUsulan), note: "Bukan anggaran disetujui atau saldo dana", href: "#usulan-program", action: "Periksa nilai usulan" },
            ]}
          />
        </>
      )}
    </div>
  );
}
