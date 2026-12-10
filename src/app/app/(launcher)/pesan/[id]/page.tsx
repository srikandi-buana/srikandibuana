import { requireIdentity } from "@/lib/session";
import { PesanWorkspace } from "@/components/pesan/pesan-workspace";

/**
 * /app/pesan/[id] — ruang percakapan. Pemeriksaan peserta dilakukan oleh API
 * (anti-IDOR); halaman ini hanya menyerahkan id ke workspace.
 */
export const metadata = { title: "Percakapan · Srikandi Buana" };

export default async function RuangPesanPage({ params }: { params: Promise<{ id: string }> }) {
  const identity = await requireIdentity();
  const { id } = await params;
  return (
    <div className="pb-10">
      <PesanWorkspace identitasUserId={identity.userId} awalId={id} />
    </div>
  );
}
