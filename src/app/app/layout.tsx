import { requireIdentity } from "@/lib/session";
import { getWorkspaceDensity } from "@/lib/workspace-density";
import { WorkspaceDensityBoundary } from "@/components/workspace-density-boundary";

// Rute area aplikasi menampilkan data per pengguna; jangan diprarender statis.
export const dynamic = "force-dynamic";

export default async function AppRootLayout({ children }: { children: React.ReactNode }) {
  const identity = await requireIdentity();
  const density = await getWorkspaceDensity(identity.organizationId);
  return <WorkspaceDensityBoundary {...density}>{children}</WorkspaceDensityBoundary>;
}
