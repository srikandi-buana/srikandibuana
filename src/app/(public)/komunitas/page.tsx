import { RichTextContent } from "@/components/rich-text-content";
import Link from "next/link";
import type { Metadata } from "next";
import {
  MessagesSquare, Megaphone, CalendarDays, Users, Settings, Shield,
} from "lucide-react";
import { Card, StatCard, SectionTitle, EmptyState, PageHeader, Notice } from "@/components/ui";
import { getCurrentForumUser, getKomunitasWadahData } from "@/lib/community-forum";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Komunitas",
  description:
    "Papan resmi Komunitas & Forum Srikandi Buana — keanggotaan, pengumuman resmi, dan agenda kegiatan. Percakapan sehari-hari ada di Forum.",
};

/**
 * Halaman Komunitas (docs/ARSITEKTUR-KOMUNITAS.md §7):
 * SIAPA kita — keanggotaan (Kontributor/KMT-), pengumuman resmi, agenda
 * kegiatan. Percakapan (APA yang dibicarakan) ada di Forum (/forum) — satu
 * rumah, dua zona, tanpa fungsi yang tumpang tindih.
 */
export default async function KomunitasWadahPage() {
  const [data, user] = await Promise.all([getKomunitasWadahData(), getCurrentForumUser()]);
  const bisaKelola = data.peranSaya === "pengelola" || data.peranSaya === "moderator";

  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Komunitas"
        title="Komunitas Srikandi Buana"
        description="Wadah keanggotaan, kegiatan, dan pengumuman resmi komunitas. Untuk percakapan sehari-hari — tanya jawab dan berbagi pengalaman — silakan lanjut ke Forum."
        actions={
          <>
            <Link href="/forum" className="sb-btn sb-btn-primary">
              <MessagesSquare size={14} aria-hidden /> Ke Forum Diskusi
            </Link>
            {user ? (
              <Link href="/forum/tulis" className="sb-btn sb-btn-outline">
                <Users size={14} aria-hidden /> Tulis Topik
              </Link>
            ) : (
              <Link href="/masuk?mode=daftar" className="sb-btn sb-btn-outline">
                <Users size={14} aria-hidden /> Gabung sebagai Kontributor
              </Link>
            )}
            {bisaKelola ? (
              <Link href="/komunitas/kelola" className="sb-btn sb-btn-ghost">
                <Settings size={14} aria-hidden /> Kelola Komunitas
              </Link>
            ) : null}
          </>
        }
      />

      <SectionTitle>Komunitas dalam angka</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Anggota Komunitas" value={data.statistik.totalAnggota} tone="success" icon={<Users size={17} aria-hidden />} />
        <StatCard label="Moderator" value={data.statistik.totalModerator} tone="info" icon={<Shield size={17} aria-hidden />} />
        <StatCard label="Pengumuman" value={data.statistik.totalPengumuman} tone="warning" icon={<Megaphone size={17} aria-hidden />} />
        <StatCard label="Agenda" value={data.statistik.totalAgenda} tone="accent" icon={<CalendarDays size={17} aria-hidden />} />
      </div>

      {/* Pengumuman resmi */}
      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="pengumuman-heading">
          <SectionTitle>Pengumuman Resmi</SectionTitle>
          {data.pengumuman.length === 0 ? (
            <Card className="p-0">
              <EmptyState
                icon={<Megaphone size={24} />}
                title="Belum ada pengumuman"
                body="Pengumuman resmi dari pengelola komunitas akan tampil di sini."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {data.pengumuman.map((p) => (
                <Card key={p.id} className="p-5">
                  <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-primary-700">
                    <Megaphone className="h-3.5 w-3.5" aria-hidden /> Pengumuman · {p.waktu}
                  </p>
                  <h3 className="mt-2 text-[15px] font-bold text-ink">{p.judul}</h3>
                  <RichTextContent value={p.isi} className="mt-1.5 text-muted" />
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Agenda kegiatan */}
        <section aria-labelledby="agenda-heading">
          <SectionTitle>Agenda Kegiatan</SectionTitle>
          {data.agenda.length === 0 ? (
            <Card className="p-0">
              <EmptyState
                icon={<CalendarDays size={24} />}
                title="Belum ada agenda"
                body="Kegiatan dan pelatihan komunitas akan tampil di sini setelah pengelola mencatatnya."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {data.agenda.map((a) => (
                <Card key={a.id} className="p-5">
                  <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-primary-700">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    {a.mendatang ? "Akan datang" : "Selesai"} · {a.mulai}
                  </p>
                  <h3 className="mt-2 text-[15px] font-bold text-ink">{a.judul}</h3>
                  {a.deskripsi ? (
                    <RichTextContent value={a.deskripsi} className="mt-1.5 text-muted" />
                  ) : null}
                  {a.lokasi ? (
                    <p className="mt-2 text-[12px] font-semibold text-ink2">Lokasi: {a.lokasi}</p>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-8">
        <Notice tone="info">
          Angka topik dan balasan diskusi ada di{" "}
          <Link href="/forum" className="font-semibold underline underline-offset-2">Forum</Link>
          . Data anggota komunitas hanya digunakan untuk keperluan sistem — tidak ditampilkan sebagai daftar publik.
        </Notice>
      </div>
    </div>
  );
}
