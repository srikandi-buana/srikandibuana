import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat & Ketentuan pendaftaran, keanggotaan, dan kemitraan Srikandi Buana — termasuk ketentuan verifikasi email dan pendaftaran Kontributor.",
};

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: "1. Pendaftaran Kontributor",
    body: [
      "Pendaftaran dilakukan melalui satu formulir di halaman Daftar: Anda membuat akun, mengisi data diri, dan menyetujui Syarat & Ketentuan ini, lalu memverifikasi alamat email melalui tautan yang kami kirim (berlaku 48 jam, sekali pakai).",
      "Setelah email terverifikasi, Anda otomatis tercatat sebagai Kontributor Srikandi Buana dan dapat mengikuti kegiatan, belajar, berkontribusi, atau terlibat dalam kegiatan organisasi.",
      "Status Kontributor bukan keanggotaan resmi organisasi dan tidak melalui proses pengesahan.",
    ],
  },
  {
    title: "2. Keanggotaan resmi",
    body: [
      "Setelah terdaftar sebagai Kontributor, Anda dapat mengajukan Keanggotaan Resmi kapan saja. Pengajuan keanggotaan resmi mengikuti persyaratan organisasi dan proses pengesahan sesuai kewenangan yang berlaku, termasuk verifikasi identitas dan persetujuan yang diperlukan.",
      "Status keanggotaan hanya berlaku setelah melalui proses verifikasi dan pengesahan tersebut; pendaftaran, verifikasi email, maupun status Kontributor tidak menjadikan seseorang anggota aktif.",
    ],
  },
  {
    title: "3. Mitra & pemangku kepentingan",
    body: [
      "Setelah terdaftar sebagai Kontributor, Anda (perorangan maupun mewakili lembaga) dapat mendaftar sebagai Mitra & Pemangku Kepentingan — NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga, maupun pihak pendukung.",
      "Bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen setiap mitra dicatat secara terpisah untuk keperluan penjajakan dan dokumentasi kerja sama.",
    ],
  },
  {
    title: "4. Data pribadi & privasi",
    body: [
      "Data yang Anda kirim diproses untuk keperluan pendaftaran, verifikasi, kegiatan organisasi, peninjauan keanggotaan, dan penjajakan kemitraan sesuai Kebijakan Privasi kami.",
      "Kami tidak meminta kata sandi melalui email, dan pendaftaran tidak memerlukan pembayaran apa pun.",
    ],
  },
  {
    title: "5. Perubahan ketentuan",
    body: [
      "Ketentuan ini dapat diperbarui sewaktu-waktu. Versi yang berlaku dicatat pada saat Anda menyetujui formulir pendaftaran.",
    ],
  },
];

export default function SyaratKetentuanPage() {
  return (
    <div className="sb-shell py-10">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-700">Legal</p>
        <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight text-ink">Syarat &amp; Ketentuan</h1>
        <p className="mt-2 text-[12px] text-muted">Berlaku sejak 6 Desember 2026 · Srikandi Buana</p>
        <p className="mt-4 text-[13px] leading-relaxed text-ink2">
          Dokumen ini mengatur ketentuan pendaftaran Kontributor, pengajuan keanggotaan resmi, dan
          pendaftaran Mitra &amp; Pemangku Kepentingan di Srikandi Buana. Dengan mencentang
          persetujuan pada formulir pendaftaran, Anda menyatakan telah membaca dan menyetujui
          ketentuan berikut.
        </p>

        <div className="mt-6 space-y-4">
          {SECTIONS.map((section) => (
            <section key={section.title} className="rounded-2xl border border-line bg-white p-5">
              <h2 className="font-display text-[16px] font-semibold text-ink">{section.title}</h2>
              {section.body.map((paragraph) => (
                <p key={paragraph.slice(0, 32)} className="mt-2 text-[12.5px] leading-relaxed text-muted">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-6 rounded-2xl border border-line bg-paper p-4 text-[11.5px] leading-relaxed text-muted">
          Terkait:{" "}
          <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>
          {" "}·{" "}
          <Link href="/pendaftaran" className="font-semibold text-primary-700 underline">Pendaftaran</Link>
          {" "}·{" "}
          <Link href="/kontak" className="font-semibold text-primary-700 underline">Kontak</Link>
        </div>
      </div>
    </div>
  );
}
