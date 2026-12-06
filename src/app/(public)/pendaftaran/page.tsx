import type { Metadata } from "next";
import Link from "next/link";
import { PendaftaranPanel, StagedFlowSteps, type RegistrationStep } from "@/components/registration-popup";

export const metadata: Metadata = {
  title: "Pendaftaran",
  description:
    "Formulir pendaftaran berjenjang Srikandi Buana: daftar dan setujui Syarat & Ketentuan, verifikasi email, otomatis tercatat sebagai Kontributor — lalu dapat mengajukan Keanggotaan Resmi atau mendaftar sebagai Mitra & Pemangku Kepentingan.",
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
            Satu formulir berjenjang — dari pendaftaran Kontributor hingga langkah lanjutan.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink2">
            Srikandi Buana adalah ekosistem operasional, wadah partisipasi masyarakat, dan pintu
            masuk kerja sama nasional maupun internasional. Karena itu pendaftaran dirancang
            berjenjang: siapa pun dapat mendaftar sebagai Kontributor dengan mudah, lalu memilih langkah
            yang sesuai dengan perannya — menjadi anggota resmi atau bermitra sebagai lembaga.
          </p>
        </header>

        <StagedFlowSteps />
        <PendaftaranPanel initialStep={initialStep} />

        <div className="mt-7 rounded-2xl border border-line bg-paper p-4 text-[11.5px] leading-relaxed text-muted">
          Prinsip yang kami pegang: seseorang dapat menjadi Kontributor tanpa harus langsung menjadi
          anggota resmi; keanggotaan resmi melalui verifikasi dan pengesahan yang berlaku; mitra
          internasional dan pemerintah dicatat lewat rekam kelembagaannya masing-masing. Informasi
          bentuk keterlibatan (Kontributor, keanggotaan resmi, mitra) dicatat terpisah —
          hanya untuk keperluan sistem/administrasi.
          Pendaftaran menyetujui{" "}
          <Link href="/syarat" className="font-semibold text-primary-700 underline">Syarat &amp; Ketentuan</Link>
          {" "}dan{" "}
          <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>
          . Pertanyaan lain?{" "}
          <Link href="/kontak" className="font-semibold text-primary-700 underline">Hubungi kami</Link>.
        </div>
      </div>
    </div>
  );
}
