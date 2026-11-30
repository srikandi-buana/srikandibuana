import { getV9Sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Minimal health probe: confirms the database round trip and reveals the
 * function region through measured latency (≈2–5 ms inside ap-southeast-1,
 * ≈200 ms+ from US East). Used by the keep-supabase-awake workflow.
 */
export async function GET(): Promise<Response> {
  const sql = getV9Sql();
  const started = Date.now();
  try {
    await sql`select 1`;
    return Response.json({
      ok: true,
      dbMs: Date.now() - started,
      region: process.env.VERCEL_REGION ?? null,
    });
  } catch {
    return Response.json(
      { ok: false, dbMs: Date.now() - started, region: process.env.VERCEL_REGION ?? null },
      { status: 503 },
    );
  }
}
