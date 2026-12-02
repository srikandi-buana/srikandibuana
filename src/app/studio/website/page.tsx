import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, ToggleLeft, Menu, PanelsTopLeft, FileText } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatCard, Notice } from "@/components/ui";
import { PublicSiteSettingsEditor } from "@/components/studio/public-site-settings-editor";
import { PublicPoliciesEditor } from "@/components/studio/public-policies-editor";
import { LoginPageContentEditor } from "@/components/studio/login-page-content-editor";
import { WebsitePagesManager } from "@/components/studio/website-pages-manager";
import { getStudioWebsiteSettings, listWebsitePages } from "@/lib/studio-website";

export const metadata: Metadata = { title: "Studio Situs Web" };

export default async function WebsiteStudio() {
  const [loaded, pages] = await Promise.all([getStudioWebsiteSettings(), listWebsitePages()]);
  if (!loaded.ok) return <div className="pb-10">
    <PageHeader eyebrow="Studio Situs Web" title="Konfigurasi tidak dapat dimuat" description="Editor dikunci agar konfigurasi tersimpan tidak tertimpa nilai bawaan." />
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
        eyebrow="Studio Situs Web"
        title="Pengaturan situs publik"
        description="Kelola identitas, konten utama, fitur publik, navigasi, kaki halaman, dan kanal komunikasi organisasi dari satu tempat."
        actions={<div className="flex flex-wrap items-center gap-2"><Link href="/studio/website?baru=1#cms" className="sb-btn sb-btn-primary">Halaman baru <FileText size={13} /></Link><Link href="/" className="sb-btn sb-btn-outline">Lihat situs web <ArrowUpRight size={13} /></Link></div>}
      />
      <nav aria-label="Bagian Studio Situs Web" className="mb-4 flex flex-wrap gap-2">
        {[["konfigurasi", "Identitas & navigasi"], ["cms", "CMS & revisi halaman"], ["halaman-masuk", "Halaman masuk"], ["kebijakan", "Dokumen & kebijakan"]].map(([id, label]) => <a key={id} href={`#${id}`} className="sb-btn sb-btn-outline min-h-11">{label}</a>)}
      </nav>
      <p className="mb-4 text-xs leading-relaxed text-muted">Penyunting data mengikuti organisasi akun aktif. Simpan pada masing-masing bagian untuk menerbitkan perubahan; belum ada tahap draf atau pratinjau terpisah. Tautan situs web membuka situs publik utama, bukan pratinjau organisasi lain.</p>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Fitur publik aktif" value={activeFeatures} note="Dari seluruh kontrol fitur" tone="success" icon={<ToggleLeft size={16} />} />
        <StatCard label="Kelompok navigasi" value={menuCount} note="Header / mega-menu" tone="info" icon={<Menu size={16} />} />
        <StatCard label="Kelompok kaki halaman" value={footerCount} note="Tautan ringkas di kaki halaman" tone="neutral" icon={<PanelsTopLeft size={16} />} />
      </div>
      <section id="konfigurasi" className="scroll-mt-24"><Card>
        <CardHeader title="Konfigurasi situs web" subtitle="Perubahan tersimpan bersama untuk organisasi dan dicatat pada jejak audit." action={<Badge tone={savedKeys.includes("public_site") ? "success" : "warning"}>{storageLabel("public_site")}</Badge>} />
        <div className="p-3 sm:p-4">
          <PublicSiteSettingsEditor initialSettings={settings} />
        </div>
      </Card></section>
      <section id="cms" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="CMS & revisi halaman" subtitle="Kelola halaman khusus situs publik beserta riwayat revisinya. Halaman terbit dapat dibaca di /alamat-halaman; halaman draf hanya tampil di sini." action={<Badge tone={pages ? "success" : "warning"}>{pages ? `${pages.length} halaman` : "Data tidak tersedia"}</Badge>} />
        <div className="p-3 sm:p-4">
          {pages ? (
            <Suspense fallback={null}><WebsitePagesManager pages={pages} /></Suspense>
          ) : (
            <Notice tone="danger" title="Data halaman tidak dapat dimuat">Daftar halaman CMS dikunci sampai koneksi database pulih. Tidak ada perubahan yang hilang.</Notice>
          )}
        </div>
      </Card></section>
      <section id="halaman-masuk" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="Teks halaman masuk" subtitle="Kelola judul, pengantar, label formulir, catatan keamanan, dan poin manfaat pada halaman /masuk. Perubahan tidak mengubah mekanisme autentikasi." action={<Badge tone={savedKeys.includes("login_page_content") ? "success" : "warning"}>{storageLabel("login_page_content")}</Badge>} />
        <div className="p-3 sm:p-4">
          <LoginPageContentEditor initialContent={loginContent} />
        </div>
      </Card></section>
      <section id="kebijakan" className="scroll-mt-24"><Card className="mt-4">
        <CardHeader title="Dokumen & kebijakan utama" subtitle="Kelola legalitas situs, syarat penggunaan, privasi, kukis, keamanan, hak data, publikasi, pengaduan, dan pernyataan layanan." action={<Badge tone={savedKeys.includes("public_policies") ? "success" : "warning"}>{storageLabel("public_policies")}</Badge>} />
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
    </div>
  );
}
