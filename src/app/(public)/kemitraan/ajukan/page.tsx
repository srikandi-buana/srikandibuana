import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Handshake, ShieldCheck, Users, MapPin } from "lucide-react";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { PartnershipInquiryForm } from "@/components/partnership-inquiry-form";

export const metadata: Metadata = {
  title: "Ajukan Kerja Sama Kelembagaan",
  description: "Formulir pengajuan kerja sama bagi pemerintah, NGO, yayasan, perusahaan, pembeli, perguruan tinggi, dan lembaga lain yang ingin berkolaborasi dengan Srikandi Buana.",
};

export default async function PartnershipApplicationPage() {
  const settings = await getPublicSiteSettings();
  if (!settings.features.partnerships) notFound();

  return (
    <main className="sb-shell max-w-6xl py-8 sm:py-11">
      <Link href="/kemitraan" className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-primary-700 hover:text-primary-900">
        <ArrowLeft size={14} /> Kembali ke informasi kemitraan
      </Link>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(240px,0.72fr)_minmax(0,1.28fr)] lg:items-start">
        <aside className="lg:sticky lg:top-24">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#edf5ed] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.15em] text-[#24583a]">
            <Handshake size={12} /> Penjajakan kelembagaan
          </span>
          <h1 className="mt-4 font-display text-[30px] font-extrabold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[38px]">
            Mari bangun kerja sama yang tepat sasaran.
          </h1>
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            Srikandi Buana membuka pembicaraan dengan lembaga pemerintah, NGO, yayasan internasional,
            perusahaan, pembeli, perguruan tinggi, serta jaringan masyarakat yang ingin berkolaborasi
            sesuai mandat dan wilayah kerjanya.
          </p>

          <div className="mt-6 space-y-3">
            <div className="flex gap-3 rounded-[13px] border border-line bg-white p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef5ee] text-primary-700"><MapPin size={15} /></span>
              <div>
                <div className="text-[11.5px] font-semibold text-ink">Wilayah dan kewenangan</div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Cakupan negara, provinsi, kabupaten/kota, kecamatan, desa, atau wilayah program dicatat untuk penempatan tindak lanjut.</p>
              </div>
            </div>
            <div className="flex gap-3 rounded-[13px] border border-line bg-white p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef5ee] text-primary-700"><ShieldCheck size={15} /></span>
              <div>
                <div className="text-[11.5px] font-semibold text-ink">Pemeriksaan sebelum kesepakatan</div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Kontak, mandat, dan kesesuaian usulan diperiksa sebelum dibawa ke proposal atau perjanjian.</p>
              </div>
            </div>
            <div className="flex gap-3 rounded-[13px] border border-line bg-white p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef5ee] text-primary-700"><Users size={15} /></span>
              <div>
                <div className="text-[11.5px] font-semibold text-ink">Ditindaklanjuti sesuai bidang</div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Sekretariat meninjau pengajuan dan mengarahkan ke bidang yang sesuai dengan tujuan kerja sama.</p>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-[13px] border border-[#e8e3d6] bg-[#faf8f2] p-3.5">
            <div className="text-[11px] font-bold text-ink">Bukan pendaftaran anggota</div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Pengajuan ini khusus untuk lembaga atau perwakilan kerja sama. Orang yang hanya ingin ikut komunitas dapat membuat akun sederhana; calon anggota resmi menggunakan formulir tersendiri.</p>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] font-semibold">
              <Link href="/gabung" className="text-primary-700 underline">Gabung komunitas</Link>
              <Link href="/keanggotaan/daftar" className="text-primary-700 underline">Keanggotaan resmi</Link>
            </div>
          </div>
        </aside>

        <section className="rounded-[18px] border border-line bg-white p-4 shadow-[0_20px_48px_-34px_rgba(21,44,29,0.32)] sm:p-6">
          <div className="mb-5 border-b border-line pb-4">
            <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted2">Formulir pengajuan</div>
            <h2 className="mt-1 font-display text-[21px] font-extrabold text-ink">Data lembaga dan usulan kolaborasi</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Isi data yang dapat dipertanggungjawabkan oleh lembaga. Tanda * wajib diisi.</p>
          </div>
          <PartnershipInquiryForm />
        </section>
      </div>
    </main>
  );
}
