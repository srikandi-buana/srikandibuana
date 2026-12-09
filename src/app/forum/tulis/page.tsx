import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mulai Diskusi", robots: { index: false, follow: false } };

/**
 * Input topik baru pindah ke popup "Mulai Diskusi" di halaman forum
 * (2026-12-09). Rute lama dipertahankan sebagai pengalihan agar tautan lama
 * tetap berakhir di ruang diskusi yang sama.
 */
export default function ForumTulisPage() {
  redirect("/forum");
}
