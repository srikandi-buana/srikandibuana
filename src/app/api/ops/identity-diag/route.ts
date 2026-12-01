import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Diagnostik jalur identitas (sementara, dilindungi CRON_SECRET): menjalankan
 * getIdentity + getWorkspaceDensity persis seperti halaman, menguji burst
 * koneksi paralel seperti halaman beranda, dan melaporkan target koneksi DB
 * (host/port) untuk verifikasi perbaikan pooler.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET ?? ""}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const report: Record<string, unknown> = {};
  try {
    const url = new URL(String(process.env.V9_DATABASE_URL ?? ""));
    report.db_target = { host: url.hostname, port: url.port, user: url.username.split(".")[0] };
  } catch {
    report.db_target = "unparseable";
  }

  try {
    const { getIdentity } = await import("@/lib/session");
    const identity = await getIdentity();
    report.identity = identity
      ? { userId: identity.userId, roleKey: identity.roleKey, permissionCount: identity.permissions.length }
      : null;
    if (identity) {
      try {
        const { getWorkspaceDensity } = await import("@/lib/workspace-density");
        report.density = "ok";
        await getWorkspaceDensity(identity.organizationId);
      } catch (error) {
        report.density = String((error as Error)?.message ?? error);
      }

      const { getV9Sql, rowsFromResult } = await import("@/lib/db");
      const sql = getV9Sql();
      const org = identity.organizationId;
      const burst: Record<string, string> = {};
      const jobs: [string, Promise<unknown>][] = [
        ["field_tasks", sql`SELECT count(*)::int AS c FROM v9.field_tasks WHERE organization_id = ${org}`],
        ["field_programs", sql`SELECT count(*)::int AS c FROM v9.field_programs WHERE organization_id = ${org}`],
        ["secretariat_meetings", sql`SELECT count(*)::int AS c FROM v9.secretariat_meetings WHERE organization_id = ${org}`],
        ["field_activities", sql`SELECT count(*)::int AS c FROM v9.field_activities WHERE organization_id = ${org}`],
        ["finance_journals", sql`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${org}`],
        ["membership_interests", sql`SELECT count(*)::int AS c FROM v9.membership_interests WHERE organization_id = ${org}`],
        ["field_workplans", sql`SELECT count(*)::int AS c FROM v9.field_workplans WHERE organization_id = ${org}`],
        ["system_settings", sql`SELECT count(*)::int AS c FROM v9.system_settings WHERE organization_id = ${org}`],
        ["audit_events", sql`SELECT count(*)::int AS c FROM v9.audit_events WHERE organization_id = ${org}`],
      ];
      await Promise.all(
        jobs.map(async ([name, job]) => {
          try {
            const result = await job;
            burst[name] = `ok ${(rowsFromResult(result as never)[0] as { c: number } | undefined)?.c ?? "?"}`;
          } catch (error) {
            burst[name] = `ERR ${String((error as Error)?.message ?? error).slice(0, 140)}`;
          }
        }),
      );
      report.burst = burst;

      try {
        const timing: Record<string, number | string> = {};
        const { getV9Sql } = await import("@/lib/db");
        const sql = getV9Sql();
        const t1 = Date.now();
        await sql`SELECT count(*)::int AS c FROM v9.role_assignments WHERE organization_id = ${org}`;
        timing.single_ms = Date.now() - t1;
        const t2 = Date.now();
        await Promise.all([sql`SELECT 1 AS x`, sql`SELECT 2 AS x`, sql`SELECT 3 AS x`]);
        timing.triple_ms = Date.now() - t2;
        const t3 = Date.now();
        const { default: PenugasanPage } = await import("@/app/app/(area)/pengurus/penugasan/page");
        const t4 = Date.now();
        const element = await PenugasanPage({ searchParams: Promise.resolve({}) } as never);
        const t5 = Date.now();
        timing.import_ms = t4 - t3;
        timing.call_ms = t5 - t4;
        timing.element_type = typeof element;
        report.penugasan_timing = timing;
      } catch (error) {
        report.penugasan = {
          name: (error as Error)?.name ?? "unknown",
          message: String((error as Error)?.message ?? error).slice(0, 300),
          stack: String((error as Error)?.stack ?? "").split("\n").slice(0, 10),
        };
      }
    }
  } catch (error) {
    report.identity_error = {
      name: (error as Error)?.name ?? "unknown",
      message: String((error as Error)?.message ?? error),
      stack: String((error as Error)?.stack ?? "").split("\n").slice(0, 8),
    };
  }

  return NextResponse.json(report);
}
