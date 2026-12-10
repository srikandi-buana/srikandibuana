import { RichTextContent } from "@/components/rich-text-content";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Eye, ShieldAlert } from "lucide-react";
import { Avatar, Badge, Notice } from "@/components/ui";
import { urlFotoProfil } from "@/lib/foto-orang";
import {
  getCurrentForumUser, getTopikDetail, peranBolehModerasi,
  JENIS_TOPIK, STATUS_TOPIK,
} from "@/lib/community-forum";
import { getIdentity, can } from "@/lib/session";
import { ForumBalasanForm } from "@/components/forum-balasan-form";
import {
  ForumSukaForm, ForumLaporForm, ForumModerasiForm,
  ForumUbahTopikForm, ForumAksiBalasan,
} from "@/components/forum-aksi";

export const dynamic = "force-dynamic";

/**
 * Detail topik forum tunggal + balasan + aksi (docs/ARSITEKTUR-KOMUNITAS.md §7).
 * Data nyata skema `komunitas` (migrasi 0067 + 0069): sunting/tarik milik
 * sendiri, lapor konten penulis lain, moderasi pengurus, apresiasi.
 */

const NON_AKTIF = new Set(["ditarik", "ditolak", "disembunyikan", "dihapus", "menunggu"]);

export default async function ForumTopikPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getCurrentForumUser();
  const topik = await getTopikDetail(slug, user?.userId ?? null);
  if (!topik) {
    notFound();
  }

  const identity = await getIdentity();
  const bolehModerasi =
    (identity && can(identity, "member:community:moderate")) ||
    peranBolehModerasi(user?.peran ?? null) ||
    false;

  // Konten non-aktif hanya untuk penulis & pengurus; publik tidak melihatnya.
  const pemilik = user?.userId === topik.penulisId;
  if (NON_AKTIF.has(topik.status) && !pemilik && !bolehModerasi) {
    notFound();
  }

  return (
    <div className="sb-shell py-10">
      <Link href="/forum" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Kembali ke Forum
      </Link>

      <article className="mt-4 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-6 sm:px-7">
        <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
          <Badge>{topik.kategori}</Badge>
          <Badge>{JENIS_TOPIK[topik.jenis] ?? topik.jenis}</Badge>
          {NON_AKTIF.has(topik.status) || topik.status === "terkunci" ? (
            <Badge>{STATUS_TOPIK[topik.status] ?? topik.status}</Badge>
          ) : null}
          <span aria-hidden>·</span> {topik.waktu}
        </p>
        <h1 className="mt-2.5 font-display text-[24px] font-extrabold leading-snug text-ink">{topik.judul}</h1>
        <div className="mt-3 flex items-center gap-2.5">
          <Avatar name={topik.penulis} photoSrc={urlFotoProfil(topik.penulisAvatarAssetId)} size={34} />
          <div className="leading-tight">
            <p className="text-[12.5px] font-bold text-ink">{topik.penulis}</p>
            <p className="flex items-center gap-3 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" aria-hidden /> {topik.dilihat} dilihat</span>
              <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" aria-hidden /> {topik.balasan.filter((b) => b.status === "aktif").length} balasan</span>
            </p>
          </div>
        </div>
        <RichTextContent value={topik.isi} className="mt-4" />

        {topik.catatanModerasi ? (
          <div className="mt-4">
            <Notice tone="warning">
              <b>Catatan pengurus:</b> {topik.catatanModerasi}
            </Notice>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ForumSukaForm tipe="topik" targetId={topik.id} topikSlug={topik.slug} jumlah={topik.jumlahSuka} disukai={topik.disukaiSaya} />
          {user && !pemilik ? (
            <ForumLaporForm tipe="topik" targetId={topik.id} topikSlug={topik.slug} />
          ) : null}
        </div>

        {pemilik ? (
          <ForumUbahTopikForm
            topikId={topik.id}
            topikSlug={topik.slug}
            judul={topik.judul}
            isi={topik.isi}
            bisaAjukanUlang={NON_AKTIF.has(topik.status)}
          />
        ) : null}

        {bolehModerasi ? (
          <div className="mt-3">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Panel moderasi
            </p>
            <ForumModerasiForm tipe="topik" targetId={topik.id} topikSlug={topik.slug} />
          </div>
        ) : null}
      </article>

      <section aria-label="Balasan" className="mt-6 space-y-3">
        <h2 className="font-display text-[17px] font-semibold text-ink">
          {topik.balasan.filter((b) => b.status === "aktif").length} Balasan
        </h2>
        {topik.balasan.length === 0 ? (
          <p className="rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-8 text-center text-[12.5px] text-muted">
            Belum ada balasan — jadilah yang pertama menjawab.
          </p>
        ) : (
          topik.balasan.map((b) => {
            const pemilikBalasan = user?.userId === b.penulisId;
            if (NON_AKTIF.has(b.status) && !pemilikBalasan && !bolehModerasi) return null;
            return (
              <article key={b.id} className="flex gap-3 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-4">
                <Avatar name={b.penulis} photoSrc={urlFotoProfil(b.penulisAvatarAssetId)} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-ink">
                    {b.penulis} <span className="font-normal text-muted">· {b.waktu}</span>
                    {b.status !== "aktif" ? (
                      <span className="ml-2 text-[10.5px] font-bold text-muted">
                        ({STATUS_TOPIK[b.status] ?? b.status})
                      </span>
                    ) : null}
                  </p>
                  <RichTextContent value={b.isi} className="mt-1" />
                  {b.catatanModerasi ? (
                    <p className="mt-1.5 rounded-xl border border-[var(--sb-border)] bg-[var(--sb-surface-2)] px-2.5 py-1.5 text-[11px] text-muted">
                      <b>Catatan pengurus:</b> {b.catatanModerasi}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <ForumSukaForm tipe="balasan" targetId={b.id} topikSlug={topik.slug} jumlah={b.jumlahSuka} disukai={b.disukaiSaya} />
                    {user && !pemilikBalasan ? (
                      <ForumLaporForm tipe="balasan" targetId={b.id} topikSlug={topik.slug} />
                    ) : null}
                  </div>
                  {pemilikBalasan ? (
                    <ForumAksiBalasan
                      balasanId={b.id}
                      topikSlug={topik.slug}
                      isi={b.isi}
                      status={b.status}
                      bisaAjukanUlang={NON_AKTIF.has(b.status)}
                    />
                  ) : null}
                  {bolehModerasi ? (
                    <ForumModerasiForm tipe="balasan" targetId={b.id} topikSlug={topik.slug} />
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section aria-label="Tulis balasan" className="mt-8 max-w-[640px]">
        <h2 className="font-display text-[17px] font-semibold text-ink">Tulis Balasan</h2>
        {user ? (
          topik.status === "aktif" || topik.status === "terkunci" ? (
            <div className="mt-3">
              <ForumBalasanForm topikSlug={topik.slug} />
            </div>
          ) : (
            <p className="mt-3 rounded-2xl border border-[var(--sb-border)] bg-white px-5 py-4 text-[12.5px] text-muted">
              Topik ini tidak menerima balasan karena statusnya {STATUS_TOPIK[topik.status] ?? topik.status}.
            </p>
          )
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
