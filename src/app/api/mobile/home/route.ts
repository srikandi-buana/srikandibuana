import { NextResponse } from "next/server";
import { getIdentity } from "@/lib/session";
import { cekModulLangganan } from "@/lib/subscription";
import { loadSelfProfile } from "@/lib/self-profile";
import {
  loadFeedSaya,
  loadKomunitasDirectory,
  loadTopikPopuler
} from "@/lib/komunitas-feed";
import { loadMemberAreaData } from "@/lib/member-area";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function unauthorized() {
  return NextResponse.json(
    { ok: false, pesan: "Sesi perangkat tidak valid atau sudah kedaluwarsa." },
    { status: 401, headers: NO_STORE }
  );
}

/** Read-only home bootstrap; reuses the same V9 domain loaders as the web home. */
export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(authorization)) {
    return unauthorized();
  }

  const identity = await getIdentity();
  if (!identity) return unauthorized();
  // Paywall modul mobile (batas komersial — batas keamanan tetap hak akses per rute).
  const aksesModul = await cekModulLangganan(identity.organizationId, "mobile");
  if (!aksesModul.ok) {
    return NextResponse.json(
      { ok: false, pesan: aksesModul.alasan, paywall: true },
      { status: 403, headers: NO_STORE },
    );
  }

  const [profileResult, feedResult, communitiesResult, popularResult, areaResult] =
    await Promise.allSettled([
      loadSelfProfile(identity),
      loadFeedSaya(identity.userId, 20),
      loadKomunitasDirectory(identity.userId),
      loadTopikPopuler(identity.userId, 3),
      loadMemberAreaData(identity)
    ]);

  const profile = profileResult.status === "fulfilled" ? profileResult.value : null;
  const feed = feedResult.status === "fulfilled" ? feedResult.value : [];
  const communities = communitiesResult.status === "fulfilled" ? communitiesResult.value : [];
  const popular = popularResult.status === "fulfilled" ? popularResult.value : [];
  const area = areaResult.status === "fulfilled" ? areaResult.value : null;

  return NextResponse.json({
    ok: true,
    profile: {
      name: profile?.preferredName || profile?.legalName || identity.name || "Anggota",
      memberId: identity.memberId,
      role: identity.role,
      roleKey: identity.roleKey
    },
    feed,
    communities,
    popular,
    agenda: area?.events ?? [],
    tasks: area?.tasks ?? [],
    trainings: area?.trainings ?? [],
    member: area?.profile ?? null,
    attendance: area?.attendance ?? null,
    availability: {
      profile: profileResult.status === "fulfilled",
      feed: feedResult.status === "fulfilled",
      communities: communitiesResult.status === "fulfilled",
      popular: popularResult.status === "fulfilled",
      agenda: areaResult.status === "fulfilled" && !areaResult.value.errors.includes("events"),
      tasks: areaResult.status === "fulfilled" && !areaResult.value.errors.includes("tasks"),
      trainings: areaResult.status === "fulfilled" && !areaResult.value.errors.includes("trainings"),
      member: areaResult.status === "fulfilled" && !areaResult.value.errors.includes("profile"),
      attendance: areaResult.status === "fulfilled" && !areaResult.value.errors.includes("attendance")
    }
  }, { headers: NO_STORE });
}
