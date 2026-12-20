import { redirect } from "next/navigation";
import { requireIdentity } from "@/lib/session";
import { muatDaftarLangganan } from "@/lib/subscription";
import { LanggananConsole } from "@/components/studio/langganan-console";

// Data langganan dimuat per permintaan; jangan diprarender statis.
export const dynamic = "force-dynamic";

export const metadata = { title: "Langganan & Paket — Studio" };

export default async function StudioLanggananPage() {
  const identity = await requireIdentity();
  const bolehLihat = identity.roleKey === "super_admin" || identity.roleKey === "platform_admin";
  if (!bolehLihat) redirect("/studio");
  const daftar = await muatDaftarLangganan();
  return <LanggananConsole daftar={daftar} bisaUbah={identity.roleKey === "super_admin"} />;
}
