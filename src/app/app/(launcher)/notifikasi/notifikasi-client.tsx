import Link from "next/link";
import { Card, CardHeader, Notice, PageHeader, Badge } from "@/components/ui";
import { NotificationReadButton } from "@/components/notification-read-button";
import type { TaskNotification } from "@/lib/notifications";
import type { PercakapanRingkas, PermintaanPesanItem } from "@/lib/pesan";

interface NotificationShortcut { label: string; href: string }

export function NotifikasiClient({ shortcuts, notifications, unavailable, pesanNotifikasi = [], permintaanNotifikasi = [] }: {
  shortcuts: NotificationShortcut[];
  notifications: TaskNotification[];
  unavailable: boolean;
  pesanNotifikasi?: PercakapanRingkas[];
  permintaanNotifikasi?: PermintaanPesanItem[];
}) {
  return <div className="pb-10">
    <PageHeader eyebrow="Pusat Notifikasi" title="Notifikasi tugas"
      description="Penugasan aktif untuk akun Anda. Status baca disimpan di server; membaca tidak menyelesaikan tugas." />
    <Notice tone="info" title="Cakupan notifikasi">
      Kotak tugas menampilkan maksimal 100 tugas aktif yang dialokasikan kepada Anda dalam organisasi
      dan kewenangan saat ini (tugas selesai/batal tidak ditampilkan). Pemberitahuan pesan tampil pada
      kartu tersendiri di bawah; preferensinya diatur pada Pengaturan → 09. Notifikasi. Notifikasi push
      belum tersedia pada infrastruktur ini.
    </Notice>
    {(pesanNotifikasi.length > 0 || permintaanNotifikasi.length > 0) ? (
      <Card className="mt-4">
        <CardHeader title="Pesan" subtitle="Diderivasi dari data pesan Anda"
          action={<Badge>{pesanNotifikasi.reduce((n, p) => n + p.belumBaca, 0) + permintaanNotifikasi.length} baru</Badge>} />
        <ul className="divide-y divide-line">
          {permintaanNotifikasi.map((p) => (
            <li key={p.id}>
              <Link href="/app/pesan" className="flex items-start gap-3 p-4 hover:bg-paper">
                <Badge tone="warning">Permintaan</Badge>
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-sm font-semibold text-ink">{p.pengirimNama} mengirim permintaan pesan</h2>
                  <p className="mt-1 truncate text-xs text-muted">{p.pratinjau}</p>
                </div>
              </Link>
            </li>
          ))}
          {pesanNotifikasi.map((p) => (
            <li key={p.id}>
              <Link href={`/app/pesan/${p.id}`} className="flex items-start gap-3 p-4 hover:bg-paper">
                <Badge tone="info">{p.belumBaca} baru</Badge>
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-sm font-semibold text-ink">{p.judul ?? p.lawanNama ?? "Percakapan"}</h2>
                  <p className="mt-1 truncate text-xs text-muted">{p.pratinjau}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    ) : null}
    <Card className="mt-4">
      <CardHeader title="Kotak masuk tugas" subtitle="Diperbarui saat halaman dimuat ulang"
        action={!unavailable ? <Badge>{notifications.filter(item => !item.read_at).length} belum dibaca dalam daftar</Badge> : undefined} />
      {unavailable ? <div className="p-4"><Notice tone="danger" title="Notifikasi gagal dimuat">
        Sumber data atau penyimpanan status baca belum tersedia. Muat ulang atau hubungi pengelola; kegagalan ini bukan kotak masuk kosong.
      </Notice></div> : notifications.length ? <ul className="divide-y divide-line">
        {notifications.map(item => <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-2"><Badge tone={item.read_at ? "neutral" : "info"}>{item.read_at ? "Dibaca" : "Baru"}</Badge>
              {item.overdue ? <Badge tone="warning">Lewat tenggat</Badge> : null}</div>
            <h2 className="mt-2 break-words text-sm font-semibold text-ink">{item.title}</h2>
            <p className="mt-1 text-xs text-muted">{item.reference_no} · {item.field_key} · Prioritas {item.priority}</p>
            <p className="mt-1 text-xs text-muted">Tenggat: {item.due_date ?? "Belum ditetapkan"}</p>
          </div>
          {!item.read_at ? <NotificationReadButton taskId={item.id} /> : null}
        </li>)}
      </ul> : <p className="p-5 text-sm text-muted">Tidak ada tugas aktif yang dialokasikan kepada Anda pada lingkup akses ini.</p>}
    </Card>
    <Card className="mt-4"><CardHeader title="Buka modul pekerjaan" />
      <div className="divide-y divide-line">{shortcuts.map(shortcut => <Link key={shortcut.href} href={shortcut.href}
        className="block px-4 py-3 text-sm font-semibold text-primary-700">{shortcut.label} →</Link>)}
        {!shortcuts.length ? <p className="p-4 text-sm text-muted">Gunakan aplikasi sesuai kewenangan pada menu navigasi.</p> : null}
      </div>
    </Card>
  </div>;
}
