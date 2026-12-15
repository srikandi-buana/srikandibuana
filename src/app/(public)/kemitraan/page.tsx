import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { ArrowRight, Handshake, ShieldCheck } from "lucide-react";
import { Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";
import { PartnershipInquiryForm } from "@/components/partnership-inquiry-form";

export const metadata: Metadata = {
  title: "Kemitraan",
  description: "Mari berkolaborasi dengan Srikandi Buana — pelajari bidang kerja sama dan cara mengajukannya.",
};

const discussionAreas = [
  ["Pendampingan teknis", "Dari kebun hingga panen, kami dampingi agar hasil semakin baik."],
  ["Pelatihan dan pemberdayaan", "Mengasah keterampilan, kepemimpinan, dan kemampuan berusaha anggota."],
  ["Pemasaran hasil", "Membuka jalan bagi pembelian hasil kebun dengan kesepakatan yang jelas."],
  ["Program dan hibah", "Dukungan program dengan sasaran dan laporan yang jelas."],
  ["Riset dan pembelajaran", "Kegiatan bersama yang menjaga data dan kenyamanan anggota."],
];

export default async function KemitraanPage() {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.partnerships) notFound();
  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Kemitraan"
        title="Kerja sama yang jelas dan saling menghormati."
        description="Srikandi Buana terbuka untuk usulan kolaborasi dari Anda. Setiap kerja sama kami tinjau dengan saksama dan kami tuangkan dalam kesepakatan yang jelas sebelum diresmikan."
      />

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Ruang diskusi" action={<Handshake size={16} className="text-muted2" />} />
          <div className="divide-y divide-line">
            {discussionAreas.map(([title, detail]) => (
              <div key={title} className="px-4 py-3">
                <div className="text-[12px] font-semibold text-ink">{title}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{detail}</p>
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Tahapan pengajuan" action={<ShieldCheck size={16} className="text-muted2" />} />
            <ol className="space-y-3 px-4 py-4 text-[11.5px] text-ink2">
              {[
                "Ceritakan profil lembaga Anda dan tujuan kerja sama yang diusulkan.",
                "Pengurus kami meninjau kesesuaian, manfaat, dan batas data yang perlu dibagikan.",
                "Lingkup kerja, sumber daya, dan tanggung jawab kita bahas bersama.",
                "Kerja sama kami umumkan setelah dokumen resmi disepakati.",
              ].map((item, index) => (
                <li key={item} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-paper text-[10px] font-bold text-ink2">{index + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Notice tone="warning" title="Daftar mitra belum dibuka untuk publik">
            Nama mitra dan rincian kerja sama akan kami tampilkan di sini setelah aturan publikasinya siap. Sampai saat itu, kami menjaga kerahasiaan mitra kami.
          </Notice>
        </div>
      </div>

      <Card className="mt-5 p-5">
        <EmptyState
          title="Belum ada kemitraan yang tampil"
          body="Kemitraan yang sudah kami sepakati akan tampil di sini setelah siap dibagikan kepada Anda."
        />
      </Card>

      <div id="ajukan" className="mt-5 scroll-mt-24">
        <Card className="p-5">
          <CardHeader title="Ajukan penjajakan kerja sama" subtitle="Isi formulir berikut — kami mengirim tautan verifikasi ke email kontak Anda (48 jam, sekali pakai)." />
          <div className="mt-2">
            <PartnershipInquiryForm />
          </div>
        </Card>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="#ajukan" className="sb-btn sb-btn-primary">Ajukan pembicaraan kemitraan <ArrowRight size={13} /></Link>
        <Link href="/kontak?tujuan=kemitraan" className="sb-btn sb-btn-outline">Hubungi lewat kanal kontak</Link>
        <Link href="/dokumen" className="sb-btn sb-btn-outline">Lihat dokumen publik</Link>
      </div>
    </div>
  );
}
