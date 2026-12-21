import type { Metadata } from "next";
import { FormulirOnboardingOrganisasi } from "@/components/onboarding-organisasi-form";

export const metadata: Metadata = {
  title: "Daftarkan Organisasi Anda",
  description:
    "Onboarding mandiri organisasi baru: ajukan organisasi Anda (KWT, lembaga, komunitas) untuk memperoleh ruang kerja sendiri di platform — keputusan oleh pengelola platform, paket Dasar untuk operasi inti.",
};

export default function OrganisasiBaruPage() {
  return (
    <div className="sb-shell py-10">
      <div className="mx-auto max-w-3xl">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">
            Onboarding Mandiri
          </p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Daftarkan organisasi Anda — ruang kerja sendiri dalam satu pengajuan.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink2">
            KWT, lembaga, dan komunitas dapat mengajukan organisasi baru tanpa perantara. Isi formulir di
            bawah; pengelola platform memeriksa dan memutuskan pengajuan (tidak otomatis). Setelah disetujui,
            organisasi Anda langsung aktif lengkap dengan ruang kerja operasional.
          </p>
        </header>

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            {
              judul: "1. Ajukan",
              isi: "Isi data organisasi + calon administrator. Anda memilih kata sandi sendiri; disimpan ter-hash hanya sampai keputusan diambil.",
            },
            {
              judul: "2. Tinjau",
              isi: "Pengelola platform memeriksa pengajuan dan memutuskan dengan alasan tercatat. Anda dapat menunggu dengan nomor pengajuan (ORG-…).",
            },
            {
              judul: "3. Aktif",
              isi: "Saat disetujui, organisasi memperoleh paket Dasar: unit, bidang, keanggotaan, keuangan, produk, dokumen — semua operasi inti terbuka.",
            },
          ].map((langkah) => (
            <div key={langkah.judul} className="rounded-sb-sm border border-line bg-white p-4">
              <p className="text-[12px] font-semibold text-ink">{langkah.judul}</p>
              <p className="mt-1.5 text-[12px] leading-5 text-muted">{langkah.isi}</p>
            </div>
          ))}
        </section>

        <div className="mt-6">
          <FormulirOnboardingOrganisasi />
        </div>

        <section className="mt-6 space-y-2 rounded-sb-sm border border-line bg-white p-4">
          <h2 className="text-[13px] font-semibold text-ink">Apa yang diperoleh organisasi baru</h2>
          <ul className="list-disc space-y-1 pl-5 text-[12px] leading-5 text-muted">
            <li>
              <strong className="text-ink">Paket Dasar</strong> (langganan otomatis tercatat saat disetujui):
              seluruh operasi inti — keanggotaan, iuran, kas &amp; laporan, produk &amp; pesanan, dokumen,
              komunitas. Operasi inti tidak pernah dikunci.
            </li>
            <li>
              7 unit bawaan (Pengurus Harian, Sekretariat, Keuangan, + 4 bidang) dengan mandat standar yang
              dapat disesuaikan lewat Studio.
            </li>
            <li>
              Paket Pro / Lembaga (modul AI, integrasi bank, aplikasi mobile) tersedia — penagihan dikelola
              manual di luar platform; perubahan paket dicatat sebagai keputusan langganan oleh pengelola
              platform (lihat Studio → Langganan &amp; Paket).
            </li>
          </ul>
          <p className="text-[12px] leading-5 text-muted">
            Jujur apa adanya: halaman harga, penagihan otomatis, dan metering pemakaian belum dibangun —
            pengajuan paket berbayar berlangsung lewat komunikasi langsung dengan pengelola platform.
          </p>
        </section>
      </div>
    </div>
  );
}
