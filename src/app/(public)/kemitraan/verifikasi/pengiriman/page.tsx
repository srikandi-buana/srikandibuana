import Link from "next/link";
import { PartnershipVerificationResendForm } from "@/components/partnership-verification-resend-form";

export const metadata = {
  title: "Permintaan Tautan Verifikasi — Srikandi Buana",
  robots: { index: false, follow: false },
};

export default function PartnershipEmailResendPage() {
  return (
    <main className="sb-shell max-w-2xl py-12">
      <section className="rounded-[18px] border border-line bg-white p-6 sm:p-8">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary-700">Permintaan pengiriman ulang</div>
        <h1 className="mt-3 font-display text-[25px] font-extrabold text-ink">Periksa email kontak Anda.</h1>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          Bila token pengajuan masih menunggu verifikasi dan jeda pengiriman ulang telah lewat, tautan baru akan dikirim ke alamat email yang sama. Periksa kotak masuk dan folder spam. Tautan baru berlaku 48 jam dan menggantikan tautan sebelumnya.
        </p>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Jika tidak ada email baru, tunggu 2 menit sebelum meminta ulang atau hubungi Sekretariat. Email terverifikasi bukan bukti mandat lembaga atau persetujuan kemitraan.
        </p>
        <PartnershipVerificationResendForm />
        <Link href="/kemitraan" className="mt-5 inline-block text-[11px] font-semibold text-primary-700 underline">Kembali ke informasi kemitraan</Link>
      </section>
    </main>
  );
}
