import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { can, getIdentity } from "@/lib/session";
import { getTaskNotifications } from "@/lib/notifications";
import { NotifikasiClient } from "./notifikasi-client";
import { muatKotakMasuk, muatPermintaan, muatPreferensi, type PercakapanRingkas, type PermintaanPesanItem } from "@/lib/pesan";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotifikasiPage() {
  const identity = await getIdentity();
  if (!identity) redirect("/masuk");

  const canReviewApprovals =
    can(identity, "approval:read") ||
    can(identity, "finance:journal:approve") ||
    can(identity, "field:organisasi:review") ||
    can(identity, "organization:team:approve");

  const shortcuts = [
    { label: "Preferensi email", href: "/app/preferensi-email" },
    { label: "Agenda saya", href: "/app/agenda-saya" },
    ...(canReviewApprovals && can(identity, "organization:read")
      ? [{ label: "Kotak Persetujuan", href: "/app/pengurus/persetujuan" }]
      : []),
    ...(can(identity, "organization:read")
      ? [{ label: "Penugasan Pengurus", href: "/app/pengurus/tugas" }]
      : []),
    ...(can(identity, "secretariat:read")
      ? [{ label: "Register Surat Sekretariat", href: "/app/sekretariat/surat" }]
      : []),
  ];

  let notifications: Awaited<ReturnType<typeof getTaskNotifications>> = [];
  let unavailable = false;
  try {
    notifications = await getTaskNotifications(identity);
  } catch {
    unavailable = true;
    console.error("[notifications] inbox source unavailable");
  }
  // Notifikasi pesan — diderivasi langsung dari data (tidak dapat duplikat).
  let pesanNotifikasi: PercakapanRingkas[] = [];
  let permintaanNotifikasi: PermintaanPesanItem[] = [];
  try {
    const [kotak, permintaan, pref] = await Promise.all([
      muatKotakMasuk(identity.userId, { tab: "belum" }),
      muatPermintaan(identity.userId),
      muatPreferensi(identity.userId),
    ]);
    pesanNotifikasi = pref.notifikasiPesan ? kotak.filter((p) => p.belumBaca > 0).slice(0, 10) : [];
    permintaanNotifikasi = pref.notifikasiPermintaan
      ? permintaan.filter((p) => p.status === "menunggu").slice(0, 10)
      : [];
    if (!pref.pratinjauPesan) {
      pesanNotifikasi = pesanNotifikasi.map((p) => ({ ...p, pratinjau: "Pesan baru" }));
      permintaanNotifikasi = permintaanNotifikasi.map((p) => ({ ...p, pratinjau: "Permintaan pesan baru" }));
    }
  } catch {
    /* modul pesan belum termuat — kartu pesan tidak tampil */
  }
  return (
    <NotifikasiClient
      shortcuts={shortcuts}
      notifications={notifications}
      unavailable={unavailable}
      pesanNotifikasi={pesanNotifikasi}
      permintaanNotifikasi={permintaanNotifikasi}
    />
  );
}
