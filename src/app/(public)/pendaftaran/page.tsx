import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pendaftaran & Keterlibatan",
  description:
    "Tiga jalur keterlibatan di Srikandi Buana: Keanggotaan Resmi, Komunitas & Partisipasi, serta Mitra & Pemangku Kepentingan. Pilih jalur yang sesuai dengan peran Anda.",
};

const LANES = [
  {
    href: "/pendaftaran/keanggotaan",
    eyebrow: "JALUR 1",
    title: "Keanggotaan Resmi",
    audience: "Warga yang ingin menjadi anggota organisasi secara formal.",
    process:
      "Jalur formal yang mengikuti persyaratan organisasi dan proses pengesahan sesuai kewenangan yang berlaku. Verifikasi identitas, persetujuan, dan status keanggotaan berlaku pada jalur ini.",
    cta: "Ajukan keanggotaan resmi",
  },
  {
    href: "/pendaftaran/komunitas",
    eyebrow: "JALUR 2",
    title: "Komunitas & Partisipasi",
    audience: "Masyarakat atau individu yang ingin ikut kegiatan, belajar, berkontribusi, atau terlibat dalam komunitas.",
    process:
      "Jalur sederhana tanpa proses pengesahan. Peserta komunitas tidak otomatis menjadi anggota resmi — Anda dapat memulai dari sini tanpa harus langsung menjadi anggota.",
    cta: "Ikut komunitas & kegiatan",
  },
  {
    href: "/pendaftaran/mitra",
    eyebrow: "JALUR 3",
    title: "Mitra & Pemangku Kepentingan",
    audience:
      "NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga, maupun pihak pendukung.",
    process:
      "Jalur kelembagaan yang dicatat terpisah. Bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen didokumentasikan untuk setiap mitra.",
    cta: "Ajukan kemitraan lembaga",
  },
];

export default function PendaftaranPage() {
  return (
    <div className="sb-shell py-10">
      <header className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Pendaftaran</p>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-tight text-ink sm:text-[40px]">
          Satu organisasi, tiga jalur keterlibatan.
        </h1>
        <p className="mt-4 text-[14px] leading-relaxed text-ink2">
          Srikandi Buana bukan hanya sistem administrasi keanggotaan, tetapi juga ekosistem
          operasional, wadah partisipasi masyarakat, dan pintu masuk kerja sama nasional maupun
          internasional. Karena itu, satu mekanisme pendaftaran tidak dipaksakan kepada semua
          pihak — pilih jalur yang sesuai dengan peran Anda.
        </p>
      </header>

      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        {LANES.map((lane) => (
          <section key={lane.href} className="flex flex-col rounded-2xl border border-line bg-white p-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted2">{lane.eyebrow}</p>
            <h2 className="mt-2 font-display text-[20px] font-semibold text-ink">{lane.title}</h2>
            <p className="mt-3 text-[12.5px] font-semibold text-ink2">Untuk siapa</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{lane.audience}</p>
            <p className="mt-3 text-[12.5px] font-semibold text-ink2">Prosesnya</p>
            <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-muted">{lane.process}</p>
            <Link href={lane.href} className="sb-btn sb-btn-primary mt-5 min-h-11">{lane.cta}</Link>
          </section>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-line bg-paper p-5 text-[12.5px] leading-relaxed text-muted">
        Prinsip yang kami pegang: seseorang dapat mulai dari komunitas tanpa harus langsung menjadi
        anggota resmi; di sisi lain, mitra internasional dan pemerintah masuk melalui jalur
        kelembagaan yang sesuai dengan peran masing-masing. Pertanyaan lain?{" "}
        <Link href="/kontak" className="font-semibold text-primary-700 underline">Hubungi kami</Link>.
      </div>
    </div>
  );
}
