import type { Metadata } from "next";
import Link from "next/link";
import { CommunityInterestForm } from "@/components/registration-pathway-forms";

export const metadata: Metadata = {
  title: "Komunitas & Partisipasi",
  description:
    "Jalur sederhana untuk ikut kegiatan, belajar, berkontribusi, atau terlibat dalam komunitas Srikandi Buana — tanpa menjadi anggota resmi.",
};

export default function KomunitasPartisipasiPage() {
  return (
    <div className="sb-shell py-10">
      <nav className="mb-5 text-[12px] text-muted">
        <Link href="/pendaftaran" className="hover:underline">Pendaftaran</Link>
        <span className="mx-2">/</span>
        <span className="text-ink2">Komunitas &amp; Partisipasi</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Jalur 2</p>
          <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[36px]">
            Komunitas &amp; Partisipasi
          </h1>
          <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink2">
            Jalur sederhana bagi masyarakat atau individu yang ingin ikut kegiatan, belajar,
            berkontribusi, atau terlibat dalam komunitas. Tidak ada proses pengesahan di jalur ini.
          </p>
          <ul className="mt-5 space-y-2 text-[13px] leading-relaxed text-ink2">
            <li>• Peserta komunitas <span className="font-semibold">tidak otomatis menjadi anggota resmi</span>.</li>
            <li>• Anda dapat memulai dari sini tanpa harus langsung menjadi anggota organisasi.</li>
            <li>• Ingin ruang diskusi &amp; kerja digital?{" "}
              <Link href="/gabung" className="font-semibold text-primary-700 underline">Daftar akun</Link>{" "}
              (gratis, langsung aktif — akun pun belum menjadikan Anda anggota organisasi).</li>
            <li>• Siap menjadi anggota formal? Pindah ke jalur{" "}
              <Link href="/pendaftaran/keanggotaan" className="font-semibold text-primary-700 underline">Keanggotaan Resmi</Link>{" "}
              kapan saja.</li>
          </ul>
          <div className="mt-6 rounded-2xl border border-line bg-paper p-4 text-[12px] leading-relaxed text-muted">
            Pencatatan minat partisipasi digunakan untuk mengundang Anda ke kegiatan dan komunitas,
            bukan untuk proses keanggotaan.
          </div>
        </header>

        <section className="h-fit rounded-2xl border border-line bg-white p-6">
          <h2 className="font-display text-[18px] font-semibold text-ink">Catat minat partisipasi</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Cukup beberapa isian — kami akan mengabari Anda untuk kegiatan berikutnya.
          </p>
          <div className="mt-4">
            <CommunityInterestForm />
          </div>
        </section>
      </div>
    </div>
  );
}
