import Link from "next/link";
import { createHash } from "node:crypto";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { verifyPartnershipInquiryEmail, resendPartnershipInquiryVerificationByToken } from "@/app/actions/partnership-inquiries";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Verifikasi Email Kontak Kemitraan",
  robots: { index: false, follow: false },
};

export default async function VerifyPartnershipEmailPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let isPending = false;
  let isValid = false;
  let failed = false;

  if (/^[a-f0-9]{64}$/.test(token)) {
    try {
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const result = await getV9Sql()`
        SELECT email_token_expires_at > now() AS is_valid
        FROM v9.partnership_inquiries
        WHERE email_token_hash = \${tokenHash}
          AND email_verified_at IS NULL
        LIMIT 1
      `;
      const row = rowsFromResult<{ is_valid: boolean }>(result)[0];
      isPending = Boolean(row);
      isValid = Boolean(row?.is_valid);
    } catch {
      failed = true;
    }
  }

  return (
    <main className="sb-shell max-w-2xl py-12">
      <section className="rounded-[18px] border border-line bg-white p-5 shadow-[0_18px_48px_-34px_rgba(20,50,30,0.35)] sm:p-7">
        <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-primary-700">Srikandi Buana · Penjajakan kelembagaan</p>
        {isValid ? (
          <>
            <h1 className="mt-3 font-display text-[25px] font-extrabold text-ink">Konfirmasi verifikasi email</h1>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Anda membuka tautan verifikasi untuk kontak pengajuan kerja sama. Tekan tombol berikut untuk mengonfirmasi bahwa Anda memiliki akses ke alamat email ini. Halaman dibuka tanpa mengonsumsi token.
            </p>
            <div className="mt-4 rounded-xl bg-[var(--sb-primary-50)] p-4 text-[11px] leading-relaxed text-ink2">
              Tautan hanya berlaku 48 jam dan sekali pakai. Verifikasi email membuktikan kendali atas inbox, bukan jabatan, mandat, kewenangan lembaga, atau persetujuan kerja sama.
            </div>
            <form action={verifyPartnershipInquiryEmail} className="mt-5">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="sb-btn sb-btn-primary min-h-11">Konfirmasi dan verifikasi email</button>
            </form>
          </>
        ) : isPending ? (
          <>
            <h1 className="mt-3 font-display text-[25px] font-extrabold text-ink">Tautan verifikasi kedaluwarsa</h1>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              Token sebelumnya sudah melewati masa berlaku 48 jam. Anda dapat meminta tautan baru untuk alamat email yang sama tanpa membuat pengajuan baru.
            </p>
            <form action={resendPartnershipInquiryVerificationByToken} className="mt-5">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="sb-btn sb-btn-primary min-h-11">Kirim tautan verifikasi baru</button>
            </form>
            <p className="mt-3 text-[10.5px] leading-relaxed text-muted2">Pengiriman ulang dibatasi satu kali setiap 2 menit. Tautan lama akan digantikan dan tautan baru berlaku 48 jam.</p>
          </>
        ) : (
          <>
            <h1 className="mt-3 font-display text-[25px] font-extrabold text-ink">{failed ? "Verifikasi belum dapat dibaca" : "Tautan tidak berlaku"}</h1>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              {failed
                ? "Layanan verifikasi sedang tidak tersedia. Tidak ada perubahan status yang dilakukan. Coba kembali atau hubungi Sekretariat."
                : "Tautan sudah digunakan, kedaluwarsa dan tidak dapat diperbarui dari token ini, atau tidak tercatat. Jika email telah berhasil diverifikasi, tidak diperlukan tindakan tambahan."}
            </p>
          </>
        )}
        <div className="mt-6 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
          Email terverifikasi tidak otomatis menjadikan lembaga mitra aktif. Pemeriksaan mandat, kewenangan, cakupan wilayah, dan persetujuan organisasi tetap dilakukan terpisah.
        </div>
        <Link href="/kemitraan" className="mt-4 inline-block text-[11px] font-semibold text-primary-700 underline">Kembali ke informasi kemitraan</Link>
      </section>
    </main>
  );
}
