import Link from "next/link";

export const metadata = {
  title: "Email Terverifikasi — Srikandi Buana",
  robots: { index: false, follow: false },
};

export default function PartnershipEmailVerifiedPage() {
  return (
    <main className="sb-shell max-w-2xl py-12">
      <section className="rounded-[18px] border border-[var(--sb-primary-100)] bg-white p-6 sm:p-8">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#28623c]">Verifikasi berhasil</div>
        <h1 className="mt-3 font-display text-[27px] font-extrabold text-ink">Alamat email telah diverifikasi.</h1>
        <p className="mt-3 text-[12px] leading-relaxed text-muted">
          Srikandi Buana telah menerima konfirmasi bahwa kontak pengajuan memiliki akses ke alamat email tersebut. Tahap ini hanya memverifikasi inbox.
        </p>
        <div className="mt-5 rounded-xl bg-[var(--sb-primary-50)] p-4 text-[11px] leading-relaxed text-ink2">
          Pengajuan masih berstatus penjajakan. Sekretariat tetap memeriksa identitas lembaga, jabatan dan mandat kontak, cakupan kewenangan, serta kesesuaian usulan. Verifikasi email tidak mengaktifkan mitra, membuat akun, atau memberikan akses portal.
        </div>
        <Link href="/kemitraan" className="sb-btn sb-btn-primary mt-5 min-h-11">Kembali ke informasi kemitraan</Link>
      </section>
    </main>
  );
}
