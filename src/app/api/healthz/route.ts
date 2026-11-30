import { getV9Sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Minimal health probe as plain text (curl- and scraper-friendly):
 * confirms the database round trip and reveals the runtime region
 * through VERCEL_REGION and measured latency (single-digit ms inside
 * ap-southeast-1, 200 ms+ from US East). Used by the keep-awake workflow.
 */
export async function GET(): Promise<Response> {
  const sql = getV9Sql();
  const started = Date.now();
  try {
    await sql`select 1`;
    return new Response(
      `ok dbMs=${Date.now() - started} region=${process.env.VERCEL_REGION ?? "unknown"}\n`,
      { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } },
    );
  } catch {
    return new Response(
      `fail dbMs=${Date.now() - started} region=${process.env.VERCEL_REGION ?? "unknown"}\n`,
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } },
    );
  }
}
