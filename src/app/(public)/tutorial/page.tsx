import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clapperboard, Clock3 } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tutorial & Video Pembelajaran",
  description: "Panduan langkah dan video pembelajaran dari KWT Srikandi Buana.",
};

interface TutorialListItem {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  category_label: string | null;
  duration_label: string | null;
  video_url: string | null;
  created_at: string;
}

export default async function TutorialIndex({
  searchParams,
}: {
  searchParams: Promise<{ kategori?: string }>;
}) {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.tutorials) notFound();
  const { kategori } = await searchParams;
  const filter = (kategori ?? "").trim().slice(0, 120);

  const result = await loadPublicData(
    "tutorials",
    async () => {
      const sql = getV9Sql();
      const rows = await sql`
        SELECT id::text AS id, slug, title, summary, category_label, duration_label,
          video_url, created_at::text AS created_at
        FROM v9.training_tutorials
        WHERE status = 'published'
          AND organization_id = (
            SELECT id FROM v9.organizations
            WHERE slug = 'srikandi-buana' AND status = 'active'
            LIMIT 1
          )
        ORDER BY created_at DESC
        LIMIT 60
      `;
      return rowsFromResult<TutorialListItem>(rows);
    },
    [] as TutorialListItem[],
  );
  if (result.unavailable) {
    return (
      <div className="sb-shell py-10">
        <PublicDataUnavailable resource="Daftar tutorial" retryHref="/tutorial" />
      </div>
    );
  }
  const all = result.data;
  const kategoriSet = [...new Set(all.map((item) => item.category_label).filter((value): value is string => Boolean(value)))].sort();
  const tutorials = filter ? all.filter((item) => item.category_label === filter) : all;

  return (
    <div className="sb-shell py-10">
      <PageHeader
        eyebrow="Belajar bersama"
        title="Tutorial & Video Pembelajaran"
        description="Panduan langkah dan video singkat untuk praktik kebun, pengolahan hasil, dan pemasaran — disusun oleh tim Srikandi Buana."
      />

      {kategoriSet.length ? (
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href="/tutorial"
            className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold ${!filter ? "border-primary-700 bg-primary-50 text-primary-800" : "border-line bg-white text-ink2 hover:border-primary-700"}`}
          >
            Semua
          </Link>
          {kategoriSet.map((label) => (
            <Link
              key={label}
              href={`/tutorial?kategori=${encodeURIComponent(label)}`}
              className={`rounded-full border px-3 py-1.5 text-[11.5px] font-semibold ${filter === label ? "border-primary-700 bg-primary-50 text-primary-800" : "border-line bg-white text-ink2 hover:border-primary-700"}`}
            >
              {label}
            </Link>
          ))}
        </div>
      ) : null}

      {tutorials.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Belum ada tutorial yang tayang"
            body="Konten pembelajaran sedang disiapkan. Kembali lagi nanti atau lihat jadwal pelatihan terbuka kami."
            action={{ href: "/pelatihan", label: "Lihat jadwal pelatihan" }}
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tutorials.map((item) => (
            <Link key={item.id} href={`/tutorial/${item.slug}`} className="group">
              <Card className="flex h-full flex-col p-5 transition-shadow group-hover:shadow-md">
                <div className="flex flex-wrap items-center gap-2">
                  {item.category_label ? <Badge tone="neutral">{item.category_label}</Badge> : null}
                  {item.video_url ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">
                      <Clapperboard size={13} /> Video
                    </span>
                  ) : null}
                </div>
                <div className="mt-3 font-display text-[17px] font-semibold leading-snug text-ink group-hover:text-primary-800">
                  {item.title}
                </div>
                {item.summary ? <p className="mt-2 line-clamp-3 text-[12px] leading-relaxed text-muted">{item.summary}</p> : null}
                {item.duration_label ? (
                  <div className="mt-auto flex items-center gap-1.5 pt-3 text-[10.5px] text-muted">
                    <Clock3 size={12} /> {item.duration_label}
                  </div>
                ) : null}
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
