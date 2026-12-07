import { RichTextContent } from "@/components/rich-text-content";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { getPublicWebsitePage } from "@/lib/public-website-pages";

interface HalamanParams { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: HalamanParams): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicWebsitePage(slug);
  if (!page) return { title: "Halaman tidak ditemukan" };
  return {
    title: page.title,
    description: page.summary ?? `${page.title} — halaman resmi Srikandi Buana.`,
  };
}

function formatTanggal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export default async function HalamanCms({ params }: HalamanParams) {
  const { slug } = await params;
  const page = await getPublicWebsitePage(slug);
  if (!page || page.status !== "published") notFound();

  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Halaman"
        title={page.title}
        description={page.summary ?? undefined}
      />
      <Card className="mt-6 px-5 py-6 sm:px-7 sm:py-8">
        <RichTextContent value={page.content} className="text-ink2" />
        <p className="mt-6 flex items-center gap-1.5 border-t border-line pt-4 text-[11px] text-muted2">
          <FileText size={12} aria-hidden />
          Diperbarui {formatTanggal(page.updatedAt)}
        </p>
      </Card>
    </div>
  );
}
