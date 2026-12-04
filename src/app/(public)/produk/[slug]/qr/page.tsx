import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Label siap cetak kini berada di dalam dashboard, bukan halaman publik.
export default async function LegacyProductLabelRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/app/bidang/usaha/label/produk/${encodeURIComponent(slug)}`);
}
