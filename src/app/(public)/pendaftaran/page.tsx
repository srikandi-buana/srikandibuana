import type { Metadata } from "next";
import Link from "next/link";
import { PendaftaranPanel } from "@/components/registration-popup";

export const metadata: Metadata = {
  title: "Pendaftaran",
  description:
    "Satu Popup Pendaftaran untuk tiga jalur keterlibatan Srikandi Buana: Keanggotaan Resmi, Komunitas & Partisipasi, serta Mitra & Pemangku Kepentingan. Pilih jalur yang sesuai dengan peran Anda.",
};

export default function PendaftaranPage() {
  return (
    <div className="sb-shell py-10">
      <div className="mx-auto max-w-3xl">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Pendaftaran</p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Satu formulir, tiga jalur keterlibatan.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink2">
            Srikandi Buana bukan hanya sistem administrasi keanggotaan, tetapi juga ekosistem
            operasional, wadah partisipasi masyarakat, dan pintu masuk kerja sama nasional maupun
            internasional. Karena itu satu mekanisme pendaftaran tidak dipaksakan kepada semua
            pihak — pilih jalur yang sesuai dengan peran Anda, semuanya dari satu popup pendaftaran.
          </p>
        </header>

        <PendaftaranPanel />

        <div className="mt-7 rounded-2xl border border-line bg-paper p-4 text-[11.5px] leading-relaxed text-muted">
          Prinsip yang kami pegang: seseorang dapat mulai dari komunitas tanpa harus langsung menjadi
          anggota resmi; di sisi lain, mitra internasional dan pemerintah masuk melalui jalur
          kelembagaan yang sesuai dengan peran masing-masing. Pertanyaan lain?{" "}
          <Link href="/kontak" className="font-semibold text-primary-700 underline">Hubungi kami</Link>.
        </div>
      </div>
    </div>
  );
}
