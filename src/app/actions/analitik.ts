"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { cekModulLangganan } from "@/lib/subscription";
import {
  deteksiAnomaliDariJurnal,
  muatJurnalOrganisasi,
  muatPanenOrganisasi,
  prediksiPanenDariDeret,
  ringkasAnalitikDenganAI,
} from "@/lib/analitik";

/**
 * Analitik cerdas — pembuatan ringkasan AI dari angka analitik nyata.
 *
 * Setiap keluaran AI (termasuk kegagalan) tercatat di `v9.analytics_runs`
 * dengan status jujur (`sent` | `unavailable` | `failed`) — tidak pernah ada
 * ringkasan palsu saat layanan AI bermasalah.
 */

export interface RingkasanState {
  ok: boolean;
  message: string;
  ringkasan: string;
  status: "sent" | "unavailable" | "failed" | "";
}

export async function buatRingkasanAnalitik(_prevState: RingkasanState | null, _formData: FormData): Promise<RingkasanState> {
  const identity = await requireIdentity("organization:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "ai");
  if (!aksesModul.ok) return { ok: false, message: aksesModul.alasan, ringkasan: "", status: "" };
  const sql = getV9Sql();

  const petaPanen = await muatPanenOrganisasi(identity.organizationId);
  const prediksi = [...petaPanen.entries()].map(([komoditas, deret]) => prediksiPanenDariDeret(komoditas, deret));
  const anomali = deteksiAnomaliDariJurnal(await muatJurnalOrganisasi(identity.organizationId, 6));

  const hasil = await ringkasAnalitikDenganAI(prediksi, anomali);
  const status = hasil.status === "ok" ? "sent" : hasil.status;
  const content = hasil.status === "ok"
    ? hasil.jawaban
    : "Asisten AI tidak dapat menyusun ringkasan saat ini. Angka analitik tetap ditampilkan apa adanya pada halaman.";
  const detail = hasil.status === "ok" ? null : hasil.reason.slice(0, 200);

  await sql`
    INSERT INTO v9.analytics_runs (organization_id, user_id, scope, content, status, detail)
    VALUES (${identity.organizationId}, ${identity.userId}, 'gabungan', ${content}, ${status}, ${detail})
  `;

  revalidatePath("/app/pengurus/analitik");

  if (hasil.status === "ok") {
    return { ok: true, message: "", ringkasan: hasil.jawaban, status: "sent" };
  }
  return {
    ok: false,
    message: hasil.status === "failed"
      ? "Layanan AI sedang bermasalah — ringkasan jujur dicatat, bukan dikarang. Coba lagi nanti."
      : "Asisten AI sedang tidak tersedia — coba lagi nanti. Angka analitik tetap dapat dibaca apa adanya.",
    ringkasan: content,
    status,
  };
}
