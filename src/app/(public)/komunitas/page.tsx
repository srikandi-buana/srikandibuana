import Link from "next/link";
import type { Metadata } from "next";
import {
  MessagesSquare, Megaphone, CalendarDays, Users, ArrowRight, Settings, HeartHandshake,
} from "lucide-react";
import { Card, StatCard, SectionTitle, EmptyState } from "@/components/ui";
import { getKomunitasWadahData } from "@/lib/community-forum";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Komunitas",
  description:
    "Rumah Komunitas Srikandi Buana — wadah keanggotaan, agenda kegiatan, dan pengumuman resmi. Percakapan sehari-hari ada di Forum.",
};

/**
 * Zona WADAH Komunitas (docs/ARSITEKTUR-KOMUNITAS.md §7):
 * SIAPA kita — keanggotaan (Kontributor/KMT-), pengumuman resmi, agenda
 * kegiatan, statistik komunitas. Percakapan (APA yang dibicarakan) ada di
 * zona Forum (/forum) — satu rumah, dua zona, tanpa fungsi yang tumpang tindih.
 *
 * Halaman ini menggantikan forum lama (member_community_*) yang kini menyatu
 * ke /forum — keduanya tidak lagi "fungsi yang sama".
 */
export default async function KomunitasWadahPage() {
  const data = await getKomunitasWadahData();
  const bisaKelola = data.peranSaya === "pengelola" || data.peranSaya === "moderator";

  return (
    <div className="sb-shell py-10">
      {/* Kepala zona wadah */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[620px]">
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-primary-700">
            <HeartHandshake className="h-4 w-4" aria-hidden /> Rumah Komunitas
          </p>
          <h1 className="mt-2.5 font-display text-[32px] font-extrabold leading-tight text-ink">
            Komunitas Srikandi Buana
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
            Wadah keanggotaan, kegiatan, dan pengumuman resmi komunitas. Untuk
            percakapan sehari-hari — tanya jawab dan berbagi pengalaman — silakan
            lanjut ke Forum diskusi.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/forum"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-800)]"
            >
              <MessagesSquare className="h-4 w-4" aria-hidden /> Ke Forum Diskusi <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
            <Link
              href="/masuk?mode=daftar"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--sb-border-strong)] bg-white px-5 py-2.5 text-[13px] font-bold text-ink hover:bg-[var(--sb-surface-2)]"
            >
              <Users className="h-4 w-4" aria-hidden /> Gabung sebagai Kontributor
            </Link>
            {bisaKelola ? (
              <Link
                href="/komunitas/kelola"
                className="inline-flex items-center gap-2 rounded-full border border-primary-300 bg-primary-50 px-5 py-2.5 text-[13px] font-bold text-primary-800 hover:bg-primary-100"
              >
                <Settings className="h-4 w-4" aria-hidden /> Kelola Komunitas
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid w-full max-w-[320px] grid-cols-2 gap-3">
          <StatCard label="Anggota Komunitas" value={data.statistik.totalAnggota} tone="success" icon={<Users className="h-4.5 w-4.5" aria-hidden />} />
          <StatCard label="Topik Diskusi" value={data.statistik.totalTopik} tone="info" icon={<MessagesSquare className="h-4.5 w-4.5" aria-hidden />} />
          <StatCard label="Balasan" value={data.statistik.totalBalasan} tone="warning" icon={<MessagesSquare className="h-4.5 w-4.5" aria-hidden />} />
          <StatCard label="Kategori Forum" value={data.statistik.totalKategori} tone="accent" icon={<CalendarDays className="h-4.5 w-4.5" aria-hidden />} />
        </div>
      </div>

      {/* Pengumuman resmi */}
      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="pengumuman-heading">
          <SectionTitle>Pengumuman Resmi</SectionTitle>
          {data.pengumuman.length === 0 ? (
            <Card className="p-0">
              <EmptyState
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
                  <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-muted">{p.isi}</p>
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
                    <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-muted">{a.deskripsi}</p>
                  ) : null}
                  {a.lokasi ? (
                    <p className="mt-2 text-[12px] font-semibold text-[var(--sb-ink-2)]">Lokasi: {a.lokasi}</p>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
