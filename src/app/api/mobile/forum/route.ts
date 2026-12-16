import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { loadTopikDiskusi } from "@/lib/komunitas-feed";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(authorization)) {
    return NextResponse.json({ ok: false, pesan: "Sesi perangkat tidak valid." }, { status: 401, headers: NO_STORE });
  }
  const identity = await getIdentity();
  if (!identity) {
    return NextResponse.json({ ok: false, pesan: "Sesi perangkat tidak valid." }, { status: 401, headers: NO_STORE });
  }

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab");
  const allowedTabs = new Set(["semua", "populer", "terbaru", "belum", "ikuti"]);
  const selectedTab = tab && allowedTabs.has(tab) ? tab as "semua" | "populer" | "terbaru" | "belum" | "ikuti" : "semua";
  const q = (url.searchParams.get("q") ?? "").slice(0, 80);
  const topics = await loadTopikDiskusi(identity.userId, { tab: selectedTab, q });

  return NextResponse.json({ ok: true, topics }, { headers: NO_STORE });
}
