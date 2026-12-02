import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { JoinForm } from "@/components/join-form";

export const metadata: Metadata = {
  title: "Minat Bergabung",
  description: "Formulir minat bergabung dengan KWT Srikandi Buana. Pendaftaran minat diproses oleh Bidang Organisasi & Keanggotaan.",
};

/**
 * Pendaftaran memakai bahasa visual yang sama dengan halaman masuk: satu
 * layar dengan fotografi organisasi, janji manfaat di kiri, dan kartu
 * formulir putih di kanan. Empat langkah tindak lanjut tetap dipertahankan
 * apa adanya.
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

        <div className="grid min-h-0 flex-1 items-center gap-[clamp(1.5rem,3.5vh,2.75rem)] py-[clamp(1.25rem,3vh,2.5rem)] lg:grid-cols-[1.05fr_minmax(400px,468px)] lg:gap-[clamp(2.5rem,4vw,5rem)]">
          <div className="lg:col-start-1 lg:row-start-1">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#dff0e2] ring-1 ring-inset ring-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7ddc93]" />
              Minat bergabung
            </span>
            <h1 className="mt-5 font-display text-[32px] leading-[1.08] font-extrabold tracking-[-0.03em] text-white sm:text-[38px] xl:text-[44px] min-[2560px]:text-[56px] min-[3840px]:text-[64px]">
              Satu formulir, satu tindak lanjut yang jelas.
            </h1>
            <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-[#cfe3d3]">
              Formulir ini mencatat minat, bukan keanggotaan resmi. Isi dengan email Anda —
              tautan verifikasi langsung dikirim ke email tersebut. Bidang Organisasi &amp; Keanggotaan
              meninjau pengajuan dan mengabari keputusan. Tindak lanjut mengikuti urutan pengajuan dan kelengkapan data Anda.
            </p>
          </div>

          {/* kartu formulir putih — kanan bila layar lebar, setelah intro bila sempit */}
          <div className="w-full max-w-[clamp(420px,34vw,560px)] justify-self-end lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="rounded-[18px] border border-white/15 bg-white/[0.98] p-4 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.65)] backdrop-blur sm:p-6">
              <div className="sb-label mb-1.5">Pengajuan minat bergabung</div>
              <h2 className="font-display text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[24px]">
                Isi data Anda di sini
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                Pastikan email dan nomor telepon aktif — keduanya kami gunakan untuk mengabari proses Anda.
              </p>
              <div className="mt-4">
                <JoinForm />
              </div>
            </div>
            <p className="mt-3 text-[10.5px] leading-snug text-white/70">
              Data yang Anda kirim dipakai untuk meninjau minat, menghubungi pemohon, dan mencatat keputusan keanggotaan. Baca rincian data, tujuan, dan keterbatasan masa simpan pada{" "}
              <Link href="/privasi" className="font-semibold underline">Kebijakan Privasi</Link>.
            </p>
          </div>

          {/* empat langkah tindak lanjut — dipertahankan apa adanya */}
          <div className="lg:col-start-1 lg:row-start-2">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#a9c9b1]">
              Apa yang terjadi setelah mengirim
            </p>
            <ol className="mt-4 space-y-3">
              {[
                "Pengajuan tercatat; tautan verifikasi email dikirim ke alamat Anda (berlaku 48 jam).",
                "Buka tautan verifikasi untuk memastikan email tersebut milik Anda.",
                "Bidang Organisasi & Keanggotaan meninjau data dan mengabari keputusan.",
                "Jika diterima dan keanggotaan diaktifkan, undangan pembuatan akun dikirim otomatis ke email yang sama. Buka tautannya dan buat kata sandi sendiri.",
              ].map((step, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#7ddc93]/20 text-[10px] font-bold text-[#9ae8ac] ring-1 ring-inset ring-[#7ddc93]/30">
                    {index + 1}
                  </span>
                  <span className="min-w-0 text-[12px] leading-relaxed text-[#cfe3d3]">{step}</span>
                </li>
              ))}
            </ol>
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
