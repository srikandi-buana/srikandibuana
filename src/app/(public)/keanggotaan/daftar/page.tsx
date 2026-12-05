import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, FileCheck2, Users } from "lucide-react";
import { JoinForm } from "@/components/join-form";
import { getPublicSiteSettings } from "@/lib/public-site-settings";

export const metadata: Metadata = {
  title: "Permohonan Keanggotaan Resmi",
  description: "Ajukan permohonan keanggotaan resmi Srikandi Buana melalui proses verifikasi email, peninjauan organisasi, dan pengesahan sesuai ketentuan yang berlaku.",
};

export default async function OfficialMembershipApplicationPage() {
  const settings = await getPublicSiteSettings();
  if (!settings.features.membershipInterest) notFound();

  return (
    <main className="sb-shell max-w-6xl py-8 sm:py-12">
      <Link href="/" className="inline-flex items-center gap-2 text-[12px] font-semibold text-primary-700 hover:text-primary-900">
        <ArrowLeft size={15} /> Kembali ke beranda
      </Link>
      <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(260px,0.78fr)_minmax(0,1.22fr)] lg:items-start">
        <section className="lg:sticky lg:top-24">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#edf5ed] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#24583a]">
            <ShieldCheck size={13} /> Jalur keanggotaan formal
          </span>
          <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[40px]">
            Permohonan Keanggotaan Resmi
          </h1>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Formulir ini khusus bagi seseorang yang ingin mengajukan diri sebagai anggota resmi organisasi.
            Pengajuan akan melewati verifikasi email, peninjauan persyaratan, keputusan organisasi, dan
            tahapan pengesahan yang berlaku.
          </p>

          <div className="mt-6 space-y-3">
            <div className="flex gap-3 rounded-[14px] border border-line bg-white p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#eef5ee] text-primary-700"><FileCheck2 size={17} /></span>
              <div>
                <div className="text-[12px] font-semibold text-ink">Verifikasi dan peninjauan</div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">Verifikasi email membuktikan kendali atas alamat email, bukan persetujuan atau pengesahan keanggotaan.</p>
              </div>
            </div>
            <div className="flex gap-3 rounded-[14px] border border-line bg-white p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#eef5ee] text-primary-700"><Users size={17} /></span>
              <div>
                <div className="text-[12px] font-semibold text-ink">Keputusan berwenang</div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">Status resmi hanya diberikan setelah persyaratan dan keputusan pihak yang berwenang tercatat.</p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-[14px] bg-[#f6f8f5] p-4">
            <div className="text-[12px] font-bold text-ink">Hanya ingin ikut komunitas?</div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Anda dapat membuat akun sederhana untuk berdiskusi dan mengikuti kegiatan tanpa mengajukan keanggotaan resmi.</p>
            <Link href="/gabung" className="mt-3 inline-flex items-center rounded-full border border-[#bed3c1] bg-white px-3.5 py-2 text-[11px] font-semibold text-primary-800 hover:bg-[#eef5ee]">
              Gabung sebagai peserta komunitas
            </Link>
          </div>
        </section>

        <section className="rounded-[18px] border border-line bg-white p-4 shadow-[0_20px_48px_-32px_rgba(21,44,29,0.3)] sm:p-6">
          <div className="sb-label mb-1.5">Formulir resmi</div>
          <h2 className="font-display text-[22px] font-extrabold leading-tight text-ink">Data permohonan anggota</h2>
          <p className="mt-1 mb-5 text-[12px] text-muted">Isi data sesuai identitas dan wilayah domisili. Tanda * wajib diisi.</p>
          <JoinForm />
        </section>
      </div>
    </main>
  );
}
