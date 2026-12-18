import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clapperboard, ExternalLink } from "lucide-react";
import { Badge, Card, Notice } from "@/components/ui";
import { RichTextContent } from "@/components/rich-text-content";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { videoEmbedSrc } from "@/lib/video-embed";

export const dynamic = "force-dynamic";

interface TutorialDetail {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  video_url: string | null;
  duration_label: string | null;
  category_label: string | null;
  created_at: string;
}

async function findPublishedTutorial(slug: string) {
  return loadPublicData(
    `tutorial:${slug}`,
    async () => {
      const sql = getV9Sql();
      const rows = await sql`
        SELECT id::text AS id, slug, title, summary, body, video_url,
          duration_label, category_label, created_at::text AS created_at
        FROM v9.training_tutorials
        WHERE slug = ${slug}
          AND status = 'published'
          AND organization_id = (
            SELECT id FROM v9.organizations
            WHERE slug = 'srikandi-buana' AND status = 'active'
            LIMIT 1
          )
        LIMIT 1
      `;
      return rowsFromResult<TutorialDetail>(rows)[0] ?? null;
    },
    null as TutorialDetail | null,
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lookup = await findPublishedTutorial(slug);
  const tutorial = lookup.data;
  if (!tutorial) return { title: "Tutorial" };
  return {
    title: tutorial.title,
    description: tutorial.summary ?? "Tutorial & video pembelajaran dari KWT Srikandi Buana.",
  };
}

export default async function TutorialDetail({ params }: { params: Promise<{ slug: string }> }) {
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.tutorials) notFound();
  const { slug } = await params;
  const lookup = await findPublishedTutorial(slug);
  if (lookup.unavailable) {
    return (
      <div className="sb-shell py-10">
        <PublicDataUnavailable resource="Tutorial" retryHref={`/tutorial/${encodeURIComponent(slug)}`} />
      </div>
    );
  }
  const tutorial = lookup.data;
  if (!tutorial) notFound();

  const sql = getV9Sql();
  const lainResult = await sql`
    SELECT id::text AS id, slug, title, category_label, video_url
    FROM v9.training_tutorials
    WHERE status = 'published'
      AND id <> ${tutorial.id}::uuid
      AND organization_id = (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      )
    ORDER BY created_at DESC
    LIMIT 3
  `;
  const lain = rowsFromResult<{ id: string; slug: string; title: string; category_label: string | null; video_url: string | null }>(lainResult);

  const embedSrc = tutorial.video_url ? videoEmbedSrc(tutorial.video_url) : null;

  return (
    <div className="sb-shell py-10">
      <nav className="mb-5 flex items-center gap-2 text-[12px] text-muted">
        <Link href="/tutorial" className="inline-flex items-center gap-1 hover:underline">
          <ArrowLeft size={13} /> Semua tutorial
        </Link>
        <span>/</span>
        <span className="text-ink2">{tutorial.title}</span>
      </nav>

      <div className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          {tutorial.category_label ? <Badge tone="neutral">{tutorial.category_label}</Badge> : null}
          {tutorial.duration_label ? <Badge tone="neutral">{tutorial.duration_label}</Badge> : null}
          {tutorial.video_url ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary-700">
              <Clapperboard size={13} /> Ada video
            </span>
          ) : null}
        </div>
        <h1 className="mt-3 font-display text-[30px] font-semibold leading-tight text-ink sm:text-[38px]">
          {tutorial.title}
        </h1>
        {tutorial.summary ? (
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink2">{tutorial.summary}</p>
        ) : null}

        {embedSrc ? (
          <div className="mt-7 overflow-hidden rounded-[14px] border border-line bg-black">
            <iframe
              src={embedSrc}
              title={`Video: ${tutorial.title}`}
              className="aspect-video w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : tutorial.video_url ? (
          <div className="mt-7">
            <Notice tone="info" title="Tautan video">
              <a href={tutorial.video_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-700 underline">
                Tonton video pembelajaran <ExternalLink size={12} />
              </a>
            </Notice>
          </div>
        ) : null}

        <article className="mt-8">
          <RichTextContent value={tutorial.body} className="text-ink2" />
        </article>
      </div>

      {lain.length ? (
        <section className="mt-14">
          <h2 className="font-display text-[20px] font-semibold text-ink">Tutorial lainnya</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {lain.map((item) => (
              <Link key={item.id} href={`/tutorial/${item.slug}`} className="group">
                <Card className="h-full p-4 transition-shadow group-hover:shadow-md">
                  {item.category_label ? <Badge tone="neutral">{item.category_label}</Badge> : null}
                  <div className="mt-2.5 font-display text-[14.5px] font-semibold leading-snug text-ink group-hover:text-primary-800">
                    {item.title}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
