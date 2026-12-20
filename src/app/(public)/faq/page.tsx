import Link from "next/link";
import type { Metadata } from "next";
import { KEBIJAKAN_IURAN } from "@/config/kebijakan-bab28";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { Card } from "@/components/ui";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Jawaban untuk pertanyaan yang sering diajukan tentang Srikandi Buana.",
};

const FAQ_ITEMS = [
  {
    question: "Apakah mengisi formulir minat berarti sudah menjadi anggota?",
    answer: "Belum. Formulir hanya mencatat minat bergabung. Pengurus perlu meninjau pengajuan, memverifikasi data, dan mencatat keputusan keanggotaan secara terpisah.",
  },
  {
    question: "Apakah anggota otomatis mendapat akun untuk masuk ke aplikasi?",
    answer: "Tidak. Status keanggotaan dan akun untuk masuk adalah dua hal yang berbeda. Akses diberikan setelah verifikasi selesai dan tugas Anda di organisasi ditetapkan.",
  },
  {
    question: "Bagaimana cara melihat produk yang tersedia?",
    answer: "Halaman produk menampilkan produk pilihan anggota yang siap dibagikan. Untuk harga, ketersediaan, dan cara memesan, silakan hubungi pengelola usaha kami.",
  },
  {
    question: "Apakah pembayaran pesanan dapat dilakukan di website?",
    answer: "Belum. Pembayaran di website belum tersedia. Setiap pesanan kami konfirmasi terlebih dahulu, lalu pembayaran dilakukan melalui cara resmi yang kami informasikan.",
  },
  {
    question: "Apakah ada iuran wajib anggota?",
    answer: `Iuran wajib ${KEBIJAKAN_IURAN.label}, dibayar paling lambat tanggal ${KEBIJAKAN_IURAN.jatuhTempoTanggal}, sesuai keputusan organisasi (Bab 28, ditetapkan 30 November 2026). Website ini tidak menerbitkan tagihan atau tunggakan anggota.`,
  },
  {
    question: "Mengapa laporan dan kegiatan tertentu tidak terlihat di website?",
    answer: "Tidak semua hal layak dibuka untuk umum. Dokumen, kegiatan, foto, informasi anggota, dan kemitraan hanya kami tampilkan setelah melalui persetujuan dan aturan publikasi organisasi.",
  },
];

export default async function FaqPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.faq) notFound();
  const faqItems = siteSettings.features.productCatalogue
    ? FAQ_ITEMS
    : FAQ_ITEMS.filter((item) => !item.question.startsWith("Bagaimana cara melihat produk") && !item.question.startsWith("Apakah pembayaran pesanan"));
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="sb-label mb-2">Bantuan</div>
      <h1 className="font-display text-[34px] leading-tight font-semibold text-ink sm:text-[40px]">Pertanyaan yang sering diajukan.</h1>
      <p className="mt-2 text-[13.5px] text-muted">Informasi berdasarkan alur aplikasi yang saat ini tersedia.</p>

      <div className="mt-8 space-y-3">
        {faqItems.map((item) => (
          <details key={item.question} className="sb-card group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer items-center justify-between gap-4 text-[14px] font-semibold text-ink">
              {item.question}
              <span className="shrink-0 text-muted2 transition group-open:rotate-45">＋</span>
            </summary>
            <p className="mt-3 text-[13px] leading-relaxed text-ink2">{item.answer}</p>
          </details>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/kontak" className="sb-btn sb-btn-primary">Informasi sekretariat</Link>
        <Link href="/gabung" className="sb-btn sb-btn-outline">Minat bergabung</Link>
      </div>
    </div>
  );
}
