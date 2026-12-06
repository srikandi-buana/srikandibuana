import Link from "next/link";
import {
  MessagesSquare, Users, Lightbulb, HeartHandshake, Sprout, Layers, Shield,
  Store, GraduationCap, Home, ArrowRight, MessageCircle, BarChart3,
  type LucideIcon,
} from "lucide-react";
import { ForumDiskusiTabs } from "@/components/forum-discussion-tabs";
import { FORUM_KATEGORI_CONTOH, FORUM_STATISTIK_CONTOH } from "@/lib/forum-landing-data";

/**
 * Landing page Forum Srikandi Buana — mengikuti referensi desain (2026-12-06).
 *
 * CATATAN DATA: statistik, jumlah diskusi/anggota kategori, dan nama pada
 * daftar diskusi masih DATA CONTOH dari referensi (src/lib/forum-landing-data.ts),
 * bukan data nyata organisasi. Identitas & kontak footer memakai data sistem.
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

const IKON_STATISTIK: Record<string, LucideIcon> = {
  message: MessageCircle,
  reply: MessagesSquare,
  users: Users,
  chart: BarChart3,
};

export default function ForumLandingPage() {
  return (
    <>
      {/* ===== Hero ===== */}
      <section className="relative isolate overflow-hidden">
        <img
          src="/forum/hero.jpg"
          alt="Anggota komunitas Srikandi Buana memanen buah kopi di kebun"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0c2c14]/92 via-[#0c2c14]/60 to-transparent" aria-hidden />
        <div className="relative mx-auto max-w-[1240px] px-4 pb-14 pt-10 sm:px-6 sm:pb-16 sm:pt-12">
          <nav aria-label="Remah roti" className="flex items-center gap-2 text-[12px] font-semibold text-white/85">
            <Home className="h-3.5 w-3.5" aria-hidden />
            <span aria-hidden>/</span>
            <span className="text-white">Forum</span>
          </nav>
          <h1 className="mt-6 max-w-[560px] text-[38px] font-extrabold leading-[1.12] text-[#f3e2a7] sm:text-[46px]">
            Forum Srikandi Buana
          </h1>
          <p className="mt-3 max-w-[520px] text-[15px] leading-relaxed text-white/90">
            Ruang diskusi, berbagi pengalaman, bertanya, dan saling mendukung antar
            anggota komunitas pertanian wanita di seluruh Indonesia.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/masuk"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-600)] px-5 py-3 text-[13.5px] font-bold text-white shadow-lg hover:bg-[var(--sb-primary-700)]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              Mulai Diskusi
            </Link>
            <Link
              href="#diskusi"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13.5px] font-bold text-[var(--sb-ink-2)] hover:bg-white/90"
            >
              <Users className="h-4 w-4" aria-hidden />
              Jelajahi Diskusi
            </Link>
          </div>
        </div>
      </section>

      {/* ===== 4 kartu fitur ===== */}
      <section className="mx-auto max-w-[1240px] px-4 sm:px-6">
        <div className="-mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FITUR.map((f) => (
            <div key={f.judul} className="flex items-start gap-3.5 rounded-2xl border border-[var(--sb-border)] bg-white p-5 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--sb-primary-100)] text-[var(--sb-primary-700)]">
                <f.icon className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-[14px] font-bold text-[var(--sb-ink)]">{f.judul}</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--sb-muted-2)]">{f.teks}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== Kategori + diskusi + sidebar ===== */}
      <section className="mx-auto max-w-[1240px] px-4 pb-16 pt-12 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[22px] font-extrabold text-[var(--sb-ink)]">Pilih Topik Forum</h2>
          <a href="#diskusi" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--sb-primary-700)] hover:underline">
            Lihat Semua Kategori <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {FORUM_KATEGORI_CONTOH.map((k) => {
            const Ikon = IKON_KATEGORI[k.ikon] ?? Sprout;
            return (
              <article key={k.slug} className="group overflow-hidden rounded-2xl border border-[var(--sb-border)] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="relative h-[112px] overflow-hidden">
                  <img src={k.gambar} alt={`Ilustrasi kategori ${k.nama}`} className="h-full w-full object-cover" />
                  <span className="absolute -bottom-3.5 left-3 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[var(--sb-primary-100)] text-[var(--sb-primary-700)]">
                    <Ikon className="h-4 w-4" aria-hidden />
                  </span>
                </div>
                <div className="px-3.5 pb-4 pt-5">
                  <h3 className="text-[13px] font-bold text-[var(--sb-ink)]">{k.nama}</h3>
                  <p className="mt-1.5 text-[10.5px] text-[var(--sb-muted-2)]">
                    {k.jumlahDiskusi} <span aria-hidden>·</span> {k.jumlahAnggota}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_320px]">
          <ForumDiskusiTabs />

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
                <Link
                  href="/masuk?mode=daftar"
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--sb-primary-500)] px-5 py-3 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-600)]"
                >
                  <Users className="h-4 w-4" aria-hidden />
                  Gabung Forum Sekarang <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--sb-border)] bg-white p-6">
              <h2 className="text-[16px] font-extrabold text-[var(--sb-ink)]">Statistik Forum</h2>
              <div className="mt-4 grid grid-cols-2 gap-4">
                {FORUM_STATISTIK_CONTOH.map((s) => {
                  const Ikon = IKON_STATISTIK[s.ikon] ?? MessageCircle;
                  return (
                    <div key={s.label}>
                      <div className="flex items-center gap-2 text-[var(--sb-primary-700)]">
                        <Ikon className="h-4.5 w-4.5" aria-hidden />
                        <p className="text-[21px] font-extrabold leading-none text-[var(--sb-ink)]">{s.nilai}</p>
                      </div>
                      <p className="mt-1.5 text-[11px] font-semibold text-[var(--sb-muted-2)]">{s.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
