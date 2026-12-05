import type { Metadata } from "next";
import Link from "next/link";
import { StakeholderInterestForm } from "@/components/registration-pathway-forms";

export const metadata: Metadata = {
  title: "Mitra & Pemangku Kepentingan",
  description:
    "Jalur kelembagaan untuk NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga, dan pihak pendukung yang ingin bermitra dengan Srikandi Buana.",
};

export default function MitraPemangkuPage() {
  return (
    <div className="sb-shell py-10">
      <nav className="mb-5 text-[12px] text-muted">
        <Link href="/pendaftaran" className="hover:underline">Pendaftaran</Link>
        <span className="mx-2">/</span>
        <span className="text-ink2">Mitra &amp; Pemangku Kepentingan</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,460px)]">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Jalur 3</p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Mitra &amp; Pemangku Kepentingan
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink2">
            Jalur untuk NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah,
            lembaga, maupun pihak pendukung. Srikandi Buana adalah pintu masuk kerja sama nasional
            maupun internasional — setiap keterlibatan kelembagaan dicatat secara terpisah.
          </p>
          <ul className="mt-5 space-y-2 text-[13px] leading-relaxed text-ink2">
            <li>• Bentuk keterlibatan (pendanaan, teknis, pasar, riset, dll.) kami catat tersendiri.</li>
            <li>• Wilayah kerja — nasional, daerah, maupun internasional — menjadi bagian dari rekam mitra.</li>
            <li>• Kewenangan/mandat lembaga dan komitmen yang dapat diberikan didokumentasikan untuk dasar kerja sama.</li>
            <li>• Jalur ini terpisah dari keanggotaan perorangan dan dari komunitas peserta kegiatan.</li>
          </ul>
          <div className="mt-6 rounded-2xl border border-line bg-paper p-4 text-[12px] leading-relaxed text-muted">
            Tim kami meninjau setiap pengajuan sebelum menindaklanjuti. Untuk dokumen kerja sama
            resmi, hubungi sekretariat melalui halaman{" "}
            <Link href="/kontak" className="font-semibold text-primary-700 underline">Kontak</Link>.
          </div>
        </header>

        <section className="h-fit rounded-2xl border border-line bg-white p-6">
          <h2 className="font-display text-[18px] font-semibold text-ink">Formulir keterlibatan lembaga</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Isi dengan data lembaga resmi; kontak person akan kami hubungi untuk penjajakan.
          </p>
          <div className="mt-4">
            <StakeholderInterestForm />
          </div>
        </section>
      </div>
    </div>
  );
}
