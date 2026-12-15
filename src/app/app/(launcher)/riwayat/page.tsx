import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ScrollText, CalendarCheck2, ClipboardList, HandCoins, IdCard, Users, Newspaper, MessageSquare, MessagesSquare, Heart } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { loadMemberAreaData } from "@/lib/member-area";
import { loadRiwayatSaya } from "@/lib/member-riwayat";
import { loadAktivitasSaya, loadHubunganSosial, type HubunganSosialItem } from "@/lib/member-aktivitas";
import { Badge, Card, CardHeader, PageHeader, EmptyInline } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Riwayat" };

const STATUS_TASK: Record<string, string> = {
  belum: "Belum dimulai",
  proses: "Sedang dikerjakan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

const STATUS_HADIR: Record<string, string> = {
  hadir: "Hadir",
  izin: "Izin",
  sakit: "Sakit",
  alpa: "Alpa",
  not_marked: "Belum dicatat",
};

const JENIS_SOSIAL: Record<string, string> = {
  postingan: "Menerbitkan topik",
  balasan: "Membalas diskusi",
  apresiasi: "Memberi apresiasi",
  ikuti_pengguna: "Mengikuti akun",
  berhenti_ikuti_pengguna: "Berhenti mengikuti akun",
  ikuti_kategori: "Mengikuti komunitas",
  berhenti_ikuti_kategori: "Berhenti mengikuti komunitas",
  favorit_profil: "Menandai favorit",
  hapus_favorit_profil: "Menghapus favorit",
  lapor_akun: "Melaporkan akun",
};

const STATUS_KEANGGOTAAN: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Nonaktif",
  left: "Tidak lagi menjadi anggota",
  archived: "Arsip",
};

const KATEGORI = [
  { id: "organisasi", label: "Organisasi" },
  { id: "agenda", label: "Agenda & kehadiran" },
  { id: "penugasan", label: "Penugasan" },
  { id: "kontribusi", label: "Kontribusi" },
  { id: "sosial", label: "Sosial" },
  { id: "linimasa", label: "Linimasa sosial" },
  { id: "akun", label: "Akun" },
] as const;

function DaftarSosial({ items, label }: { items: HubunganSosialItem[]; label: string }) {
  return (
    <div>
      <p className="mb-1 px-4 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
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
 * Ruang Riwayat — arsip kronologis rekam jejak pengguna. Seluruh data berasal
 * dari transaksi organisasi yang sah dan bersifat baca-saja.
 */
export default async function RiwayatPage() {
  const identity = await requireIdentity();
  let area: Awaited<ReturnType<typeof loadMemberAreaData>> | null = null;
  let riwayat: Awaited<ReturnType<typeof loadRiwayatSaya>> | null = null;
  try {
    area = await loadMemberAreaData(identity);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-riwayat] Member area unavailable", errorType);
  }
  try {
    riwayat = await loadRiwayatSaya(identity.userId, identity.organizationId);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-riwayat] Archive unavailable", errorType);
  }
  let aktivitas: Awaited<ReturnType<typeof loadAktivitasSaya>> | null = null;
  try {
    aktivitas = await loadAktivitasSaya(identity.userId);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-riwayat] Linimasa unavailable", errorType);
  }
  let sosial: Awaited<ReturnType<typeof loadHubunganSosial>> | null = null;
  try {
    sosial = await loadHubunganSosial(identity.userId);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-riwayat] Hubungan sosial unavailable", errorType);
  }
  const topikLinimasa = aktivitas?.topik ?? [];
  const kabar = topikLinimasa.filter((item) => item.jenis === "status");
  const forumTopik = topikLinimasa.filter((item) => item.jenis !== "status");
  const balasanLinimasa = aktivitas?.balasan ?? [];

  const tasks = [...(area?.tasks ?? [])].sort((a, b) => (b.dueDate ?? "").localeCompare(a.dueDate ?? ""));
  const trainings = (area?.trainings ?? []).filter((item) => item.attendanceStatus && item.attendanceStatus !== "not_marked");
  const kehadiran = area?.attendance ?? null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Ruang pribadi"
        title="Riwayat"
        description="Arsip rekam jejak kegiatan dan perubahan Anda — kronologis, terkategori, dan baca-saja."
      />

      <nav aria-label="Kategori riwayat" className="mb-5 flex flex-wrap gap-1.5">
        {KATEGORI.map((kategori) => (
          <a
            key={kategori.id}
            href={`#${kategori.id}`}
            className="min-h-[34px] rounded-full border border-line bg-white px-3.5 py-1.5 text-[11.5px] font-semibold text-ink2 hover:border-primary-300"
          >
            {kategori.label}
          </a>
        ))}
      </nav>

      <section id="organisasi" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat organisasi"
            subtitle="Keanggotaan dan keterlibatan Anda dalam organisasi"
            action={<IdCard size={14} className="text-muted2" />}
          />
          {riwayat?.keanggotaan.length ? (
            <ul className="divide-y divide-line">
              {riwayat.keanggotaan.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-ink">
                      {item.nomor ?? "Keanggotaan"}{item.jabatan ? ` · ${item.jabatan}` : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {item.mulai ? `Mulai ${formatDateID(item.mulai)}` : "Tanggal mulai belum tercatat"}
                      {item.sampai ? ` · sampai ${formatDateID(item.sampai)}` : ""}
                    </p>
                  </div>
                  <Badge tone={item.status === "active" ? "success" : "neutral"}>
                    {STATUS_KEANGGOTAAN[item.status] ?? item.status}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyInline>Belum ada riwayat keanggotaan yang tercatat.</EmptyInline>
          )}
        </Card>
      </section>

      <section id="agenda" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat agenda & kehadiran"
            subtitle={
              kehadiran && kehadiran.marked > 0
                ? `Kehadiran tercatat: ${kehadiran.attended} hadir dari ${kehadiran.marked} sesi`
                : "Catatan kehadiran dari kegiatan dan pelatihan"
            }
            action={<CalendarCheck2 size={14} className="text-muted2" />}
          />
          {trainings.length ? (
            <ul className="divide-y divide-line">
              {trainings.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatDateID(item.date)}
                      {item.location ? ` · ${item.location}` : ""}
                      {item.trainer ? ` · ${item.trainer}` : ""}
                    </p>
                  </div>
                  <Badge tone={item.attendanceStatus === "hadir" ? "success" : item.attendanceStatus === "alpa" ? "danger" : "neutral"}>
                    {STATUS_HADIR[item.attendanceStatus ?? "not_marked"]}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyInline>Belum ada catatan kehadiran yang tercatat.</EmptyInline>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted2">
            Data kehadiran berasal dari transaksi organisasi dan tidak dapat diubah dari halaman ini.
            Rincian agenda tersedia di{" "}
            <Link href="/app/agenda" className="font-semibold text-primary-700 underline">Agenda</Link>.
          </div>
        </Card>
      </section>

      <section id="penugasan" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat penugasan"
            subtitle="Tugas yang diberikan kepada Anda beserta penyelesaiannya"
            action={<ClipboardList size={14} className="text-muted2" />}
          />
          {tasks.length ? (
            <ul className="divide-y divide-line">
              {tasks.map((task) => (
                <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-ink">{task.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {task.referenceNo}
                      {task.dueDate ? ` · tenggat ${formatDateID(task.dueDate)}` : ""}
                    </p>
                  </div>
                  <Badge tone={task.status === "selesai" ? "success" : task.status === "dibatalkan" ? "neutral" : "warning"}>
                    {STATUS_TASK[task.status] ?? task.status}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyInline>Belum ada penugasan yang tercatat.</EmptyInline>
          )}
        </Card>
      </section>

      <section id="kontribusi" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat kontribusi"
            subtitle="Catatan kontribusi dan kegiatan sosial yang tercatat pada jurnal organisasi"
            action={<HandCoins size={14} className="text-muted2" />}
          />
          {riwayat?.kontribusi.length ? (
            <>
              <ul className="divide-y divide-line">
                {riwayat.kontribusi.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <p className="text-[12.5px] font-semibold text-ink">{item.deskripsi}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatDateID(item.tanggal)}
                        {item.referensi ? ` · ${item.referensi}` : ""}
                      </p>
                    </div>
                    <span className="text-[12px] font-semibold text-ink">
                      Rp {Number(item.nominal).toLocaleString("id-ID")}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-4 py-2.5 text-[11px] text-muted2">
                Total tercatat: <strong className="text-ink">Rp {Number(riwayat.kontribusiTotal).toLocaleString("id-ID")}</strong>
              </div>
            </>
          ) : (
            <EmptyInline>Belum ada kontribusi yang tercatat.</EmptyInline>
          )}
        </Card>
      </section>

      <section id="sosial" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat sosial"
            subtitle="Postingan, interaksi, dan perubahan hubungan sosial — kronologis terbaru"
            action={<Users size={14} className="text-muted2" />}
          />
          {riwayat?.sosial.length ? (
            <ul className="divide-y divide-line">
              {riwayat.sosial.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold text-ink">
                      {JENIS_SOSIAL[item.jenis] ?? item.jenis}
                      {item.judul ? ` — ${item.judul}` : ""}
                    </p>
                    <p className="text-[11px] text-muted">{item.waktu ? `${item.waktu} WIB` : ""}</p>
                  </div>
                  {item.sub ? <p className="mt-0.5 text-[11px] text-muted2">{item.sub}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyInline>Belum ada riwayat sosial yang tercatat.</EmptyInline>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted2">
            Perubahan hubungan sosial (ikuti, favorit, lapor) tercatat sejak fitur ini tersedia —
            peristiwa lebih dahulu tidak dapat direkonstruksi. Riwayat bersifat hanya-tambah dan
            tidak dapat diubah dari halaman ini.
          </div>
        </Card>
      </section>

      <section id="linimasa" className="mb-5 scroll-mt-24">
        <div className="space-y-4">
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

          <Card>
            <CardHeader
              title="Komentar saya"
              subtitle="Balasan terakhir yang Anda tulis"
              action={<MessagesSquare size={14} className="text-muted2" />}
            />
            {balasanLinimasa.length ? (
              <ul className="divide-y divide-line">
                {balasanLinimasa.map((item) => (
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

          <Card>
            <CardHeader
              title="Apresiasi"
              subtitle="Pengakuan dari dan untuk sesama anggota"
              action={<Heart size={14} className="text-muted2" />}
            />
            <div className="flex items-center justify-between gap-3 px-4 py-4">
              <div>
                <p className="text-[13px] font-semibold text-ink">
                  {aktivitas?.sukaDiterima ?? 0} apresiasi diterima
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {aktivitas?.sukaDiberi ?? 0} apresiasi Anda berikan kepada sesama
                </p>
              </div>
              <Link href="/forum" className="sb-btn sb-btn-outline min-h-9 text-[12px]">Buka Forum</Link>
            </div>
          </Card>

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
        </div>
      </section>

      <section id="akun" className="mb-5 scroll-mt-24">
        <Card>
          <CardHeader
            title="Riwayat akun"
            subtitle="Perubahan data akun dan profil yang Anda lakukan — hanya terlihat oleh Anda"
            action={<ShieldCheck size={14} className="text-muted2" />}
          />
          {riwayat?.akun.length ? (
            <ul className="divide-y divide-line">
              {riwayat.akun.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold text-ink">{item.aksi}</p>
                    <p className="text-[11px] text-muted">{item.waktu}</p>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted2">
                    {item.entitas}
                    {item.ringkasan ? ` · ${item.ringkasan}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyInline>Belum ada perubahan akun yang tercatat.</EmptyInline>
          )}
        </Card>
      </section>

      <div className="flex items-start gap-2 rounded-sb-sm border border-[var(--sb-info)]/25 bg-[var(--sb-info-bg)] px-3.5 py-3 text-[11.5px] leading-relaxed text-[var(--sb-info)]">
        <ScrollText size={14} className="mt-0.5 shrink-0" />
        <p>
          Riwayat administratif tidak dapat dihapus atau dimanipulasi seperti postingan. Data
          kehadiran, persetujuan, penugasan, dan pengesahan bersumber dari transaksi organisasi
          yang sah. Riwayat sosial tersedia pada bagian Sosial di atas, kabar dan interaksi
          terkini pada bagian Linimasa sosial; pantauan pesan dan tugas ada di{" "}
          <Link href="/app/aktivitas" className="font-semibold underline">Aktivitas</Link>.
        </p>
      </div>
    </div>
  );
}
