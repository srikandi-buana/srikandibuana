import type { PublicSiteSettings } from "@/lib/site-settings-schema";
import { Search, ArrowRight, ShieldCheck, MapPin, Instagram, Facebook, Youtube, Mail, MessageCircle } from "lucide-react";

/**
 * Shell khas aplikasi Forum (header + footer sendiri) — mengikuti referensi
 * desain "Forum Srikandi Buana" (2026-12-06). Forum adalah aplikasi tersendiri
 * dengan landing page sendiri (docs/ARSITEKTUR-KOMUNITAS.md).
 *
 * Prinsip data: tata letak meniru referensi, tetapi IDENTITAS & KONTAK
 * diambil dari pengaturan situs nyata (getPublicSiteSettings) — tidak ada
 * alamat/telepon contoh yang diklaim sebagai data organisasi.
 */

const NAV_ITEMS = [
  { label: "Beranda", href: "/" },
  { label: "Forum", href: "/forum", active: true },
  { label: "Diskusi", href: "/forum#diskusi" },
  { label: "Kegiatan", href: "/kegiatan" },
  // Halaman aplikasi komunitas yang menyusul (fitur & layanan tersendiri).
  { label: "Pengetahuan", href: "#" },
  { label: "Pengumuman", href: "#" },
  { label: "Layanan", href: "#" },
];

export function ForumHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--sb-border)] bg-white">
      <div className="mx-auto flex h-[64px] max-w-[1240px] items-center gap-4 px-4 sm:px-6">
        <a href="/forum" className="flex shrink-0 items-center" aria-label="Forum Srikandi Buana">
          <img src="/brand/wordmark-alpha.png" alt="Srikandi Buana" className="h-9 w-auto object-contain object-left" />
        </a>
        <nav className="hidden flex-1 items-center justify-center gap-1 lg:flex" aria-label="Navigasi forum">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className={`rounded-full px-3.5 py-2 text-[13.5px] font-semibold transition ${
                item.active
                  ? "bg-[var(--sb-primary-100)] text-[var(--sb-primary-800)]"
                  : "text-[var(--sb-ink-2)] hover:bg-[var(--sb-surface-2)]"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a
            href="#diskusi"
            className="hidden items-center gap-1.5 rounded-full border border-[var(--sb-border-strong)] px-3.5 py-2 text-[13px] font-semibold text-[var(--sb-ink-2)] hover:bg-[var(--sb-surface-2)] sm:inline-flex"
          >
            <Search className="h-4 w-4" aria-hidden /> Cari
          </a>
          <a
            href="/kontak"
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sb-primary-700)] px-4 py-2 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-800)]"
          >
            Hubungi kami <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
          <a
            href="/masuk"
            aria-label="Masuk ke akun"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--sb-border-strong)] text-[var(--sb-primary-700)] hover:bg-[var(--sb-primary-50)]"
          >
            <ShieldCheck className="h-4.5 w-4.5" aria-hidden />
          </a>
        </div>
      </div>
    </header>
  );
}

const FOOTER_LINKS_A = [
  { label: "Beranda", href: "/" },
  { label: "Tentang Kami", href: "/profil" },
  { label: "Diskusi", href: "/forum#diskusi" },
  { label: "Pengetahuan", href: "#" },
];
const FOOTER_LINKS_B = [
  { label: "Kegiatan", href: "/kegiatan" },
  { label: "Kontak", href: "/kontak" },
];

function SocialIcon({ platform }: { platform: string }) {
  const cls = "h-4 w-4";
  if (platform === "instagram") return <Instagram className={cls} aria-hidden />;
  if (platform === "facebook") return <Facebook className={cls} aria-hidden />;
  if (platform === "youtube") return <Youtube className={cls} aria-hidden />;
  if (platform === "whatsapp") return <MessageCircle className={cls} aria-hidden />;
  return <Mail className={cls} aria-hidden />;
}

export function ForumFooter({ settings }: { settings: PublicSiteSettings }) {
  const contact = settings.contact;
  const websiteHost = (() => {
    try {
      return new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").host;
    } catch {
      return "srikandibuana.vercel.app";
    }
  })();
  return (
    <footer className="bg-[var(--sb-forest)] text-white">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.2fr_1fr_1.2fr]">
        <div>
          <img src="/brand/wordmark-on-dark.png" alt={settings.identity.siteName} className="h-10 w-auto object-contain object-left" />
          <p className="mt-4 max-w-[280px] text-[13.5px] leading-relaxed text-white/80">
            Bersama, kita wujudkan pertanian yang mandiri, berdaya, dan berkelanjutan.
          </p>
          <p className="mt-6 text-[12px] text-white/60">
            © {new Date().getFullYear()} {settings.identity.siteName}. Semua hak dilindungi.
          </p>
        </div>
        <nav className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[13.5px] text-white/85" aria-label="Tautan footer">
          <ul className="space-y-2.5">
            {FOOTER_LINKS_A.map((l) => (
              <li key={l.label}><a href={l.href} className="hover:text-[var(--sb-accent-100)]">{l.label}</a></li>
            ))}
          </ul>
          <ul className="space-y-2.5">
            {FOOTER_LINKS_B.map((l) => (
              <li key={l.label}><a href={l.href} className="hover:text-[var(--sb-accent-100)]">{l.label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="text-[13px] leading-relaxed text-white/85">
          <p className="font-bold text-white">{settings.identity.siteName}</p>
          {contact.address ? (
            <p className="mt-2 flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-white/60" aria-hidden />
              <span>{contact.address}</span>
            </p>
          ) : null}
          {contact.email ? (
            <p className="mt-1.5">Email: <a href={`mailto:${contact.email}`} className="underline decoration-white/25 underline-offset-4 hover:text-[var(--sb-accent-100)]">{contact.email}</a></p>
          ) : null}
          <p className="mt-1.5">Website: {websiteHost}</p>
          {contact.whatsapp ? (
            <p className="mt-1.5">WhatsApp: {contact.whatsapp}</p>
          ) : contact.phone ? (
            <p className="mt-1.5">Telepon: {contact.phone}</p>
          ) : null}
          {settings.socials.some((social) => social.enabled && social.href) ? (
            <div className="mt-4 flex items-center gap-2.5">
              {settings.socials.filter((social) => social.enabled && social.href).map((social) => (
                <a
                  key={social.id}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={social.platform}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <SocialIcon platform={social.platform} />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
