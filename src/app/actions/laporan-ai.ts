"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { cekModulLangganan } from "@/lib/subscription";
import {
  muatRingkasanDataLaporan,
  namaBulan,
  susunDrafLaporan,
} from "@/lib/laporan-ai";

/**
 * Bantuan AI untuk penyusunan laporan — susun draf dari ringkasan data nyata,
 * lalu petugas menyuntingnya.
 *
 * Kejujuran: setiap penyusunan draf tercatat di `v9.report_drafts` dengan
 * `ai_status` apa adanya (sent | unavailable | failed) — kegagalan layanan AI
 * tidak pernah disamarkan menjadi draf palsu.
 */

export interface DrafLaporanState {
  ok: boolean;
  message: string;
  draftId: string;
  judul: string;
  periode: string;
  konten: string;
  aiStatus: "sent" | "unavailable" | "failed" | "";
}

export interface SimpanLaporanState {
  ok: boolean;
  message: string;
}

const AWAL: DrafLaporanState = { ok: false, message: "", draftId: "", judul: "", periode: "", konten: "", aiStatus: "" };

export async function buatDrafLaporan(_prev: DrafLaporanState | null, formData: FormData): Promise<DrafLaporanState> {
  const identity = await requireIdentity("organization:read");
  const aksesModul = await cekModulLangganan(identity.organizationId, "ai");
  if (!aksesModul.ok) return { ...AWAL, ok: false, message: aksesModul.alasan };
  const sql = getV9Sql();

  const bulan = Number(String(formData.get("bulan") ?? "").trim());
  const tahun = Number(String(formData.get("tahun") ?? "").trim());
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
    return { ...AWAL, message: "Bulan harus antara 1 dan 12." };
  }
  if (!Number.isInteger(tahun) || tahun < 2020 || tahun > 2100) {
    return { ...AWAL, message: "Tahun harus antara 2020 dan 2100." };
  }
  const periode = `${tahun}-${String(bulan).padStart(2, "0")}`;
  const label = namaBulan(periode);
  const judul = `Laporan Organisasi ${label}`;

  const data = await muatRingkasanDataLaporan(identity.organizationId, periode);
  const hasil = await susunDrafLaporan(data);

  const aiStatus = hasil.status === "ok" ? "sent" : hasil.status;
  const konten = hasil.status === "ok"
    ? hasil.jawaban
    : "Asisten AI tidak dapat menyusun draf saat ini. Gunakan angka pada ringkasan data untuk menulis laporan secara manual — tidak ada draf karangan.";
  const aiDetail = hasil.status === "ok" ? null : hasil.reason.slice(0, 200);

  const dibuat = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO v9.report_drafts (organization_id, user_id, title, period_label, content, ai_status, ai_detail)
    VALUES (${identity.organizationId}, ${identity.userId}, ${judul}, ${label}, ${konten}, ${aiStatus}, ${aiDetail})
    RETURNING id::text AS id
  `);

  revalidatePath("/app/pengurus/laporan-ai");

  return {
    ok: hasil.status === "ok",
    message: hasil.status === "ok"
      ? "Draf disusun dari data sistem. Tinjau dan sunting sebelum digunakan."
      : hasil.status === "failed"
        ? `Layanan AI bermasalah (${hasil.reason}). Draf jujur tercatat, tidak dikarang — coba lagi nanti.`
        : `Asisten AI tidak tersedia (${hasil.reason}). Coba lagi nanti.`,
    draftId: dibuat[0].id,
    judul,
    periode: label,
    konten,
    aiStatus,
  };
}

export async function simpanDrafLaporan(_prev: SimpanLaporanState | null, formData: FormData): Promise<SimpanLaporanState> {
  const identity = await requireIdentity("organization:read");
  const sql = getV9Sql();

  const draftId = String(formData.get("draft_id") ?? "").trim();
  const judul = String(formData.get("judul") ?? "").trim();
  const konten = String(formData.get("konten") ?? "").replace(/\r\n/g, "\n").trim();
  if (!draftId) return { ok: false, message: "Draf tidak ditemukan. Susun draf terlebih dahulu." };
  if (judul.length < 3 || judul.length > 160) return { ok: false, message: "Judul laporan wajib 3–160 karakter." };
  if (konten.length < 1 || konten.length > 50000) return { ok: false, message: "Isi laporan wajib 1–50.000 karakter." };

  const diperbarui = rowsFromResult<{ id: string }>(await sql`
    UPDATE v9.report_drafts
    SET title = ${judul}, content = ${konten}, updated_at = now()
    WHERE id = ${draftId}::uuid
      AND organization_id = ${identity.organizationId}
      AND user_id = ${identity.userId}
    RETURNING id::text AS id
  `);
  if (!diperbarui[0]?.id) {
    return { ok: false, message: "Draf tidak ditemukan atau bukan milik Anda." };
  }

  revalidatePath("/app/pengurus/laporan-ai");
  return { ok: true, message: `Draf tersimpan: ${judul}.` };
}
