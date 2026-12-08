import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, ToggleLeft, Menu, PanelsTopLeft, FileText } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, SummaryStrip, Notice } from "@/components/ui";
import { PublicSiteSettingsEditor } from "@/components/studio/public-site-settings-editor";
import { PublicPoliciesEditor } from "@/components/studio/public-policies-editor";
import { LoginPageContentEditor } from "@/components/studio/login-page-content-editor";
import { WebsitePagesManager } from "@/components/studio/website-pages-manager";
import { getStudioWebsiteSettings, listWebsitePages } from "@/lib/studio-website";

export const metadata: Metadata = { title: "Website Studio" };

export default async function WebsiteStudio() {
  const [loaded, pages] = await Promise.all([getStudioWebsiteSettings(), listWebsitePages()]);
  if (!loaded.ok) return <div className="pb-10">
    <PageHeader eyebrow="Website Studio" title="Konfigurasi tidak dapat dimuat" description="Editor dikunci agar konfigurasi tersimpan tidak tertimpa nilai bawaan." />
    <Notice tone="danger" title="Koneksi konfigurasi organisasi gagal">Tidak ada perubahan yang disimpan. Periksa koneksi database lalu <a href="/studio/website" className="underline">coba muat ulang</a>.</Notice>
  </div>;
  const { settings, policySettings, loginContent, savedKeys } = loaded;
  const storageLabel = (key: string) => savedKeys.includes(key) ? "Konfigurasi tersimpan" : "Nilai awal · belum disimpan";
  const activeFeatures = Object.values(settings.features).filter(Boolean).length;
  const menuCount = settings.navigation.groups.filter((group) => group.enabled).length;
  const footerCount = settings.footer.groups.filter((group) => group.enabled).length;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Website Studio"
        title="Pengaturan situs publik"
        description="Kelola identitas, konten utama, menu, halaman, dan cara orang menghubungi organisasi — semuanya dari satu tempat."
        actions={<div className="flex flex-wrap items-center gap-2"><Link href="/studio/website?baru=1#cms" className="sb-btn sb-btn-primary">Halaman baru <FileText size={13} /></Link><Link href="/" className="sb-btn sb-btn-outline">Lihat website <ArrowUpRight size={13} /></Link></div>}
      />
      <nav aria-label="Bagian Website Studio" className="mb-4 flex flex-wrap gap-2">
        {[["konfigurasi", "Identitas & Menu"], ["cms", "Halaman Website"], ["halaman-masuk", "Halaman Login"], ["kebijakan", "Dokumen & kebijakan"]].map(([id, label]) => <a key={id} href={`#${id}`} className="sb-btn sb-btn-outline min-h-11">{label}</a>)}
      </nav>
      <p className="mb-4 text-xs leading-relaxed text-muted">Pengaturan di halaman ini mengikuti organisasi Anda. Tekan simpan di tiap bagian untuk langsung menerapkan perubahan. Tautan lihat website membuka situs publik organisasi Anda sendiri.</p>
      <section id="konfigurasi" className="scroll-mt-24"><Card>
        <CardHeader title="Konfigurasi website" subtitle="Perubahan tersimpan bersama untuk organisasi dan dicatat pada riwayat perubahan." action={<Badge tone={savedKeys.includes("public_site") ? "success" : "warning"}>{storageLabel("public_site")}</Badge>} />
        <div className="p-3 sm:p-4">
          <PublicSiteSettingsEditor initialSettings={settings} />
        </div>
      </Card></section>
      <section id="cms" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="Halaman Website" subtitle="Buat dan ubah halaman untuk situs publik. Setiap perubahan tersimpan dalam riwayat yang bisa dikembalikan. Halaman yang sudah tayang dapat dibuka semua orang, yang belum tayang hanya tampil di sini." action={<Badge tone={pages ? "success" : "warning"}>{pages ? `${pages.length} halaman` : "Data tidak tersedia"}</Badge>} />
        <div className="p-3 sm:p-4">
          {pages ? (
            <Suspense fallback={null}><WebsitePagesManager pages={pages} /></Suspense>
          ) : (
            <Notice tone="danger" title="Data halaman tidak dapat dimuat">Daftar halaman CMS dikunci sampai koneksi database pulih. Tidak ada perubahan yang hilang.</Notice>
          )}
        </div>
      </Card></section>
      <section id="halaman-masuk" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="Tampilan Halaman Login" subtitle="Atur judul, sapaan, gambar, dan teks pada halaman login. Perubahan hanya soal tampilan — cara masuk dan keamanan akun tetap sama." action={<Badge tone={savedKeys.includes("login_page_content") ? "success" : "warning"}>{storageLabel("login_page_content")}</Badge>} />
        <div className="p-3 sm:p-4">
          <LoginPageContentEditor initialContent={loginContent} />
        </div>
      </Card></section>
      <section id="kebijakan" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="Dokumen & kebijakan utama" subtitle="Kelola legalitas situs, syarat penggunaan, privasi, cookie, keamanan, hak data, publikasi, pengaduan, dan pernyataan layanan." action={<Badge tone={savedKeys.includes("public_policies") ? "success" : "warning"}>{storageLabel("public_policies")}</Badge>} />
        <div className="p-3 sm:p-4">
          <PublicPoliciesEditor initialSettings={policySettings} />
        </div>
      </Card></section>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <div className="text-[12px] font-semibold text-ink">Kontrol fitur publik</div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">Fitur publik dapat ditampilkan atau disembunyikan tanpa menghapus data operasional. Pengelolaan produk, transaksi, dan persediaan internal tidak ikut dimatikan oleh sakelar Produk publik.</p>
        </Card>
        <Card className="p-4">
          <div className="text-[12px] font-semibold text-ink">Batas keamanan</div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">Pengaturan ini hanya mengubah presentasi situs publik dan tautan. Autentikasi, izin pengguna, keuangan, persetujuan, serta audit operasional tetap mengikuti aturan server dan tidak dapat dimatikan dari sini.</p>
        </Card>
      </div>

      <SummaryStrip
        title="Ringkasan konfigurasi situs"
        subtitle="Angka ringkas dengan arah tindak lanjut — sunting melalui panel konfigurasi di atas."
        items={[
          { label: "Fitur publik aktif", value: activeFeatures, note: "Dari seluruh kontrol fitur", href: "#konfigurasi", action: "Atur kontrol fitur" },
          { label: "Kelompok navigasi", value: menuCount, note: "Header / mega-menu", href: "#konfigurasi", action: "Atur kelompok navigasi" },
          { label: "Kelompok footer", value: footerCount, note: "Tautan ringkas di footer", href: "#konfigurasi", action: "Atur tautan footer" },
        ]}
      />
    </div>
  );
}
