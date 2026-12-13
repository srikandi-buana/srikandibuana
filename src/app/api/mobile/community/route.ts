import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { getKomunitasWadahData } from "@/lib/community-forum";
import {
  loadKomunitasDirectory,
  loadStatistikKomunitas,
  loadTopikPopuler
} from "@/lib/komunitas-feed";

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

  const [communities, stats, popular, wadah] = await Promise.all([
    loadKomunitasDirectory(identity.userId),
    loadStatistikKomunitas(),
    loadTopikPopuler(identity.userId, 5),
    getKomunitasWadahData(),
  ]);

  return NextResponse.json({
    ok: true, communities, stats, popular,
    announcements: wadah.pengumuman,
    communityAgenda: wadah.agenda,
  }, { headers: NO_STORE });
}
