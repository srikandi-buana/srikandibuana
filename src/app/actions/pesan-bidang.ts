"use server";

import { redirect } from "next/navigation";
import { can, requireIdentity } from "@/lib/session";
import { pastikanPercakapanBidang } from "@/lib/pesan-bidang";

/**
 * Membuka obrolan grup bidang: memastikan grup bidang ada, pemanggil menjadi
 * pesertanya, lalu mengarahkan ke ruang percakapan yang sudah ada.
 */
export async function bukaObrolanBidang(formData: FormData): Promise<void> {
  const identity = await requireIdentity("member:self");
  const field = String(formData.get("field") ?? "").trim();

  if (!can(identity, `field:${field}:read`)) {
    redirect("/app/pesan");
  }

  const percakapanId = await pastikanPercakapanBidang(field, identity.userId);
  if (!percakapanId) {
    redirect("/app/pesan");
  }

  redirect(`/app/pesan/${percakapanId}`);
}
