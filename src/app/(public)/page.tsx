import { excerptFromRichHtml } from "@/lib/rich-text";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight, CalendarDays, FileCheck2, GraduationCap, LayoutGrid,
  Package, ShieldCheck, Sprout, Store, Users, Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge, Card, EmptyState, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadPublicData } from "@/lib/public-data";
import { loadKatalogProduk } from "@/lib/produk-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { formatDateFull, formatIDR } from "@/lib/format";
import { DashboardArt } from "@/components/dashboard-art";
import { PublicHomeHero } from "@/components/public-home-hero";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getIdentity } from "@/lib/session";
import { MessagesSquare } from "lucide-react";
import { loadStatistikKomunitas } from "@/lib/komunitas-feed";
import { JsonLd } from "@/components/json-ld";
import {
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  jsonLdGraph,
} from "@/lib/public-jsonld";

export const dynamic = "force-dynamic";
const SITE_ORIGIN = new URL(process.env.APP_URL || "https://srikandibuana.vercel.app").origin;
export const metadata: Metadata = {
  title: "Beranda",
  alternates: { canonical: "/" },
};

interface PublicOrganization {
  legal_name: string;
  short_name: string;
  legal_status: string;
  address: string | null;
}
interface PublicField {
  field_key: string;
  name: string;
  short_name: string;
  mandate: string | null;
}
interface PublicProduct {
  id: string;
  slug: string;
  product_name: string;
  category_label: string | null;
  unit_label: string;
  selling_price: string;
  producer_label: string | null;
  description: string | null;
}
interface PublicActivity {
  id: string;
  title: string;
  field_name: string;
  activity_date: string;
  start_time: string | null;
  location: string | null;
}

const CAPABILITY_ITEMS: { icon: LucideIcon; label: string; subtitle: string }[] = [
  { icon: LayoutGrid, label: "Organisasi", subtitle: "Rapi" },
  { icon: Users, label: "Keanggotaan", subtitle: "Terpercaya" },
  { icon: CalendarDays, label: "Kegiatan", subtitle: "Berkelanjutan" },
  { icon: Wallet, label: "Keuangan", subtitle: "Transparan" },
  { icon: FileCheck2, label: "Dokumen", subtitle: "Tersimpan rapi" },
  { icon: ShieldCheck, label: "Keamanan", subtitle: "Terjaga" },
];

const MODULES = [
  { icon: Users, title: "Keanggotaan", desc: "Pendaftaran, verifikasi, dan data anggota." },
  { icon: CalendarDays, title: "Agenda & kegiatan", desc: "Perencanaan serta pelaksanaan kegiatan lapangan." },
  { icon: Wallet, title: "Keuangan", desc: "Jurnal, persetujuan, dan laporan yang dibatasi hak akses." },
  { icon: Sprout, title: "Pertanian & produksi", desc: "Data lahan, kegiatan, dan catatan produksi." },
  { icon: GraduationCap, title: "Pelatihan", desc: "Sesi, peserta, dan pelaksanaan pelatihan." },
  { icon: Store, title: "Usaha & kemitraan", desc: "Produk, persediaan, pelanggan, dan pesanan." },
];

const FIELD_ICONS = {
  organisasi: Users,
  pertanian: Sprout,
  pelatihan: GraduationCap,
  usaha: Store,
};

function priceLabel(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? formatIDR(amount)
    : "Hubungi kami";
}

export default async function HomePage() {
  const [settings, identity] = await Promise.all([getPublicSiteSettings(), getIdentity()]);
  const loaded = await loadPublicData(
    "home-public-summary",
    async () => {
      const sql = getV9Sql();
      const [organizationResult, fieldsResult, productsResult, activitiesResult] = await Promise.all([
        sql`
          SELECT legal_name, short_name, legal_status, address
          FROM v9.organizations
          WHERE slug = 'srikandi-buana'
            AND status = 'active'
          LIMIT 1
        `,
        sql`
          SELECT
            application.field_key,
            application.name,
            application.short_name,
            application.mandate
          FROM v9.field_applications AS application
          INNER JOIN v9.organizations AS organization
            ON organization.id = application.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND application.is_enabled = true
          ORDER BY application.display_order, application.name
          LIMIT 8
        `,
        settings.home.products && settings.features.productCatalogue ? loadKatalogProduk({ limit: 4 }) : Promise.resolve([]),
        settings.home.activities && settings.features.activities ? sql`
          SELECT
            activity.id::text AS id,
            activity.title,
            application.short_name AS field_name,
            activity.activity_date::text AS activity_date,
            to_char(activity.start_time, 'HH24:MI') AS start_time,
            activity.location
          FROM v9.field_activities AS activity
          INNER JOIN v9.organizations AS organization
            ON organization.id = activity.organization_id
          INNER JOIN v9.field_applications AS application
            ON application.organization_id = activity.organization_id
            AND application.field_key = activity.field_key
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND activity.open_to_public = true
            AND activity.status IN ('scheduled','in_progress')
            AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
          ORDER BY activity.activity_date, activity.start_time NULLS FIRST
          LIMIT 3
        ` : Promise.resolve([]),
      ]);
      return {
        organization: rowsFromResult<PublicOrganization>(organizationResult)[0] ?? null,
        fields: rowsFromResult<PublicField>(fieldsResult),
        products: productsResult as PublicProduct[],
        activities: rowsFromResult<PublicActivity>(activitiesResult),
      };
    },
    {
      organization: null as PublicOrganization | null,
      fields: [] as PublicField[],
      products: [] as PublicProduct[],
      activities: [] as PublicActivity[],
    },
  );

  const organization = loaded.data.organization;
  const fields = loaded.data.fields;
  const products = settings.home.products && settings.features.productCatalogue ? loaded.data.products : [];
  const activities = settings.home.activities && settings.features.activities ? loaded.data.activities : [];

  let statistikSosial: Awaited<ReturnType<typeof loadStatistikKomunitas>> | null = null;
  try {
    statistikSosial = await loadStatistikKomunitas();
  } catch {
    statistikSosial = null;
  }

  // Structured data (G6) — cermin data yang SUDAH tampil di halaman ini:
  // identitas dari settings + baris organisasi DB; kontak hanya bila terisi;
  // sameAs hanya tautan sosial yang TAMPIL di footer. Tanpa field karangan.
  const legalName = organization?.legal_name ?? settings.identity.siteName;
  const alternateName = organization?.short_name ?? settings.identity.siteName;
  const sameAsSosial = settings.footer.showSocial
    ? settings.socials.filter((social) => social.enabled).map((social) => social.href)
    : [];
  const berandaJsonLd = jsonLdGraph([
    buildOrganizationJsonLd({
      origin: SITE_ORIGIN,
      legalName,
      alternateName: alternateName !== legalName ? alternateName : null,
      logoUrl: settings.identity.logoUrl || null,
      address: organization?.address || settings.contact.address || null,
      email: settings.contact.email || null,
      telephone: settings.contact.phone || null,
      sameAs: sameAsSosial,
    }),
    buildWebsiteJsonLd({ origin: SITE_ORIGIN, name: settings.identity.siteName }),
  ]);

  return (
    <div className="bg-white">
      <JsonLd data={berandaJsonLd} />
      <PublicHomeHero settings={settings} user={identity ? { name: identity.name, home: identity.home } : null} />

      <section hidden={!settings.home.capabilities} className="border-y border-line bg-white">
        <div className="sb-shell">
          <ul className="grid grid-cols-2 divide-line sm:grid-cols-3 md:grid-cols-6 md:divide-x">
            {CAPABILITY_ITEMS.map(({ icon: Icon, label, subtitle }) => (
              <li key={String(label)} className="flex flex-col items-center gap-2 px-3 py-[clamp(1.1rem,2.8vh,2rem)] text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--sb-primary-50)] text-primary-700">
                  <Icon size={20} strokeWidth={1.9} aria-hidden />
                </span>
                <div className="text-[12px] font-semibold leading-tight text-ink">
                  {label}<br /><span className="font-medium text-[var(--sb-muted)]">{subtitle}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section hidden={!settings.home.capabilities} className="sb-shell py-[clamp(2.25rem,6.2vh,5rem)]">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary-700">Satu tempat untuk semua</div>
            <h2 className="font-display text-[30px] leading-[1.15] text-ink sm:text-[36px]">Mengurus organisasi terasa lebih ringan.</h2>
          </div>
          <p className="max-w-[46ch] text-[13.5px] leading-relaxed text-[var(--sb-muted)]">
            Semua data tersusun rapi di tempatnya, dan Anda selalu
            melihat ringkasan yang paling berguna untuk tugas Anda.
          </p>
        </div>
        <div className="grid items-center gap-8 lg:grid-cols-[1.25fr_1fr]">
          <DashboardArt className="h-auto w-full" />
          <div>
            <ul className="space-y-3">
              {[
                ["Selalu tepat dan terbaru", "Catatan anggota, kegiatan, keuangan, dan usaha dikelola langsung oleh tim yang paling memahaminya."],
                ["Aman dan teratur", "Setiap orang hanya melihat dan mengerjakan bagian yang menjadi tugasnya."],
                ["Tidak ada yang terlewat", "Setiap perubahan penting tersimpan dalam riwayat yang bisa ditelusuri kembali."],
              ].map(([title, note]) => (
                <li key={title} className="flex items-start gap-3 rounded-[14px] border border-line bg-white p-4">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-primary-700" aria-hidden />
                  <span>
                    <span className="block text-[13px] font-semibold text-ink">{title}</span>
                    <span className="mt-1 block text-[12px] leading-relaxed text-[var(--sb-muted)]">{note}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <Link href="/profil" className="sb-btn sb-btn-primary !px-6 !py-3 text-[13.5px]">
                Kenali organisasi kami <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section hidden={!settings.home.fields} className="bg-[var(--sb-canvas)] py-[clamp(2.25rem,6.2vh,5rem)]">
        <div className="sb-shell">
          <div className="mx-auto mb-9 max-w-2xl text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-primary-700 shadow-sm">
              Bidang kegiatan
            </div>
            <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[34px]">Inilah bidang-bidang yang kami geluti.</h2>
          </div>
          {loaded.unavailable ? (
            <PublicDataUnavailable resource="Data bidang" retryHref="/" />
          ) : fields.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {fields.map((field) => {
                const Icon = FIELD_ICONS[field.field_key as keyof typeof FIELD_ICONS] ?? LayoutGrid;
                return (
                  <article key={field.field_key} className="rounded-[18px] border border-line bg-white p-5 shadow-[var(--sb-shadow)]">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--sb-primary-50)] text-primary-700">
                      <Icon size={19} />
                    </span>
                    <h3 className="mt-3 text-[14px] font-bold text-ink">{field.name}</h3>
                    {field.mandate ? <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--sb-muted)]">{excerptFromRichHtml(field.mandate)}</p> : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <Card className="px-5 py-8">
              <EmptyState title="Belum ada bidang yang tampil" body="Informasi bidang akan hadir di sini setelah lengkap." />
            </Card>
          )}
        </div>
      </section>

      <section hidden={!settings.home.activities || !settings.features.activities} className="bg-[var(--sb-primary-900)] py-[clamp(2rem,5.6vh,4.5rem)] text-white">
        <div className="sb-shell">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary-300">Agenda untuk Anda</div>
              <h2 className="font-display text-[28px] leading-tight text-white sm:text-[32px]">Kegiatan yang bisa Anda ikuti.</h2>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/kegiatan" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary-200 hover:text-white">
                Semua agenda <ArrowRight size={14} />
              </Link>
              {/* R3 (G1): dokumentasi kegiatan nyata — foto asli, bukan stok. */}
              <Link href="/galeri" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary-200 hover:text-white">
                Dokumentasi kegiatan <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          {loaded.unavailable ? (
            <p className="text-[12px] text-primary-100">Agenda belum dapat dimuat. Silakan coba lagi nanti.</p>
          ) : activities.length ? (
            <div className="grid gap-3 md:grid-cols-3">
              {activities.map((activity) => (
                <article key={activity.id} className="rounded-[16px] bg-white/5 p-4 ring-1 ring-inset ring-white/10">
                  <Badge tone="info">{activity.field_name}</Badge>
                  <h3 className="mt-3 text-[14px] font-semibold text-white">{activity.title}</h3>
                  <div className="mt-2 text-[10.5px] text-primary-100">
                    {formatDateFull(activity.activity_date)}
                    {activity.start_time ? " · " + activity.start_time + " WIB" : ""}
                    {activity.location ? " · " + activity.location : ""}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-[14px] border border-white/15 bg-white/5 px-4 py-5">
              <p className="text-[13px] font-semibold text-white">Belum ada agenda terbuka yang bisa Anda ikuti saat ini.</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-primary-100">Kegiatan berikutnya akan kami umumkan di halaman Kegiatan setelah jadwalnya disepakati. Nantikan kabarnya!</p>
            </div>
          )}
        </div>
      </section>

      <section hidden={!settings.home.products || !settings.features.productCatalogue} className="sb-shell py-[clamp(2rem,5.6vh,4.5rem)]">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="sb-label mb-2">Produk pilihan</div>
            <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[32px]">Produk unggulan anggota kami.</h2>
          </div>
          <Link href="/produk" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary-700 hover:underline">
            Lihat produk <ArrowRight size={14} />
          </Link>
        </div>
        {loaded.unavailable ? (
          <PublicDataUnavailable resource="Produk kami" retryHref="/produk" />
        ) : products.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <Link key={product.id} href={"/produk/" + product.slug} className="group rounded-[16px] border border-line bg-white p-4 transition hover:shadow-[var(--sb-shadow)]">
                <div className="flex aspect-[3/2] items-center justify-center rounded-[12px] bg-paper text-primary-700">
                  <Package size={34} strokeWidth={1.4} />
                </div>
                <div className="mt-3 text-[13px] font-bold text-ink group-hover:text-primary-800">{product.product_name}</div>
                <div className="mt-1 text-[10.5px] text-muted">{product.producer_label ?? product.category_label ?? "Produk anggota"}</div>
                <div className="mt-3 text-[12.5px] font-bold text-primary-800">{priceLabel(product.selling_price)}</div>
              </Link>
            ))}
          </div>
        ) : (
          <Card className="px-5 py-8">
            <EmptyState title="Produk pilihan akan segera hadir" body="Nantikan produk unggulan dari anggota kami di sini." />
          </Card>
        )}
      </section>

      <section hidden={!settings.home.transparency} className="border-y border-line bg-[var(--sb-canvas)] py-[clamp(1.75rem,5vh,4rem)]">
        <div className="sb-shell grid gap-5 lg:grid-cols-2 lg:items-end">
          <div className="min-w-0">
            <div className="sb-label mb-2">Transparansi</div>
            <h2 className="font-display text-[25px] leading-tight text-ink">Informasi resmi yang bisa Anda percaya.</h2>
            <p className="mt-2 max-w-2xl text-[12.5px] leading-relaxed text-[var(--sb-muted)]">
              Setiap dokumen yang tampil sudah melalui proses resmi kami.
              Data pribadi anggota dan keuangan organisasi tetap terjaga kerahasiaannya.
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:grid sm:grid-cols-2">
            {settings.features.transparencyReport ? <Link href="/transparansi" className="sb-btn sb-btn-outline min-w-0 max-w-full !whitespace-normal">Laporan keuangan <ArrowRight size={13} /></Link> : null}
            {settings.features.documents ? <Link href="/dokumen" className="sb-btn sb-btn-outline min-w-0 max-w-full !whitespace-normal">Dokumen publik <ArrowRight size={13} /></Link> : null}
            {settings.features.partnerships ? <Link href="/kemitraan" className="sb-btn sb-btn-outline min-w-0 max-w-full !whitespace-normal">Ajukan kerja sama <ArrowRight size={13} /></Link> : null}
            {settings.features.membershipInterest ? <Link href="/gabung" className="sb-btn sb-btn-primary min-w-0 max-w-full !whitespace-normal">Minat bergabung <ArrowRight size={13} /></Link> : null}
          </div>
        </div>
      </section>

      {/* Perkenalan ruang sosial (2026-12-09): forum & komunitas kini hidup di
          lingkungan dashboard — beranda publik memperkenalkannya di sini. */}
      <section hidden={!settings.home.social} className="border-y border-line bg-white py-[clamp(2rem,5.6vh,4.5rem)]">
        <div className="sb-shell">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="sb-label mb-2">Ruang Sosial</div>
              <h2 className="font-display text-[26px] leading-tight font-semibold text-ink sm:text-[34px]">
                Forum &amp; Komunitas — bertumbuh bersama.
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-ink2">
                Di ruang kerja anggota, kami berdiskusi di forum, membagikan kabar lewat feed
                komunitas, dan mengikuti komunitas minat — dari budidaya, pupuk, hingga
                pascapanen dan pelatihan.
              </p>
            </div>
            {statistikSosial ? (
              <dl className="flex flex-wrap gap-2.5">
                {[
                  { label: "Komunitas", value: statistikSosial.totalKomunitas },
                  { label: "Topik diskusi", value: statistikSosial.totalTopik },
                  { label: "Anggota terdaftar", value: statistikSosial.totalAnggota },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl border border-line bg-paper px-4 py-2.5">
                    <dt className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted">{item.label}</dt>
                    <dd className="font-display text-[20px] font-semibold leading-tight text-ink">{item.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[20px] border border-line bg-paper p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-primary-800">
                  <MessagesSquare size={20} aria-hidden />
                </span>
                <h3 className="font-display text-[17px] font-semibold text-ink">Forum Diskusi</h3>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink2">
                Tanya, berbagi pengalaman, dan temukan solusi bersama anggota lain — lengkap
                dengan suka, komentar, dan moderasi yang menjaga ruang diskusi tetap sehat.
              </p>
            </div>
            <div className="rounded-[20px] border border-line bg-paper p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-primary-800">
                  <Users size={20} aria-hidden />
                </span>
                <h3 className="font-display text-[17px] font-semibold text-ink">Komunitas</h3>
              </div>
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink2">
                Ikuti komunitas minat Anda, baca kabar anggota di feed, dan saksikan agenda
                mendatang — semua dalam satu beranda komunitas.
              </p>
            </div>
          </div>

          <div className="sb-action-group mt-6 flex flex-wrap gap-2.5">
            {identity ? (
              <>
                <Link href="/forum" className="sb-btn sb-btn-primary min-h-11 px-5 text-[13px]">
                  Buka Forum <ArrowRight size={15} />
                </Link>
                <Link href="/app/komunitas" className="sb-btn sb-btn-outline min-h-11 px-5 text-[13px]">
                  Lihat Komunitas
                </Link>
              </>
            ) : (
              <>
                <Link href="/gabung" className="sb-btn sb-btn-primary min-h-11 px-5 text-[13px]">
                  Gabung Sekarang <ArrowRight size={15} />
                </Link>
                <Link href="/masuk" className="sb-btn sb-btn-outline min-h-11 px-5 text-[13px]">
                  Masuk
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section hidden={!settings.home.join || !settings.features.membershipInterest || Boolean(identity)} className="pb-[clamp(2rem,5.4vh,4.25rem)] pt-[clamp(2rem,5.4vh,4.25rem)]">
        <div className="sb-shell">
          <div className="relative isolate overflow-hidden rounded-[24px] ring-1 ring-inset ring-white/10">
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(118deg,var(--sb-primary-950)_0%,var(--sb-primary-950)_38%,var(--sb-primary-800)_64%,var(--sb-primary-800)_100%)]" aria-hidden />
            <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-px bg-[linear-gradient(90deg,rgba(230,197,106,0.55),rgba(230,197,106,0.1)_40%,transparent)]" aria-hidden />
            <div className="relative flex flex-wrap items-center justify-between gap-6 px-6 py-8 sm:px-9 sm:py-9">
              <div className="flex items-center gap-4 sm:gap-5">
                <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-[18px] bg-white/[0.07] ring-1 ring-inset ring-[var(--sb-accent-300)]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_30px_-20px_rgba(0,0,0,0.9)] sm:h-[72px] sm:w-[72px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/brand/emblem-gold.png" alt="" aria-hidden width={400} height={400} loading="lazy" className="h-10 w-10 drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)] sm:h-11 sm:w-11" />
                </span>
                <div data-contrast-bg="var(--sb-primary-950)">
                  <div className="mb-1.5 flex items-center gap-2.5">
                    <span className="h-px w-7 bg-[var(--sb-accent-300)]" aria-hidden />
                    <span className="text-[9.5px] font-bold uppercase tracking-[0.22em] text-[var(--sb-accent-200)]">Bergabung</span>
                  </div>
                  <h2 className="max-w-[24ch] font-display text-[21px] leading-[1.15] text-white sm:text-[26px]">Mari bertumbuh dan berkarya bersama.</h2>
                  <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-[var(--sb-primary-100)]">
                    Daftar akun gratis untuk mulai berdiskusi di komunitas dan mengenal kami lebih dekat — langsung aktif dalam satu langkah.
                  </p>
                </div>
              </div>
              <Link href="/gabung" className="sb-btn sb-btn-accent-soft !min-h-11 !px-5 text-[13px] shadow-[0_14px_28px_-16px_rgba(0,0,0,0.8)]">
                Daftar <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
