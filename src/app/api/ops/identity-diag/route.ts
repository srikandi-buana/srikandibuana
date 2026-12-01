import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Diagnostik jalur identitas (sementara, dilindungi CRON_SECRET): menjalankan
 * getIdentity + getWorkspaceDensity persis seperti halaman, dan mengembalikan
 * bentuk hasil atau nama+pesan error untuk investigasi insiden.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET ?? ""}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const report: Record<string, unknown> = {};
  try {
    const { getIdentity } = await import("@/lib/session");
    const identity = await getIdentity();
    report.identity = identity
      ? {
          userId: identity.userId,
          roleKey: identity.roleKey,
          permissionCount: identity.permissions.length,
          delegated: identity.permissions.filter((p: string) => p.endsWith(":approve")).slice(0, 8),
        }
      : null;
  } catch (error) {
    report.identity_error = {
      name: (error as Error)?.name ?? "unknown",
      message: String((error as Error)?.message ?? error),
      stack: String((error as Error)?.stack ?? "").split("\n").slice(0, 8),
    };
  }

  try {
    const { getWorkspaceDensity } = await import("@/lib/workspace-density");
    const identity = (report as { identity?: { userId: string } | null }).identity;
    if (identity) {
      const { getIdentity } = await import("@/lib/session");
      const full = await getIdentity();
      if (full) {
        report.density = await getWorkspaceDensity(full.organizationId);
      }
    }
  } catch (error) {
    report.density_error = {
      name: (error as Error)?.name ?? "unknown",
      message: String((error as Error)?.message ?? error),
      stack: String((error as Error)?.stack ?? "").split("\n").slice(0, 8),
    };
  }

  return NextResponse.json(report);
}
