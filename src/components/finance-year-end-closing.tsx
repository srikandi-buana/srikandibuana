import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, type AppIdentity } from "@/lib/identity";
import { createFinanceYearEndClosing } from "@/app/actions/finance-closing";

interface TahunRingkas {
  tahun: number;
  belum_posting: number;
  penutupan: number;
  laba_rugi: string;
}

interface Penutupan {
  source_reference: string;
  reference_no: string;
  status: string;
  total_debit: string;
  dibuat_oleh: string;
  disahkan_oleh: string | null;
  disahkan_pada: string | null;
}

const messages: Record<string, string> = {
  'closing-created': 'Jurnal penutup tahunan dibuat sebagai draf. Buka Jurnal & Posting untuk mengajukan, menyetujui, dan memposting — persetujuan (penyetuju berbeda dari pembuat) adalah pengesahan laporan keuangan tahunan.',
  'closing-invalid': 'Tahun buku tidak valid.',
  'closing-exists': 'Tahun buku ini sudah memiliki jurnal penutup.',
  'closing-empty': 'Tidak ada saldo pendapatan/beban yang perlu ditutup untuk tahun ini.',
  'closing-account-missing': 'Akun ekuitas Saldo Dana Operasional (3-1100) belum siap. Lengkapi bagan akun lalu ulangi.',
  'closing-journals-pending': 'Masih ada jurnal belum terposting pada tahun ini. Selesaikan seluruh jurnal sebelum jurnal penutupan dibuat.',
  'closing-period-locked': 'Tanggal 31 Desember tidak berada pada periode terbuka. Buka kembali periode tutup-tahun pada kontrol di atas, lalu ulangi.',
  'closing-blocked': 'Jurnal penutup belum dapat dibuat. Muat ulang lalu coba kembali.',
};

const rupiah = (nilai: string): string => {
  const angka = Number(nilai);
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(angka);
};

export async function FinanceYearEndClosing({ identity, result }: { identity: AppIdentity; result?: string }) {
  let ringkas: TahunRingkas[] = [];
  let penutupan: Penutupan[] = [];
  let unavailable = false;
  try {
    const sql = getV9Sql();
    const aktivitas = rowsFromResult<{ tahun: number; belum_posting: number; penutupan: number }>(await sql`
      SELECT EXTRACT(year FROM journal.journal_date)::int AS tahun,
        count(*) FILTER (WHERE journal.status <> 'posted' AND journal.source_type <> 'closing')::int AS belum_posting,
        count(*) FILTER (WHERE journal.source_type = 'closing')::int AS penutupan
      FROM v9.finance_journals AS journal
      WHERE journal.organization_id = ${identity.organizationId}
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 5
    `);
    const labaRugi = rowsFromResult<{ tahun: number; laba_rugi: string }>(await sql`
      SELECT EXTRACT(year FROM journal.journal_date)::int AS tahun,
        COALESCE(sum(
          CASE WHEN account.account_type = 'pendapatan'
            THEN line.credit - line.debit
            ELSE line.debit - line.credit
          END
        ), 0)::text AS laba_rugi
      FROM v9.finance_journal_lines AS line
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = line.journal_id
        AND journal.organization_id = line.organization_id
      INNER JOIN v9.finance_accounts AS account
        ON account.id = line.account_id
        AND account.organization_id = line.organization_id
      WHERE line.organization_id = ${identity.organizationId}
        AND account.account_type IN ('pendapatan', 'beban')
        AND journal.status = 'posted'
        AND journal.source_type <> 'closing'
      GROUP BY 1
    `);
    const labaRugiMap = new Map(labaRugi.map((row) => [row.tahun, row.laba_rugi]));
    ringkas = aktivitas.map((row) => ({
      tahun: row.tahun,
      belum_posting: row.belum_posting,
      penutupan: row.penutupan,
      laba_rugi: labaRugiMap.get(row.tahun) ?? "0",
    }));
    penutupan = rowsFromResult<Penutupan>(await sql`
      SELECT journal.source_reference, journal.reference_no, journal.status,
        journal.total_debit::text AS total_debit,
        COALESCE(creator_person.full_name, creator.email) AS dibuat_oleh,
        COALESCE(approver_person.full_name, approver.email) AS disahkan_oleh,
        journal.approved_at::text AS disahkan_pada
      FROM v9.finance_journals AS journal
      INNER JOIN v9.user_accounts AS creator
        ON creator.id = journal.created_by
      LEFT JOIN v9.people AS creator_person
        ON creator_person.id = creator.person_id
      LEFT JOIN v9.user_accounts AS approver
        ON approver.id = journal.approved_by
      LEFT JOIN v9.people AS approver_person
        ON approver_person.id = approver.person_id
      WHERE journal.organization_id = ${identity.organizationId}
        AND journal.source_type = 'closing'
      ORDER BY journal.source_reference DESC
    `);
  } catch {
    unavailable = true;
    console.error('[finance-year-end-closing] source unavailable');
  }

  return <Card className="mb-4">
    <CardHeader
      title="Jurnal penutup tahunan & pengesahan laporan"
      subtitle="Saldo pendapatan & beban ditutup ke Saldo Dana Operasional (3-1100) — terpisah dari penguncian periode"
    />
    <div className="space-y-4 p-4">
      {result?.startsWith('closing-') ? <Notice tone={result === 'closing-created' ? 'success' : 'warning'} title="Hasil jurnal penutup tahunan">
        {messages[result] ?? 'Perubahan tidak diterapkan. Periksa kewenangan, isian, dan status terbaru; lalu muat ulang.'}
      </Notice> : null}
      {unavailable ? <Notice tone="danger" title="Data penutupan gagal dimuat">Periksa koneksi, migrasi 0100, dan izin database. Form dinonaktifkan sampai data tersedia.</Notice> : <>
        <Notice tone="info" title="Aturan penutupan tahunan">
          Jurnal penutup dibuat setelah <strong>seluruh jurnal tahun itu terposting</strong>, tepat satu per tahun buku
          (referensi TUTUP-YYYY, tanggal 31 Desember), lalu diajukan dan disetujui seperti jurnal biasa —
          penyetuju harus berbeda dari pembuat. Setelah terposting, tutup periode terakhir untuk mengunci
          saldo awal periode baru. Jurnal posted bersifat permanen; koreksi memakai jurnal pembalik.
        </Notice>
        {!ringkas.length && !penutupan.length ? <p className="text-sm text-muted">Belum ada aktivitas jurnal yang dapat ditutup.</p> : null}
        {ringkas.length ? <ul className="divide-y divide-line">{ringkas.map((tahun) => {
          const siap = tahun.belum_posting === 0 && tahun.penutupan === 0;
          return <li key={tahun.tahun} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">Tahun buku {tahun.tahun}</h2>
              {tahun.penutupan > 0 ? <Badge tone="success">Sudah ditutup</Badge>
                : tahun.belum_posting > 0 ? <Badge tone="warning">{tahun.belum_posting} jurnal belum terposting</Badge>
                : <Badge tone="info">Siap ditutup</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs tabular-nums text-muted">Laba/(rugi) tahun berjalan: <strong className="text-ink">{rupiah(tahun.laba_rugi)}</strong></span>
              {siap && can(identity, 'finance:journal:write') ? <form action={createFinanceYearEndClosing}>
                <input type="hidden" name="fiscal_year" value={String(tahun.tahun)} />
                <button type="submit" className="sb-btn sb-btn-primary !h-8 !px-2.5 text-[10px]">Buat jurnal penutup</button>
              </form> : null}
            </div>
          </li>;
        })}</ul> : null}
        {penutupan.length ? <div>
          <h2 className="text-[12.5px] font-semibold text-ink">Register jurnal penutup</h2>
          <ul className="mt-2 divide-y divide-line">{penutupan.map((item) => <li key={item.source_reference} className="space-y-1 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] text-muted2">{item.source_reference}</span>
              <span className="font-mono text-[10px] text-muted2">{item.reference_no}</span>
              <Badge tone={item.status === 'posted' ? 'success' : item.status === 'rejected' ? 'danger' : 'warning'}>
                {item.status === 'draft' ? 'Draf' : item.status === 'submitted' ? 'Diajukan' : item.status === 'approved' ? 'Disetujui' : item.status === 'posted' ? 'Terposting' : 'Ditolak'}
              </Badge>
              <span className="text-xs tabular-nums text-muted">{rupiah(item.total_debit)}</span>
            </div>
            <p className="text-xs text-muted">Dibuat oleh {item.dibuat_oleh}</p>
            {item.status === 'posted' && item.disahkan_oleh
              ? <p className="text-xs font-semibold text-success">Laporan keuangan {item.source_reference.slice(-4)} disahkan oleh {item.disahkan_oleh} — terposting ke buku besar.</p>
              : <p className="text-xs text-muted">Menyelesaikan alur persetujuan pada Jurnal &amp; Posting.</p>}
          </li>)}</ul>
        </div> : null}
      </>}
    </div>
  </Card>;
}
