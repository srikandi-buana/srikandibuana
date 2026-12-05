import Link from "next/link";

export const metadata = { title: "Layanan Verifikasi Email", robots: { index: false, follow: false } };

export default function PartnershipEmailVerificationFailurePage() {
  return (
    <main className="sb-shell max-w-2xl py-12">
      <section className="rounded-[18px] border border-line bg-white p-6 sm:p-8">
        <h1 className="font-display text-[25px] font-extrabold text-ink">Verifikasi belum dapat diselesaikan.</h1>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">Layanan penyimpanan atau audit tidak tersedia saat ini. Token belum dinyatakan berhasil digunakan. Coba kembali dari tautan email atau hubungi Sekretariat bila masalah berlanjut.</p>
        <Link href="/kemitraan" className="sb-btn sb-btn-outline mt-5 min-h-11">Kembali ke informasi kemitraan</Link>
      </section>
    </main>
  );
}
