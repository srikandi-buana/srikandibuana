import type { Metadata } from "next";
import Link from "next/link";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Notice,
  PageHeader,
  SummaryStrip,
} from "@/components/ui";
import {
  bookOfficeCost,
  cancelOfficeCost,
  createOfficeCost,
  updateOfficeCost,
} from "@/app/actions/finance-office-costs";
import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { formatDateID, formatIDR } from "@/lib/format";

export const metadata: Metadata = { title: "Biaya Operasional Kantor" };

const KATEGORI_LABEL: Record<string, string> = {
  utilitas: "Listrik, Air & Internet",
  atk: "Alat Tulis & Administrasi",
  sewa: "Sewa & Tempat",
  transport: "Transport & Kunjungan",
  konsumsi: "Konsumsi & Rapat",
  pemeliharaan: "Pemeliharaan & Perbaikan",
  komunikasi: "Komunikasi",
  lainnya: "Lainnya",
};

const RESULT_TONE: Record<string, { tone: "success" | "warning" | "danger" | "info"; text: string }> = {
  "cost-created": { tone: "success", text: "Biaya kantor tercatat sebagai draf. Bukukan untuk membuat jurnal beban." },
  "cost-updated": { tone: "success", text: "Draf biaya kantor diperbarui." },
  "cost-booked": { tone: "success", text: "Biaya kantor dibukukan menjadi jurnal draf. Ajukan persetujuan jurnal seperti biasa." },
  "cost-cancelled": { tone: "info", text: "Biaya kantor dibatalkan dengan alasan yang tercatat." },
  "cost-invalid": { tone: "warning", text: "Data biaya tidak lengkap. Periksa tanggal, kategori, deskripsi, nominal, dan akun." },
  "cost-account-invalid": { tone: "warning", text: "Akun yang dicharge harus akun beban aktif." },
  "cost-paid-from-invalid": { tone: "warning", text: "Sumber pembayaran harus akun aset (kas/bank/e-wallet) aktif." },
  "cost-cancel-invalid": { tone: "warning", text: "Pembatalan membutuhkan alasan minimal 3 karakter." },
  "cost-immutable": { tone: "warning", text: "Entri yang sudah dibukukan/dibatalkan tidak dapat diubah." },
  "cost-blocked": { tone: "danger", text: "Perubahan biaya kantor ditolak oleh kontrol data." },
};

interface CostRow {
  id: string;
  reference_no: string;
  cost_date: string;
  category: string;
  description: string;
  amount: string;
  account_code: string;
  account_name: string;
  paid_code: string;
  paid_name: string;
  vendor_name: string | null;
  note: string | null;
  status: string;
  journal_id: string | null;
  journal_reference_no: string | null;
  journal_status: string | null;
  cancel_note: string | null;
}

interface AccountOption {
  id: string;
  account_code: string;
  account_name: string;
}

interface Summary {
  month_total: string;
  month_count: number;
  unbooked_total: string;
  unbooked_count: number;
  year_total: string;
}

function monthInput(month: string): string {
  return /^\d{4}-\d{2}$/.test(month) ? month : "";
}

function monthLabel(month: string): string {
  if (!month) return "Semua bulan";
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00Z`));
}

export default async function BiayaKantorPage({
  searchParams,
}: {
  searchParams?: Promise<{ bulan?: string; kategori?: string; result?: string }>;
}) {
  const identity = await requireIdentity("finance:read");
  const params = await searchParams;
  const sql = getV9Sql();

  const now = new Date();
  const bulanIni = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const bulan = monthInput(String(params?.bulan ?? "")) || bulanIni;
  const kategori = String(params?.kategori ?? "").trim();
  const kategoriValid = Object.hasOwn(KATEGORI_LABEL, kategori) ? kategori : "";
  const result = String(params?.result ?? "");
  const notice = Object.hasOwn(RESULT_TONE, result) ? RESULT_TONE[result] : null;
  const bolehUbah = can(identity, "finance:journal:write");

  let costs: CostRow[] = [];
  let expenseAccounts: AccountOption[] = [];
  let assetAccounts: AccountOption[] = [];
  let summary: Summary = { month_total: "0", month_count: 0, unbooked_total: "0", unbooked_count: 0, year_total: "0" };
  let unavailable = false;

  try {
    const [costResult, expenseResult, assetResult, summaryResult] = await Promise.all([
      sql`
        SELECT
          cost.id::text AS id,
          cost.reference_no,
          cost.cost_date::text AS cost_date,
          cost.category,
          cost.description,
          cost.amount::text AS amount,
          account.account_code,
          account.account_name,
          paid.account_code AS paid_code,
          paid.account_name AS paid_name,
          cost.vendor_name,
          cost.note,
          cost.status,
          cost.journal_id::text AS journal_id,
          journal.reference_no AS journal_reference_no,
          journal.status AS journal_status,
          cost.cancel_note
        FROM v9.finance_office_costs AS cost
        INNER JOIN v9.finance_accounts AS account
          ON account.id = cost.account_id
         AND account.organization_id = cost.organization_id
        INNER JOIN v9.finance_accounts AS paid
          ON paid.id = cost.paid_from_account_id
         AND paid.organization_id = cost.organization_id
        LEFT JOIN v9.finance_journals AS journal
          ON journal.id = cost.journal_id
         AND journal.organization_id = cost.organization_id
        WHERE cost.organization_id = ${identity.organizationId}
          AND to_char(cost.cost_date, 'YYYY-MM') = ${bulan}
          AND (${kategoriValid} = '' OR cost.category = ${kategoriValid})
        ORDER BY cost.cost_date DESC, cost.created_at DESC
        LIMIT 200
      `,
      sql`
        SELECT account.id::text AS id, account.account_code, account.account_name
        FROM v9.finance_accounts AS account
        WHERE account.organization_id = ${identity.organizationId}
          AND account.account_type = 'beban'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
        ORDER BY account.account_code
        LIMIT 200
      `,
      sql`
        SELECT account.id::text AS id, account.account_code, account.account_name
        FROM v9.finance_accounts AS account
        WHERE account.organization_id = ${identity.organizationId}
          AND account.account_type = 'aset'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
        ORDER BY account.account_code
        LIMIT 200
      `,
      sql`
        SELECT
          COALESCE(sum(cost.amount) FILTER (WHERE to_char(cost.cost_date, 'YYYY-MM') = ${bulan}), 0)::text AS month_total,
          count(*) FILTER (WHERE to_char(cost.cost_date, 'YYYY-MM') = ${bulan})::int AS month_count,
          COALESCE(sum(cost.amount) FILTER (WHERE cost.status = 'draft'), 0)::text AS unbooked_total,
          count(*) FILTER (WHERE cost.status = 'draft')::int AS unbooked_count,
          COALESCE(sum(cost.amount) FILTER (WHERE EXTRACT(YEAR FROM cost.cost_date)::int = ${now.getUTCFullYear()}), 0)::text AS year_total
        FROM v9.finance_office_costs AS cost
        WHERE cost.organization_id = ${identity.organizationId}
      `,
    ]);
    costs = rowsFromResult<CostRow>(costResult);
    expenseAccounts = rowsFromResult<AccountOption>(expenseResult);
    assetAccounts = rowsFromResult<AccountOption>(assetResult);
    summary = rowsFromResult<Summary>(summaryResult)[0] ?? summary;
  } catch (reason) {
    unavailable = true;
    console.warn("[office-costs] register unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Keuangan"
        title="Biaya operasional kantor"
        description="Register beban operasional kantor — catat biaya rutin (utilitas, ATK, sewa, dan lainnya), lalu bukukan menjadi jurnal beban untuk alur persetujuan jurnal yang biasa."
        actions={
          <div className="flex items-center gap-2">
            <Link href="/app/keuangan/jurnal" className="sb-btn sb-btn-outline">Buka jurnal</Link>
            <Badge tone={unavailable ? "warning" : "success"}>{unavailable ? "Sumber data tidak tersedia" : "Terhubung ke buku besar"}</Badge>
          </div>
        }
      />

      {notice ? <div className="mb-4"><Notice tone={notice.tone} title="Pembaruan biaya kantor">{notice.text}</Notice></div> : null}
      {unavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Data biaya kantor belum dapat dimuat">
            Sumber data register atau buku besar sedang tidak tersedia. Nilai biaya disembunyikan sampai koneksi pulih.
          </Notice>
        </div>
      ) : null}

      <form method="get" className="flex flex-wrap items-center gap-2">
        <label htmlFor="bulan" className="text-[11px] font-semibold text-ink2">Periode</label>
        <input
          id="bulan"
          name="bulan"
          type="month"
          defaultValue={bulan}
          className="h-8 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2"
        />
        <label htmlFor="kategori" className="text-[11px] font-semibold text-ink2">Kategori</label>
        <select
          id="kategori"
          name="kategori"
          defaultValue={kategoriValid}
          className="h-8 rounded-lg border border-line bg-white px-2 text-[11px] text-ink2"
        >
          <option value="">Semua kategori</option>
          {Object.entries(KATEGORI_LABEL).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <button type="submit" className="sb-btn sb-btn-primary">Terapkan</button>
        <span className="text-[10px] text-muted">Menampilkan {monthLabel(bulan)}.</span>
      </form>

      <div className="mt-4">
        <SummaryStrip
          title="Ringkasan biaya kantor"
          subtitle={`Periode ${monthLabel(bulan)}${kategoriValid ? ` · ${KATEGORI_LABEL[kategoriValid]}` : ""}.`}
          items={[
            { label: "Total periode", value: formatIDR(Number(summary.month_total)), note: `${summary.month_count} entri`, href: "#register", action: "Buka register" },
            { label: "Belum dibukukan", value: formatIDR(Number(summary.unbooked_total)), note: `${summary.unbooked_count} draf — belum jadi jurnal`, href: "#register", action: "Bukukan draf" },
            { label: "Total tahun berjalan", value: formatIDR(Number(summary.year_total)), note: "Semua kategori, s.d. hari ini", href: "#register", action: "Buka register" },
            { label: "Sumber pembayaran", value: `${assetAccounts.length} akun`, note: "Kas, bank & e-wallet aktif", href: "#form-biaya", action: "Catat biaya" },
          ]}
        />
      </div>

      {bolehUbah ? (
        <div id="form-biaya" className="mt-6">
          <Card>
            <CardHeader title="Catat biaya kantor" subtitle="Entri baru tersimpan sebagai draf — bukukan setelah data diperiksa." />
            <form action={createOfficeCost} className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <label htmlFor="cost_date" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Tanggal</label>
                <input id="cost_date" name="cost_date" type="date" required defaultValue={bulan + "-01"} className="sb-input" />
              </div>
              <div>
                <label htmlFor="category" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Kategori</label>
                <select id="category" name="category" required defaultValue="utilitas" className="sb-input">
                  {Object.entries(KATEGORI_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="description" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Deskripsi</label>
                <input id="description" name="description" required minLength={3} maxLength={180} className="sb-input" placeholder="Contoh: Tagihan listrik kantor bulan Juni" />
              </div>
              <div>
                <label htmlFor="amount" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Nominal (Rp)</label>
                <input id="amount" name="amount" type="number" min="0.01" step="0.01" required className="sb-input text-right tabular-nums" placeholder="0" />
              </div>
              <div>
                <label htmlFor="account_id" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Akun beban</label>
                <select id="account_id" name="account_id" required defaultValue="" className="sb-input">
                  <option value="" disabled>Pilih akun beban</option>
                  {expenseAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="paid_from_account_id" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Dibayar dari</label>
                <select id="paid_from_account_id" name="paid_from_account_id" required defaultValue="" className="sb-input">
                  <option value="" disabled>Pilih kas/bank/e-wallet</option>
                  {assetAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vendor_name" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Vendor (opsional)</label>
                <input id="vendor_name" name="vendor_name" maxLength={160} className="sb-input" placeholder="Nama penyedia" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="note" className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted2">Catatan (opsional)</label>
                <input id="note" name="note" maxLength={500} className="sb-input" placeholder="Nomor kuitansi atau keterangan" />
              </div>
              <div className="flex items-end">
                <button type="submit" className="sb-btn sb-btn-primary w-full">Catat draf</button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      <div id="register" className="mt-6">
        <Card>
          <CardHeader
            title="Register biaya operasional"
            subtitle={`${costs.length} entri pada ${monthLabel(bulan)}. Entri yang sudah dibukukan terkunci dan tercatat pada buku besar sebagai jurnal draf.`}
          />
          {costs.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Belum ada biaya kantor"
                body="Catat biaya operasional kantor pada formulir di atas — tagihan utilitas, ATK, sewa, transport, dan kebutuhan rutin lainnya."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-line text-left text-[10px] uppercase tracking-[0.08em] text-muted">
                    <th className="px-4 py-2 font-semibold">Referensi</th>
                    <th className="px-4 py-2 font-semibold">Tanggal</th>
                    <th className="px-4 py-2 font-semibold">Kategori</th>
                    <th className="px-4 py-2 font-semibold">Deskripsi</th>
                    <th className="px-4 py-2 text-right font-semibold">Nominal</th>
                    <th className="px-4 py-2 font-semibold">Akun beban</th>
                    <th className="px-4 py-2 font-semibold">Dibayar dari</th>
                    <th className="px-4 py-2 font-semibold">Status</th>
                    {bolehUbah ? <th className="px-4 py-2 font-semibold">Aksi</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {costs.map((row) => (
                    <tr key={row.id} className={`border-b border-line/60 last:border-0 ${row.status === "cancelled" ? "opacity-70" : ""}`}>
                      <td className="px-4 py-2 font-mono text-[10px] text-muted2">{row.reference_no}</td>
                      <td className="px-4 py-2 text-ink2">{formatDateID(row.cost_date, "short")}</td>
                      <td className="px-4 py-2 text-ink2">{KATEGORI_LABEL[row.category] ?? row.category}</td>
                      <td className="px-4 py-2">
                        <div className="text-ink2">{row.description}</div>
                        {row.vendor_name ? <div className="text-[10px] text-muted">{row.vendor_name}</div> : null}
                        {row.cancel_note ? <div className="text-[10px] text-[var(--sb-danger)]">Dibatalkan: {row.cancel_note}</div> : null}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-ink2">{formatIDR(Number(row.amount))}</td>
                      <td className="px-4 py-2 font-mono text-[10px] text-muted2">{row.account_code} · {row.account_name}</td>
                      <td className="px-4 py-2 font-mono text-[10px] text-muted2">{row.paid_code} · {row.paid_name}</td>
                      <td className="px-4 py-2">
                        {row.status === "draft" ? <Badge tone="warning">Draf</Badge> : null}
                        {row.status === "booked" ? (
                          <span className="inline-flex flex-wrap items-center gap-1">
                            <Badge tone="success">Dibukukan</Badge>
                            {row.journal_reference_no ? (
                              <span className="font-mono text-[9px] text-muted2">{row.journal_reference_no} · {row.journal_status}</span>
                            ) : null}
                          </span>
                        ) : null}
                        {row.status === "cancelled" ? <Badge tone="danger">Dibatalkan</Badge> : null}
                      </td>
                      {bolehUbah ? (
                        <td className="px-4 py-2">
                          {row.status === "draft" ? (
                            <div className="flex flex-col gap-1.5">
                              <form action={bookOfficeCost} className="flex items-center gap-1">
                                <input type="hidden" name="cost_id" value={row.id} />
                                <button type="submit" className="sb-btn sb-btn-primary !h-7 !px-2 !text-[10px]">Bukukan</button>
                              </form>
                              <details className="rounded-lg border border-line bg-paper">
                                <summary className="cursor-pointer px-2 py-1 text-[10px] font-semibold text-ink2">Ubah / batalkan</summary>
                                <div className="space-y-2 p-2">
                                  <form action={updateOfficeCost} className="space-y-2">
                                    <input type="hidden" name="cost_id" value={row.id} />
                                    <input type="date" name="cost_date" required defaultValue={row.cost_date} className="sb-input !h-7 !text-[10px]" />
                                    <select name="category" required defaultValue={row.category} className="sb-input !h-7 !text-[10px]">
                                      {Object.entries(KATEGORI_LABEL).map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                      ))}
                                    </select>
                                    <input name="description" required minLength={3} maxLength={180} defaultValue={row.description} className="sb-input !h-7 !text-[10px]" />
                                    <input name="amount" type="number" min="0.01" step="0.01" required defaultValue={row.amount} className="sb-input !h-7 !text-right !text-[10px] tabular-nums" />
                                    <select name="account_id" required defaultValue={expenseAccounts.find((a) => a.account_code === row.account_code)?.id ?? ""} className="sb-input !h-7 !text-[10px]">
                                      {expenseAccounts.map((account) => (
                                        <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>
                                      ))}
                                    </select>
                                    <select name="paid_from_account_id" required defaultValue={assetAccounts.find((a) => a.account_code === row.paid_code)?.id ?? ""} className="sb-input !h-7 !text-[10px]">
                                      {assetAccounts.map((account) => (
                                        <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>
                                      ))}
                                    </select>
                                    <input name="vendor_name" maxLength={160} defaultValue={row.vendor_name ?? ""} className="sb-input !h-7 !text-[10px]" placeholder="Vendor" />
                                    <input name="note" maxLength={500} defaultValue={row.note ?? ""} className="sb-input !h-7 !text-[10px]" placeholder="Catatan" />
                                    <button type="submit" className="sb-btn sb-btn-outline !h-7 w-full !px-2 !text-[10px]">Simpan perubahan</button>
                                  </form>
                                  <form action={cancelOfficeCost} className="space-y-2 border-t border-line pt-2">
                                    <input type="hidden" name="cost_id" value={row.id} />
                                    <input name="cancel_note" required minLength={3} maxLength={500} className="sb-input !h-7 !text-[10px]" placeholder="Alasan pembatalan" />
                                    <button type="submit" className="sb-btn sb-btn-outline !h-7 w-full !px-2 !text-[10px]">Batalkan entri</button>
                                  </form>
                                </div>
                              </details>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted">Terkunci</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader title="Kontrol register" />
          <div className="space-y-2 px-4 pb-4 text-[11px] text-muted">
            <p>Setiap entri dimulai sebagai <strong>draf</strong> yang masih dapat diubah atau dibatalkan beralasan. Pembatalan tercatat permanen — entri tidak dapat dihapus.</p>
            <p><strong>Bukukan</strong> membuat jurnal beban draf (debit akun beban, credit kas/bank/e-wallet) dengan sumber <code>office_cost</code>. Jurnal mengikuti alur persetujuan biasa — persetujuan tetap membutuhkan reviewer yang berbeda dari pembuat.</p>
            <p>Entri yang sudah dibukukan terkunci; koreksi dilakukan lewat jurnal pembalik sesuai kebijakan buku besar.</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
