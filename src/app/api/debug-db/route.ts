// TEMPORARY diagnostic route (token-gated). Remove after debugging.
import { getV9Sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function describe(e: unknown) {
  if (e instanceof Error) {
    return {
      name: e.name,
      message: e.message.slice(0, 600),
      code: (e as { code?: string }).code ?? null,
    };
  }
  return String(e).slice(0, 600);
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (token !== "v9debug-2026-11-30") return new Response("no", { status: 401 });

  const out: Record<string, unknown> = {};
  try {
    const sql = getV9Sql();
    out.init = "ok";
    try {
      out.ping = await sql`SELECT current_user AS u, current_database() AS d`;
    } catch (e) {
      out.pingError = describe(e);
    }
    try {
      out.orgCount = await sql`SELECT count(*) AS n FROM v9.organizations`;
    } catch (e) {
      out.queryError = describe(e);
    }
    try {
      out.fieldCount = await sql`SELECT count(*) AS n FROM v9.field_applications`;
    } catch (e) {
      out.fieldError = describe(e);
    }
  } catch (e) {
    out.initError = describe(e);
  }
  return Response.json(out);
}
