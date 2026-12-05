import Link from "next/link";

export const metadata = { title: "Tautan Verifikasi Tidak Berlaku", robots: { index: false, follow: false } };

export default function PartnershipEmailInvalidPage() {
  return (
    <main className="sb-shell max-w-2xl py-12">
      <section className="rounded-[18px] border border-line bg-white p-6 sm:p-8">
        <h1 className="font-display text-[25px] font-extrabold text-ink">Tautan verifikasi tidak berlaku.</h1>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">Tautan sudah digunakan, kedaluwarsa, atau tidak tercatat. Bila tautan masih tersimpan pada halaman sebelumnya, Anda dapat meminta pengiriman ulang. Pengajuan awal tidak perlu dibuat ulang.</p>
        <Link href="/kemitraan" className="sb-btn sb-btn-outline mt-5 min-h-11">Kembali ke informasi kemitraan</Link>
      </section>
    </main>
  );
}
