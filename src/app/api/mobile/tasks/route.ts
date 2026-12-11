import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { loadMemberAreaData } from "@/lib/member-area";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function unauthorized() {
  return NextResponse.json(
    { ok: false, pesan: "Sesi perangkat tidak valid atau sudah kedaluwarsa." },
    { status: 401, headers: NO_STORE }
  );
}

/** Read-only task list for the authenticated mobile identity. */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(authorization)) {
    return unauthorized();
  }

  const identity = await getIdentity();
  if (!identity) return unauthorized();

  const area = await loadMemberAreaData(identity);
  const available = !area.errors.includes("tasks");

  return NextResponse.json({
    ok: true,
    tasks: available ? area.tasks : [],
    summary: {
      total: available ? area.tasks.length : 0,
      aktif: available ? area.tasks.filter((t) => t.status !== "selesai" && t.status !== "dibatalkan").length : 0,
      terlambat: available ? area.tasks.filter((t) => t.isOverdue).length : 0,
      selesai: available ? area.tasks.filter((t) => t.status === "selesai").length : 0
    },
    availability: { tasks: available }
  }, { headers: NO_STORE });
}
