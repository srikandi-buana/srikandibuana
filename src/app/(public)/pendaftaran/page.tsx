import type { Metadata } from "next";
import Link from "next/link";
import { PendaftaranPanel, StagedFlowSteps, type RegistrationStep } from "@/components/registration-popup";

export const metadata: Metadata = {
  title: "Pendaftaran",
  description:
    "Pendaftaran Srikandi Buana: daftar dan setujui Syarat & Ketentuan, verifikasi email, langsung menjadi anggota dengan No ID otomatis. Pengajuan untuk institusi/mitra (NGO, pemerintah, yayasan).",
};

const STEPS: RegistrationStep[] = ["daftar", "keanggotaan", "mitra"];

export default async function PendaftaranPage({ searchParams }: { searchParams: Promise<{ langkah?: string }> }) {
  const { langkah } = await searchParams;
  const initialStep: RegistrationStep = STEPS.includes(langkah as RegistrationStep)
    ? (langkah as RegistrationStep)
    : "daftar";

  return (
    <div className="sb-shell py-10">
      <div className="mx-auto max-w-3xl">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Pendaftaran</p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Satu formulir — daftar, verifikasi email, menjadi anggota dengan No ID otomatis.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink2">
            Srikandi Buana adalah ekosistem operasional, wadah partisipasi masyarakat, dan pintu
            masuk kerja sama nasional maupun internasional. Siapa pun dapat mendaftar dengan mudah:
            setelah email terverifikasi, Anda menjadi anggota dengan No ID otomatis. Keterlibatan
            kelembagaan (NGO, pemerintah, yayasan, mitra baru) diajukan melalui jalur Mitra.
          </p>
        </header>

        <StagedFlowSteps />
        <PendaftaranPanel initialStep={initialStep} />

        <div className="mt-7 rounded-2xl border border-line bg-paper p-4 text-[11.5px] leading-relaxed text-muted">
          Prinsip yang kami pegang: verifikasi email menjadikan Anda anggota dengan No ID otomatis
          (tanpa pengajuan); peran pengurus teknis ditetapkan oleh Admin Organisasi melalui
          Penugasan Peran; NGO, pemerintah, yayasan, dan mitra baru dicatat lewat rekam
          kelembagaannya masing-masing melalui pengajuan. Informasi bentuk keterlibatan
          dicatat terpisah — hanya untuk keperluan sistem/administrasi.
          Pendaftaran menyetujui{" "}
          <Link href="/syarat" className="font-semibold text-primary-700 underline">Syarat &amp; Ketentuan</Link>
          {" "}dan{" "}
          <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>
          . Pertanyaan lain?{" "}
          <Link href="/kontak" className="font-semibold text-primary-700 underline">Hubungi kami</Link>.
          Mewakili organisasi/lembaga yang ingin memperoleh ruang kerja sendiri?{" "}
          <Link href="/organisasi-baru" className="font-semibold text-primary-700 underline">
            Daftarkan organisasi Anda
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
