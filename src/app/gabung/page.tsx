import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getLoginPageContent } from "@/lib/login-page-content";
import { DaftarMasukPopup } from "@/components/daftar-masuk-popup";

export const metadata: Metadata = {
  title: "Gabung Srikandi Buana",
  description: "Daftar dan masuk Srikandi Buana — satu pintu untuk akun dan komunitas.",
};

/**
 * Pintu pendaftaran gabungan: satu popup dengan sakelar mode Daftar | Masuk.
 * Daftar = data + kata sandi + S&K → pencatatan komunitas + akun sekaligus.
 */
export default async function GabungPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.membershipInterest) notFound();

  const loginContent = await getLoginPageContent();

  return (
    <main className="sb-page">
      <section className="sb-section">
        <div className="sb-wrap">
          <div className="mx-auto max-w-lg text-center">
            <p className="sb-eyebrow">Gabung</p>
            <h1 className="sb-h1">Daftar &amp; masuk Srikandi Buana</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink2">
              Satu pintu untuk akun dan komunitas.
            </p>
            <div className="mt-6 flex justify-center">
              <DaftarMasukPopup initialMode="daftar" autoOpen loginContent={loginContent} />
            </div>
            <p className="mt-10 text-[11.5px] leading-relaxed text-muted">
              Pencatatan komunitas belum menjadikan Anda anggota organisasi.{" "}
              <Link href="/syarat" className="underline underline-offset-2 hover:text-primary-700">
                Syarat &amp; Ketentuan
              </Link>
              {" · "}
              <Link href="/pendaftaran" className="underline underline-offset-2 hover:text-primary-700">
                Langkah lanjutan
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
