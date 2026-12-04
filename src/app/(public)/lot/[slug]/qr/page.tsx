import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Label siap cetak kini berada di dalam dashboard, bukan halaman publik.
export default async function LegacyLotLabelRedirect({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  redirect(`/app/bidang/usaha/label/lot/${encodeURIComponent(slug)}`);
}
