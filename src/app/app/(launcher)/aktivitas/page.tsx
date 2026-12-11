import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare, Heart, MessagesSquare, Sparkles, Users, Newspaper } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { loadAktivitasSaya, loadHubunganSosial, type HubunganSosialItem } from "@/lib/member-aktivitas";
import { Badge, Card, CardHeader, PageHeader, EmptyInline } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Aktivitas" };

const FILTERS = [
  ["semua", "Semua"],
  ["kabar", "Postingan"],
  ["diskusi", "Diskusi"],
  ["komentar", "Komentar"],
  ["apresiasi", "Apresiasi"],
  ["sosial", "Hubungan sosial"],
] as const;

function DaftarSosial({ items, label }: { items: HubunganSosialItem[]; label: string }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      {items.length ? (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.userId}>
              {item.personId ? (
                <Link href={`/app/anggota/profil/${item.personId}`} className="block px-4 py-2.5 hover:bg-paper">
                  <p className="text-[12.5px] font-semibold text-ink">{item.nama}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{formatDateID(item.waktu)}</p>
                </Link>
              ) : (
                <div className="px-4 py-2.5">
                  <p className="text-[12.5px] font-semibold text-ink">{item.nama}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{formatDateID(item.waktu)}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-3">
          <EmptyInline>Belum ada catatan.</EmptyInline>
        </div>
      )}
    </div>
  );
}

/**
 * Ruang Aktivitas — pusat interaksi sosial pengguna dengan kategori
 * terstruktur (kabar, diskusi forum, komentar, apresiasi, hubungan sosial),
 * semuanya dari transaksi komunitas yang sebenarnya. Filter bekerja lewat
 * parameter URL (dapat dibagikan). Aktivitas login bukan aktivitas sosial —
 * status personal diatur di Pengaturan; pesan pribadi tersedia di /app/pesan.
 */
export default async function AktivitasPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const { filter: filterRaw } = await searchParams;
  const filter = FILTERS.some(([key]) => key === filterRaw) ? filterRaw! : "semua";
  const tampil = (key: string) => filter === "semua" || filter === key;

  const identity = await requireIdentity();
  let data: Awaited<ReturnType<typeof loadAktivitasSaya>> | null = null;
  let unavailable = false;
  try {
    data = await loadAktivitasSaya(identity.userId);
  } catch (reason) {
    unavailable = true;
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-aktivitas] Source unavailable", errorType);
  }
  let sosial: Awaited<ReturnType<typeof loadHubunganSosial>> | null = null;
  try {
    sosial = await loadHubunganSosial(identity.userId);
  } catch {
    sosial = null;
  }

  const topik = data?.topik ?? [];
  const kabar = topik.filter((item) => item.jenis === "status");
  const forumTopik = topik.filter((item) => item.jenis !== "status");
  const balasan = data?.balasan ?? [];
  const totalInteraksi = topik.length + balasan.length;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Ruang pribadi"
        title="Aktivitas"
        description="Pusat interaksi Anda — kabar, diskusi forum, komentar, apresiasi, dan hubungan sosial, semuanya dari catatan transaksi yang sebenarnya."
      />

      <div className="mb-4 flex flex-wrap gap-1.5" role="navigation" aria-label="Saring aktivitas">
        {FILTERS.map(([key, label]) => (
          <Link
            key={key}
            href={key === "semua" ? "/app/aktivitas" : `/app/aktivitas?filter=${key}`}
            aria-current={filter === key}
            className={`min-h-[34px] rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
              filter === key
                ? "border-primary-600 bg-primary-600 text-white"
                : "border-line bg-white text-ink2 hover:border-primary-300"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["Kabar saya", kabar.length],
          ["Topik forum", forumTopik.length],
          ["Komentar saya", balasan.length],
          ["Apresiasi diterima", data?.sukaDiterima ?? 0],
          ["Pengikut", sosial?.jumlahPengikut ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-white px-4 py-3">
            <p className="text-[11px] text-muted">{label}</p>
            <p className="mt-0.5 font-display text-xl font-semibold text-ink">{value}</p>
          </div>
        ))}
      </div>

      {unavailable ? (
        <Card className="mt-4">
          <p role="alert" className="px-4 py-4 text-[12px] text-muted">
            Data aktivitas belum dapat dimuat. Muat ulang halaman setelah koneksi pulih.
          </p>
        </Card>
      ) : null}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          {tampil("kabar") ? (
            <Card>
              <CardHeader
                title="Kabar saya"
                subtitle="Status/kabar yang Anda bagikan"
                action={<Newspaper size={14} className="text-muted2" />}
              />
              {kabar.length ? (
                <ul className="divide-y divide-line">
                  {kabar.map((item) => (
                    <li key={item.id}>
                      <Link href={`/forum/${item.slug}`} className="block px-4 py-3 hover:bg-paper">
                        <p className="min-w-0 truncate text-[13px] font-semibold text-ink">{item.judul}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          {formatDateID(item.waktu)} · {item.jumlahSuka} apresiasi
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-4">
                  <EmptyInline>Belum ada kabar. Bagikan kabar dari halaman Beranda.</EmptyInline>
                </div>
              )}
            </Card>
          ) : null}

          {tampil("diskusi") ? (
            <Card>
              <CardHeader
                title="Topik forum saya"
                subtitle="Diskusi yang Anda tulis di forum komunitas"
                action={<MessageSquare size={14} className="text-muted2" />}
              />
              {forumTopik.length ? (
                <ul className="divide-y divide-line">
                  {forumTopik.map((item) => (
                    <li key={item.id}>
                      <Link href={`/forum/${item.slug}`} className="block px-4 py-3 hover:bg-paper">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-[13px] font-semibold text-ink">{item.judul}</p>
                          <Badge tone="neutral">{item.kategori}</Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          {formatDateID(item.waktu)} · {item.jumlahBalasan} balasan · {item.jumlahSuka} apresiasi
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-4">
                  <EmptyInline>Belum ada topik. Mulai diskusi di halaman Forum.</EmptyInline>
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          {tampil("komentar") ? (
            <Card>
              <CardHeader
                title="Komentar saya"
                subtitle="Balasan terakhir yang Anda tulis"
                action={<MessagesSquare size={14} className="text-muted2" />}
              />
              {balasan.length ? (
                <ul className="divide-y divide-line">
                  {balasan.map((item) => (
                    <li key={item.id}>
                      <Link href={`/forum/${item.topikSlug}`} className="block px-4 py-3 hover:bg-paper">
                        <p className="text-[11px] text-muted">
                          pada <span className="font-semibold text-ink2">{item.topikJudul}</span> · {formatDateID(item.waktu)}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-ink2">{item.cuplikan}</p>
                        <p className="mt-1 text-[11px] text-muted">{item.jumlahSuka} apresiasi</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-4">
                  <EmptyInline>Belum ada balasan yang tercatat.</EmptyInline>
                </div>
              )}
            </Card>
          ) : null}

          {tampil("apresiasi") ? (
            <Card>
              <CardHeader
                title="Apresiasi"
                subtitle="Pengakuan dari dan untuk sesama anggota"
                action={<Heart size={14} className="text-muted2" />}
              />
              <div className="flex items-center justify-between gap-3 px-4 py-4">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    {data?.sukaDiterima ?? 0} apresiasi diterima
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {data?.sukaDiberi ?? 0} apresiasi Anda berikan kepada sesama
                  </p>
                </div>
                <Link href="/forum" className="sb-btn sb-btn-outline min-h-9 text-[12px]">Buka Forum</Link>
              </div>
            </Card>
          ) : null}

          {tampil("sosial") ? (
            <Card>
              <CardHeader
                title="Hubungan sosial"
                subtitle="Pengikut baru dan akun yang Anda ikuti — data follow yang sebenarnya"
                action={<Users size={14} className="text-muted2" />}
              />
              <DaftarSosial items={sosial?.pengikutBaru ?? []} label="Pengikut baru" />
              <div className="border-t border-line" />
              <DaftarSosial items={sosial?.mengikutiBaru ?? []} label="Mengikuti" />
            </Card>
          ) : null}

          <div className="rounded-sb-sm border border-[var(--sb-info)]/25 bg-[var(--sb-info-bg)] px-3.5 py-3 text-[11.5px] leading-relaxed text-[var(--sb-info)]">
            <div className="mb-0.5 flex items-center gap-1.5 font-semibold">
              <Sparkles size={13} /> Sumber data
            </div>
            {totalInteraksi > 0 ? "Interaksi Anda di atas tercatat langsung dari transaksi komunitas. " : ""}
            Status personal diatur pada Pengaturan &rarr; 01 dan tampil di profil Anda; pesan
            pribadi tersedia di{" "}
            <Link href="/app/pesan" className="font-semibold underline">Pesan</Link>. Arsip
            lengkap ada di{" "}
            <Link href="/app/riwayat" className="font-semibold underline">Riwayat</Link>.
          </div>
        </div>
      </div>
    </div>
  );
}
