import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { JoinForm } from "@/components/join-form";

export const metadata: Metadata = {
  title: "Keanggotaan Resmi",
  description:
    "Jalur formal keanggotaan Srikandi Buana: verifikasi identitas, persetujuan, dan status keanggotaan mengikuti proses pengesahan yang berlaku.",
};

export default async function KeanggotaanResmiPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.membershipInterest) notFound();

  return (
    <div className="sb-shell py-10">
      <nav className="mb-5 text-[12px] text-muted">
        <Link href="/pendaftaran" className="hover:underline">Pendaftaran</Link>
        <span className="mx-2">/</span>
        <span className="text-ink2">Keanggotaan Resmi</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Jalur 1</p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Keanggotaan Resmi
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink2">
            Jalur formal yang mengikuti persyaratan organisasi dan proses pengesahan sesuai
            kewenangan pemerintah yang berlaku. Pada jalur ini, verifikasi identitas, persetujuan,
            dan status keanggotaan wajib dilalui.
          </p>
          <ul className="mt-5 space-y-2 text-[13px] leading-relaxed text-ink2">
            <li>1. Isi formulir pengajuan di samping dengan data yang benar.</li>
            <li>2. Verifikasi email Anda melalui tautan yang kami kirim (berlaku 48 jam, sekali pakai).</li>
            <li>3. Petugas meninjau kelengkapan data dan memproses sesuai ketentuan organisasi.</li>
            <li>4. Status keanggotaan ditetapkan melalui proses pengesahan yang berlaku; bila disetujui, undangan pembuatan akun dikirim ke email yang sama.</li>
          </ul>
          <div className="mt-6 rounded-2xl border border-line bg-paper p-4 text-[12px] leading-relaxed text-muted">
            Pengajuan ini <span className="font-semibold text-ink2">belum menjadikan Anda anggota aktif</span> —
            status keanggotaan hanya berlaku setelah melalui verifikasi dan pengesahan. Ingin ikut
            kegiatan tanpa menjadi anggota dulu? Gunakan jalur{" "}
            <Link href="/pendaftaran/komunitas" className="font-semibold text-primary-700 underline">Komunitas &amp; Partisipasi</Link>.
          </div>
        </header>

        <section className="h-fit rounded-2xl border border-line bg-white p-6">
          <h2 className="font-display text-[18px] font-semibold text-ink">Formulir pengajuan keanggotaan</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Data digunakan untuk proses verifikasi dan peninjauan keanggotaan.
          </p>
          <div className="mt-4">
            <JoinForm />
          </div>
        </section>
      </div>
    </div>
  );
}
