import { requireIdentity } from "@/lib/session";
import { PesanWorkspace } from "@/components/pesan/pesan-workspace";

/**
 * /app/pesan — kotak masuk pesan (modul PESAN V9.2).
 * Layout tiga area mengikuti UI global; data dari API chat (bukan statis).
 */
export const metadata = { title: "Pesan · Srikandi Buana" };

export default async function PesanPage({
  searchParams,
}: {
  searchParams: Promise<{ kepada?: string }>;
}) {
  const identity = await requireIdentity();
  const { kepada } = await searchParams;
  return (
    <div className="pb-10">
      <PesanWorkspace identitasUserId={identity.userId} kepada={kepada ?? null} />
    </div>
  );
}
