import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";

export const metadata: Metadata = {
  title: "Gabung Srikandi Buana",
  robots: { index: false, follow: false },
};

/**
 * Pintu lama /gabung — mengarahkan ke split page /masuk (mode Daftar).
 * Tidak ada halaman/antarmuka tambahan: sakelar Daftar | Masuk hanya ada
 * di kartu split page /masuk.
 */
export default async function GabungPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.membershipInterest) notFound();
  redirect("/masuk?mode=daftar");
}
