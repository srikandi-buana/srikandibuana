import { Avatar, Badge, Card, StatCard, SectionTitle, Tabs } from "@/components/ui";
import {
  MessagesSquare, Users, Lightbulb, HeartHandshake, Sprout, Layers, Shield,
  Store, GraduationCap, Home, ArrowRight, MessageCircle, Eye, BarChart3,
  type LucideIcon,
} from "lucide-react";
import { getForumLandingData, type ForumTabKey } from "@/lib/community-forum";

/**
 * Landing page Forum Srikandi Buana — konten mengikuti referensi desain
 * (2026-12-06), UI dari komponen & API yang SAMA dengan situs utama.
 *
 * DATA: statistik, kategori, dan daftar diskusi kini data NYATA dari skema
 * `komunitas` (migrasi 0067) — menggantikan data contoh. Belum ada diskusi
 * = tampil apa adanya (jujur), bukan angka ilustrasi.
 */

const FITUR = [
  { icon: MessagesSquare, judul: "Diskusi Terbuka", teks: "Tanya, jawab, dan berbagi solusi." },
  { icon: Users, judul: "Komunitas Aktif", teks: "Terhubung dengan sesama Srikandi." },
  { icon: Lightbulb, judul: "Berbagi Pengetahuan", teks: "Tips, praktik baik, dan pengalaman nyata." },
  { icon: HeartHandshake, judul: "Dukungan Anggota", teks: "Saling membantu demi pertanian berkelanjutan." },
];

const IKON_KATEGORI: Record<string, LucideIcon> = {
  sprout: Sprout,
  layers: Layers,
  shield: Shield,
  store: Store,
  graduation: GraduationCap,
};

const TAB_DISKUSI: { key: ForumTabKey; label: string; href: string }[] = [
  { key: "terbaru", label: "Terbaru", href: "/forum?tab=terbaru#diskusi" },
  { key: "terpopuler", label: "Terpopuler", href: "/forum?tab=terpopuler#diskusi" },
  { key: "belum", label: "Belum Terjawab", href: "/forum?tab=belum#diskusi" },
];

export const dynamic = "force-dynamic";

export default async function ForumLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const tab: ForumTabKey =
    params.tab === "terpopuler" || params.tab === "belum" ? params.tab : "terbaru";
  const data = await getForumLandingData(tab);

  return (
    <>
      {/* ===== Hero (referensi desain) ===== */}
      <section className="relative isolate overflow-hidden">
        <img
          src="/forum/hero.jpg"
          alt="Anggota komunitas Srikandi Buana memanen buah kopi di kebun"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0c2c14]/92 via-[#0c2c14]/60 to-transparent" aria-hidden />
        <div className="sb-shell relative py-12 sm:py-14">
          <nav aria-label="Remah roti" className="flex items-center gap-2 text-[12px] font-semibold text-white/85">
            <Home className="h-3.5 w-3.5" aria-hidden />
            <span aria-hidden>/</span>
            <span className="text-white">Forum</span>
          </nav>
          <h1 className="mt-6 max-w-[560px] font-display text-[38px] font-extrabold leading-[1.12] text-[#f3e2a7] sm:text-[46px]">
            Forum Srikandi Buana
          </h1>
          <p className="mt-3 max-w-[520px] text-[15px] leading-relaxed text-white/90">
            Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar
            anggota komunitas pertanian wanita di seluruh Indonesia.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="/forum/tulis"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-600)] px-5 py-3 text-[13.5px] font-bold text-white shadow-lg hover:bg-[var(--sb-primary-700)]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              Mulai Diskusi
            </a>
            <a
              href="#diskusi"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13.5px] font-bold text-[var(--sb-ink-2)] hover:bg-white/90"
            >
              <Users className="h-4 w-4" aria-hidden />
              Jelajahi Diskusi
            </a>
          </div>
        </div>
      </section>

      {/* ===== Sisa konten dalam wadah situs ===== */}
      <div className="sb-shell pb-16">
        {/* 4 kartu fitur */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FITUR.map((f) => (
            <Card key={f.judul} className="p-5">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700">
                  <f.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h2 className="text-[14px] font-bold text-ink">{f.judul}</h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{f.teks}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Kategori (data nyata) */}
        <div className="mt-12">
          <SectionTitle
            action={
              <a href="#diskusi" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700 hover:underline">
                Lihat Semua Kategori <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            }
          >
            Pilih Topik Forum
          </SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {data.kategori.map((k) => {
              const Ikon = IKON_KATEGORI[k.ikon] ?? Sprout;
              return (
                <article key={k.slug} className="sb-card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-[var(--sb-shadow-lg)]">
                  <div className="relative h-[112px] overflow-hidden">
                    <img src={`/forum/kategori-${k.slug.split("-")[0]}.jpg`} alt={`Ilustrasi kategori ${k.nama}`} className="h-full w-full object-cover" />
                    <span className="absolute -bottom-3.5 left-3 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-primary-100 text-primary-700">
                      <Ikon className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  <div className="px-3.5 pb-4 pt-5">
                    <h3 className="text-[13px] font-bold text-ink">{k.nama}</h3>
                    <p className="mt-1.5 text-[10.5px] text-muted">
                      {k.jumlahTopik} diskusi
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Diskusi (data nyata) + sidebar */}
        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_320px]">
          <section id="diskusi" aria-labelledby="diskusi-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="diskusi-heading" className="font-display text-[19px] font-semibold text-ink">
                Diskusi Terbaru
              </h2>
            </div>
            <div className="mt-2">
              <Tabs tabs={TAB_DISKUSI} active={tab} />
            </div>
            {data.topik.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[var(--sb-border)] bg-white px-6 py-12 text-center">
                <MessagesSquare className="mx-auto h-9 w-9 text-primary-300" aria-hidden />
                <p className="mt-3 text-[15px] font-bold text-ink">Belum ada diskusi</p>
                <p className="mt-1 text-[12.5px] text-muted">
                  Jadilah yang pertama memulai percakapan di komunitas.
                </p>
                <a
                  href="/forum/tulis"
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-800)]"
                >
                  Mulai Diskusi <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[var(--sb-border)] overflow-hidden rounded-2xl border border-[var(--sb-border)] bg-white">
                {data.topik.map((t) => (
                  <article key={t.slug} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
                    <Avatar name={t.penulis} size={36} />
                    <div className="min-w-[200px] flex-1">
                      <h3 className="text-[14px] font-bold leading-snug text-ink">
                        <a href={`/forum/topik/${t.slug}`} className="hover:text-primary-700 hover:underline">{t.judul}</a>
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                        {t.penulis} <span aria-hidden>·</span>
                        <Badge>{t.kategori}</Badge>
                        <span aria-hidden>·</span> {t.waktu}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[11.5px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        <b className="text-ink">{t.balasan}</b> Balasan
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Eye className="h-3.5 w-3.5" aria-hidden />
                        <b className="text-ink">{t.dilihat}</b> Dilihat
                      </span>
                    </div>
                    {t.penulisTerakhir ? (
                      <div className="flex items-center gap-2 border-l border-[var(--sb-border)] pl-4">
                        <Avatar name={t.penulisTerakhir} size={28} />
                        <div className="leading-tight">
                          <p className="text-[11px] font-semibold text-ink">{t.penulisTerakhir}</p>
                          <p className="text-[10.5px] text-muted">{t.aktivitasTerakhir}</p>
                        </div>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Sidebar */}
          <aside className="space-y-6">
            <div className="relative isolate overflow-hidden rounded-2xl">
              <img src="/forum/gabung.jpg" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0c2c14]/85 via-[#0c2c14]/75 to-[#0c2c14]/90" aria-hidden />
              <div className="relative p-6">
                <h2 className="text-[19px] font-extrabold leading-snug text-white">
                  Bergabung dengan Komunitas Forum
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-white/85">
                  Jadilah bagian dari komunitas Srikandi Buana, berdiskusi, berbagi ilmu, dan tumbuh bersama.
                </p>
                <a
                  href="/masuk?mode=daftar"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--sb-primary-500)] px-5 py-3 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-600)]"
                >
                  <Users className="h-4 w-4" aria-hidden />
                  Gabung Forum Sekarang <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </div>
            </div>

            <div>
              <h2 className="mb-3 font-display text-[16px] font-semibold text-ink">Statistik Forum</h2>
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Total Diskusi" value={data.statistik.totalTopik} tone="success" icon={<MessageCircle className="h-4.5 w-4.5" aria-hidden />} />
                <StatCard label="Total Balasan" value={data.statistik.totalBalasan} tone="info" icon={<MessagesSquare className="h-4.5 w-4.5" aria-hidden />} />
                <StatCard label="Anggota Aktif" value={data.statistik.totalAnggota} tone="warning" icon={<Users className="h-4.5 w-4.5" aria-hidden />} />
                <StatCard label="Topik Kategori" value={data.statistik.totalKategori} tone="accent" icon={<BarChart3 className="h-4.5 w-4.5" aria-hidden />} />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
