import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, type AppIdentity } from "@/lib/identity";
import { createFinancePeriod, closeFinancePeriod, reopenFinancePeriod } from "@/app/actions/finance";

interface Period {
  id: string; period_code: string; title: string; date_start: string; date_end: string;
  status: string; created_by: string; closed_by: string | null; close_note: string | null;
  reopen_note: string | null;
}

const messages: Record<string, string> = {
  'period-created': 'Periode berhasil dibuat.', 'period-closed': 'Periode berhasil ditutup.',
  'period-reopened': 'Periode berhasil dibuka kembali.',
  'period-invalid': 'Kode, judul, atau rentang tanggal tidak valid.',
  'period-overlap': 'Tanggal bertumpang tindih dengan periode yang sudah ada.',
  'period-code-exists': 'Kode periode sudah dipakai.',
  'period-first-journals-open': 'Selesaikan atau cakup semua jurnal belum terposting sebelum membuat periode pertama.',
  'period-has-unposted-journals': 'Periode belum dapat ditutup: masih ada jurnal belum terposting.',
};

export async function FinancePeriodControls({ identity, result }: { identity: AppIdentity; result?: string }) {
  let periods: Period[] = [];
  let unavailable = false;
  try {
    const sql = getV9Sql();
    periods = rowsFromResult<Period>(await sql`
      SELECT id::text, period_code, title, to_char(date_start, 'YYYY-MM-DD') AS date_start,
        to_char(date_end, 'YYYY-MM-DD') AS date_end, status, created_by::text,
        closed_by::text, close_note, reopen_note
      FROM v9.finance_periods WHERE organization_id = ${identity.organizationId}
      ORDER BY date_start DESC, id
    `);
  } catch {
    unavailable = true;
    console.error('[finance-periods] source unavailable');
  }
  return <Card className="mb-4">
    <CardHeader title="Periode fiskal & penguncian tanggal" subtitle="Periode tersimpan di server; tanggal jurnal dilindungi pemicu basis data" />
    <div className="space-y-4 p-4">
      {result?.startsWith('period-') ? <Notice tone={['period-created', 'period-closed', 'period-reopened'].includes(result) ? 'success' : 'warning'} title="Hasil perubahan periode">
        {messages[result] ?? 'Perubahan tidak diterapkan. Periksa kewenangan, isian, status terbaru, dan pemisahan petugas; lalu muat ulang.'}
      </Notice> : null}
      {unavailable ? <Notice tone="danger" title="Periode gagal dimuat">Periksa koneksi, migrasi 0034, dan izin basis data. Formulir perubahan dinonaktifkan sampai data tersedia.</Notice> : <>
        <Notice tone="info" title="Aturan periode">
          Sebelum periode pertama dibuat, pembatasan kalender belum berlaku. Setelah ada periode, tanggal jurnal harus berada pada periode terbuka.
          Penutupan memerlukan seluruh jurnal di dalamnya sudah terposting. Penutup harus berbeda dari pembuat; pembuka kembali harus berbeda dari penutup.
          Periode bukan proses otomatis jurnal penutup atau pengesahan laporan tahunan.
        </Notice>
        {can(identity, 'finance:period:write') ? <form action={createFinancePeriod} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Kode periode<input className="sb-input mt-1" name="period_code" required minLength={2} maxLength={40} /></label>
          <label className="text-sm">Judul<input className="sb-input mt-1" name="title" required minLength={3} maxLength={160} /></label>
          <label className="text-sm">Tanggal awal<input className="sb-input mt-1" name="date_start" type="date" required /></label>
          <label className="text-sm">Tanggal akhir<input className="sb-input mt-1" name="date_end" type="date" required /></label>
          <button type="submit" className="sb-btn sb-btn-primary">Buat periode terbuka</button>
        </form> : null}
        {!periods.length ? <p className="text-sm text-muted">Belum ada periode yang dicatat.</p> : <ul className="divide-y divide-line">{periods.map(period => {
          const open = period.status === 'open';
          const separated = open ? period.created_by !== identity.userId : period.closed_by !== identity.userId;
          return <li key={period.id} className="space-y-2 py-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{period.period_code} · {period.title}</h2><Badge tone={open ? 'success' : 'warning'}>{open ? 'Terbuka' : 'Terkunci'}</Badge></div>
            <p className="text-xs text-muted">{period.date_start} — {period.date_end}</p>
            {period.close_note ? <p className="text-xs">Alasan penutupan: {period.close_note}</p> : null}
            {period.reopen_note ? <p className="text-xs">Alasan pembukaan terakhir: {period.reopen_note}</p> : null}
            {can(identity, 'finance:period:close') && separated ? <form action={open ? closeFinancePeriod : reopenFinancePeriod} className="flex flex-wrap gap-2">
              <input type="hidden" name="period_id" value={period.id} />
              <label className="flex-1 text-xs">Alasan {open ? 'penutupan' : 'pembukaan kembali'}<input className="sb-input mt-1" name={open ? 'close_note' : 'reopen_note'} required minLength={3} maxLength={1000} /></label>
              <button type="submit" className="sb-btn sb-btn-outline self-end">{open ? 'Tutup periode' : 'Buka kembali'}</button>
            </form> : can(identity, 'finance:period:close') ? <p className="text-xs text-muted">Tindakan ini memerlukan petugas berwenang yang berbeda.</p> : null}
          </li>;
        })}</ul>}
      </>}
    </div>
  </Card>;
}
