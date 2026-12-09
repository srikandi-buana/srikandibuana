import type { Metadata } from "next";
import Link from "next/link";
import {
  MessagesSquare, PencilLine, Megaphone, MessageCircle, Eye,
} from "lucide-react";
import { getForumLandingData, type ForumTabKey } from "@/lib/community-forum";
import { Avatar, Badge, Card, EmptyState, Notice, PageHeader, SectionTitle, StatCard, Tabs } from "@/components/ui";

/**
 * Forum Srikandi Buana — RUANG PERCAKAPAN (docs/ARSITEKTUR-KOMUNITAS.md §7).
 * Mengikuti tata letak & komponen sistem situs utama (ui.tsx, sb-shell, sb-btn)
 * seperti halaman publik lain; data nyata dari skema `komunitas` (migrasi 0067).
 * Pengumuman & agenda resmi ada di Halaman Komunitas (/komunitas).
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forum Diskusi",
  description:
    "Ruang percakapan Komunitas & Forum Srikandi Buana — tanya, berbagi pengalaman, dan temukan jawaban bersama Kontributor lain.",
};

const TAB_DISKUSI: { key: ForumTabKey; label: string; href: string }[] = [
  { key: "terbaru", label: "Terbaru", href: "/forum" },
  { key: "terpopuler", label: "Terpopuler", href: "/forum?tab=terpopuler" },
  { key: "belum", label: "Belum dijawab", href: "/forum?tab=belum" },
];

export default async function ForumPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const tab: ForumTabKey =
    params.tab === "terpopuler" || params.tab === "belum" ? params.tab : "terbaru";
  const data = await getForumLandingData(tab);

  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Komunitas"
        title="Forum diskusi"
        description="Ruang percakapan Srikandi Buana — tanya, berbagi pengalaman, dan temukan jawaban bersama Kontributor lain."
        actions={
          <>
            <Link href="/forum/tulis" className="sb-btn sb-btn-primary">
              <PencilLine size={14} aria-hidden /> Tulis topik
            </Link>
            <Link href="/komunitas" className="sb-btn sb-btn-outline">
              <Megaphone size={14} aria-hidden /> Pengumuman &amp; agenda
            </Link>
          </>
        }
      />

      <SectionTitle>Forum dalam angka</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Topik" value={data.statistik.totalTopik} tone="info" icon={<MessagesSquare size={17} aria-hidden />} />
        <StatCard label="Balasan" value={data.statistik.totalBalasan} tone="success" icon={<MessageCircle size={17} aria-hidden />} />
        <StatCard label="Kategori" value={data.statistik.totalKategori} tone="accent" icon={<Megaphone size={17} aria-hidden />} />
      </div>

      <Card className="mt-6">
        <Tabs tabs={TAB_DISKUSI} active={tab} />

        <div className="flex flex-wrap items-center gap-2 px-1 pb-3 pt-4">
          <span className="sb-label">Kategori</span>
          {data.kategori.map((k) => (
            <Badge key={k.slug}>{k.nama}</Badge>
          ))}
        </div>

        {data.topik.length === 0 ? (
          <div className="pb-4">
            <EmptyState
              icon={<MessagesSquare size={24} />}
              title={tab === "belum" ? "Semua topik sudah terjawab" : "Belum ada topik"}
              body={
                tab === "belum"
                  ? "Tidak ada topik yang menunggu jawaban saat ini."
                  : "Jadilah yang pertama memulai percakapan di forum komunitas."
              }
              action={tab === "belum" ? undefined : { href: "/forum/tulis", label: "Tulis topik pertama" }}
            />
          </div>
        ) : (
          <ul className="divide-y divide-[var(--sb-border)] pb-2">
            {data.topik.map((t) => (
              <li key={t.slug} className="flex flex-wrap items-center gap-3 px-1 py-3.5">
                <Avatar name={t.penulis} size={36} />
                <div className="min-w-[200px] flex-1">
                  <h3 className="text-[14px] font-bold leading-snug text-ink">
                    <Link href={`/forum/topik/${t.slug}`} className="hover:text-primary-700 hover:underline">
                      {t.judul}
                    </Link>
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                    {t.penulis} <span aria-hidden>·</span>
                    <Badge>{t.kategori}</Badge>
                    <span aria-hidden>·</span> {t.waktu}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11.5px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <MessageCircle size={13} aria-hidden />
                    <b className="text-ink">{t.balasan}</b> Balasan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Eye size={13} aria-hidden />
                    <b className="text-ink">{t.dilihat}</b> Dilihat
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-4">
        <Notice tone="info">
          Pengumuman resmi dan agenda kegiatan komunitas ada di{" "}
          <Link href="/komunitas" className="font-semibold underline underline-offset-2">
            Halaman Komunitas
          </Link>
          . Forum adalah ruang percakapannya.
        </Notice>
      </div>
    </div>
  );
}
