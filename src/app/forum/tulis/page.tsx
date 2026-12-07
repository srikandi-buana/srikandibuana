import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentForumUser, getForumLandingData } from "@/lib/community-forum";
import { ForumTulisForm } from "@/components/forum-tulis-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mulai Diskusi", robots: { index: false, follow: false } };

/**
 * Halaman menulis topik baru. Hanya Anggota Komunitas (Kontributor/KMT-) yang
 * boleh berdiskusi — satu pintu masuk (docs/ARSITEKTUR-KOMUNITAS.md).
 */
export default async function ForumTulisPage() {
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  const data = await getForumLandingData();

  return (
    <div className="sb-shell py-10">
      <Link href="/forum" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Kembali ke Forum
      </Link>
      <h1 className="mt-4 font-display text-[26px] font-extrabold text-ink">Mulai Diskusi</h1>
      <p className="mt-1.5 max-w-[560px] text-[13px] text-muted">
        {user.isAnggota
          ? `Anda berdiskusi sebagai ${user.name}. Sampaikan pertanyaan atau pengalaman Anda untuk komunitas.`
          : "Diskusi terbuka untuk Kontributor (anggota komunitas). Setelah mengirim, Anda otomatis tercatat sebagai Anggota Komunitas."}
      </p>
      <div className="mt-6 max-w-[640px]">
        <ForumTulisForm kategori={data.kategori.map((k) => ({ slug: k.slug, nama: k.nama }))} />
      </div>
    </div>
  );
}
