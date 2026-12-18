import type { Metadata } from "next";
import Link from "next/link";
import { Clapperboard } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { TutorialsManager, type TutorialRow } from "@/components/studio/tutorials-manager";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

export const metadata: Metadata = { title: "Tutorial & Video Studio" };
export const dynamic = "force-dynamic";

export default async function TutorialsStudio() {
  await requireIdentity("cms:publish");
  const sql = getV9Sql();
  const result = await sql`
    SELECT id::text AS id, slug, title, summary, body, video_url,
      duration_label, category_label, status, updated_at::text AS updated_at
    FROM v9.training_tutorials
    WHERE organization_id = (
      SELECT id FROM v9.organizations
      WHERE slug = 'srikandi-buana' AND status = 'active'
      LIMIT 1
    )
    ORDER BY
      CASE status WHEN 'published' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,
      updated_at DESC
    LIMIT 200
  `;
  const tutorials = rowsFromResult<TutorialRow>(result);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Studio"
        title="Tutorial & Video Pembelajaran"
        description="Susun panduan langkah dan video belajar untuk publik. Tutorial berstatus Tayang tampil di halaman /tutorial website."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/tutorial" className="sb-btn sb-btn-outline">
              Lihat halaman publik <Clapperboard size={13} />
            </Link>
            <Link href="/studio" className="sb-btn sb-btn-outline">
              Kembali ke Studio
            </Link>
          </div>
        }
      />
      <TutorialsManager tutorials={tutorials} />
    </div>
  );
}
