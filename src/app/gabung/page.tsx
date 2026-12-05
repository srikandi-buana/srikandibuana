import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { GabungForm } from "@/components/gabung-form";

export const metadata: Metadata = {
  title: "Daftar",
  description: "Daftar Srikandi Buana — satu formulir: buat akun, setujui Syarat & Ketentuan, verifikasi email, lalu otomatis masuk komunitas. Pencatatan komunitas belum menjadikan Anda anggota organisasi.",
};

/**
 * Halaman "Daftar" memakai bahasa visual yang sama dengan halaman masuk: satu
 * layar dengan fotografi organisasi, janji manfaat di kiri, dan kartu
 * formulir putih di kanan — fixed pas di layar dari laptop sampai 4K.
 * Pendaftaran membuat akun terdaftar yang langsung aktif; keanggotaan
 * organisasi diurus lewat alur persetujuan tersendiri.
 */
export default async function GabungPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.membershipInterest) notFound();

  return (
    <div className="relative min-h-dvh bg-[#0b2417]">
      {/* ── Latar: dokumentasi organisasi yang sama dengan halaman masuk,
             dengan scrim hijau tua agar teks dan kartu tetap terbaca. ── */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/hero-dasbor.jpg"
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover object-[68%_40%]"
        decoding="async"
        fetchPriority="high"
      />
      <div
        className="absolute inset-0 bg-[linear-gradient(100deg,rgba(6,29,17,0.96)_0%,rgba(8,35,20,0.9)_34%,rgba(9,38,22,0.66)_58%,rgba(10,42,24,0.38)_100%)]"
        aria-hidden
      />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-[min(2200px,92vw)] flex-col px-4 py-4 sm:px-6 sm:py-6">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Srikandi Buana — kembali ke website"
            className="inline-flex items-center rounded-md transition hover:opacity-85"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wordmark-on-dark.png"
              alt="Srikandi Buana"
              width={900}
              height={329}
              className="h-[30px] w-auto sm:h-[36px]"
              decoding="async"
              fetchPriority="high"
            />
          </Link>
          <Link
            href="/"
            className="shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white/85 ring-1 ring-inset ring-white/25 transition hover:bg-white/10 hover:text-white"
          >
            ← <span className="hidden sm:inline">Kembali ke </span>Website
          </Link>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center gap-[clamp(1.5rem,3.5vh,2.75rem)] py-[clamp(1.25rem,3vh,2.5rem)] lg:grid lg:grid-cols-[1.05fr_minmax(400px,468px)] lg:gap-[clamp(2.5rem,4vw,5rem)]">
          <div className="hidden lg:block lg:col-start-1 lg:row-start-1">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#dff0e2] ring-1 ring-inset ring-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7ddc93]" />
              Daftar
            </span>
            <h1 className="mt-5 font-display text-[32px] leading-[1.08] font-extrabold tracking-[-0.03em] text-white sm:text-[38px] xl:text-[44px] min-[2560px]:text-[56px] min-[3840px]:text-[64px]">
              Daftar sekali, lalu gunakan di mana saja.
            </h1>
            <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-[#cfe3d3]">
              Satu formulir untuk membuat akun dan masuk komunitas Srikandi Buana — gratis,
              akun langsung aktif, dan setelah verifikasi email Anda otomatis tercatat di
              komunitas. Pencatatan komunitas belum menjadikan Anda anggota organisasi.
            </p>
          </div>

          {/* kartu formulir putih — kanan bila layar lebar, setelah intro bila sempit */}
          <div className="mx-auto max-h-full w-full max-w-[440px] overflow-y-auto lg:max-w-[clamp(420px,34vw,560px)] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
            <div className="rounded-[18px] border border-white/15 bg-white/[0.98] p-4 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.65)] backdrop-blur sm:p-6">
              <div className="sb-label mb-1.5">Pendaftaran</div>
              <h2 className="font-display text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[24px]">
                Daftar — akun &amp; komunitas
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Satu alur: isi data &amp; kata sandi, setujui S&amp;K, lalu verifikasi email
                untuk otomatis masuk komunitas.
              </p>
              <div className="mt-4">
                <GabungForm />
              </div>
            </div>
            <p className="mt-3 text-[10.5px] leading-snug text-white/70">
              Data yang Anda kirim dipakai untuk membuat dan mengelola akun, pendaftaran
              komunitas, serta menjaga keamanan akses. Baca rincian data, tujuan, dan
              keterbatasan masa simpan pada{" "}
              <Link href="/privasi" className="font-semibold underline">Kebijakan Privasi</Link>
              {" "}dan{" "}
              <Link href="/syarat" className="font-semibold underline">Syarat &amp; Ketentuan</Link>.
            </p>
          </div>

          {/* tiga janji ringkas — bersih, tanpa proses berlarut */}
          <div className="hidden lg:block lg:col-start-1 lg:row-start-2">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#a9c9b1]">
              Yang Anda dapat
            </p>
            <ul className="mt-4 space-y-3">
              {[
                "Akun langsung aktif — tanpa antrean persetujuan.",
                "Otomatis masuk komunitas setelah verifikasi email.",
                "Satu akun untuk komunitas dan ruang kerja.",
              ].map((line, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#7ddc93]/20 text-[10px] font-bold text-[#9ae8ac] ring-1 ring-inset ring-[#7ddc93]/30">
                    ✓
                  </span>
                  <span className="min-w-0 text-[12px] leading-relaxed text-[#cfe3d3]">{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[10.5px] leading-snug text-white/70">
              Setelah masuk komunitas, Anda dapat mengajukan Keanggotaan Resmi atau mendaftar
              sebagai Mitra &amp; Pemangku Kepentingan kapan saja — buka halaman{" "}
              <Link href="/pendaftaran" className="font-semibold underline text-white/90">Pendaftaran</Link>.
            </p>
          </div>
        </div>

        <p className="shrink-0 text-center text-[10.5px] text-white/55">
          Sudah punya akun?{" "}
          <Link href="/masuk" className="font-semibold underline text-white/80">
            Masuk
          </Link>{" "}
          untuk melanjutkan ke ruang kerja Anda.
        </p>
      </div>
    </div>
  );
}
