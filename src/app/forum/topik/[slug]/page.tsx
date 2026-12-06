import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Eye } from "lucide-react";
import { Avatar, Badge } from "@/components/ui";
import { getCurrentForumUser, getTopikDetail } from "@/lib/community-forum";
import { ForumBalasanForm } from "@/components/forum-balasan-form";

export const dynamic = "force-dynamic";

/**
 * Halaman detail topik forum + daftar balasan (data nyata skema `komunitas`).
 */
export default async function ForumTopikPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const topik = await getTopikDetail(slug);
  if (!topik) {
    notFound();
  }
  const user = await getCurrentForumUser();

  return (
    <div className="sb-shell py-10">
      <Link href="/forum" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Kembali ke Forum
      </Link>

      <article className="mt-4 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-6 sm:px-7">
        <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
          <Badge>{topik.kategori}</Badge>
          <span aria-hidden>·</span> {topik.waktu}
        </p>
        <h1 className="mt-2.5 font-display text-[24px] font-extrabold leading-snug text-ink">{topik.judul}</h1>
        <div className="mt-3 flex items-center gap-2.5">
          <Avatar name={topik.penulis} size={34} />
          <div className="leading-tight">
            <p className="text-[12.5px] font-bold text-ink">{topik.penulis}</p>
            <p className="flex items-center gap-3 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" aria-hidden /> {topik.dilihat} dilihat</span>
              <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" aria-hidden /> {topik.balasan.length} balasan</span>
            </p>
          </div>
        </div>
        <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-[var(--sb-ink-2)]">{topik.isi}</p>
      </article>

      <section aria-label="Balasan" className="mt-6 space-y-3">
        <h2 className="font-display text-[17px] font-semibold text-ink">{topik.balasan.length} Balasan</h2>
        {topik.balasan.length === 0 ? (
          <p className="rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-8 text-center text-[12.5px] text-muted">
            Belum ada balasan — jadilah yang pertama menjawab.
          </p>
        ) : (
          topik.balasan.map((b, i) => (
            <article key={i} className="flex gap-3 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-4">
              <Avatar name={b.penulis} size={32} />
              <div>
                <p className="text-[12px] font-bold text-ink">
                  {b.penulis} <span className="font-normal text-muted">· {b.waktu}</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--sb-ink-2)]">{b.isi}</p>
              </div>
            </article>
          ))
        )}
      </section>

      <section aria-label="Tulis balasan" className="mt-8 max-w-[640px]">
        <h2 className="font-display text-[17px] font-semibold text-ink">Tulis Balasan</h2>
        {user ? (
          <div className="mt-3">
            <ForumBalasanForm topikSlug={topik.slug} />
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-4 text-[12.5px] text-muted">
            <Link href="/masuk" className="font-bold text-primary-700 hover:underline">Masuk</Link>{" "}
            untuk membalas diskusi. Belum bergabung?{" "}
            <Link href="/masuk?mode=daftar" className="font-bold text-primary-700 hover:underline">Daftar sebagai Kontributor</Link>.
          </p>
        )}
      </section>
    </div>
  );
}
