"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { deteksiMimeGambar, ekstrakOcrDokumen, type DataOcr, type JenisDokumen } from "@/lib/ocr-dokumen";

/**
 * OCR dokumen KTP/Akta — unggah foto, ekstraksi AI, tinjau, simpan sebagai
 * data orang (v9.people) secara otomatis.
 *
 * Kejujuran: setiap ekstraksi (termasuk gagal) tercatat di
 * `v9.document_ocr_runs`; kolom tak terbaca disimpan null, bukan ditebak;
 * simpan data orang wajib melalui tinjauan petugas (nama wajib terisi).
 */

export interface OcrState {
  ok: boolean;
  message: string;
  runId: string;
  jenis: JenisDokumen | "";
  data: Record<string, string>;
  peringatan: string[];
}

export interface SimpanOcrState {
  ok: boolean;
  message: string;
  personId: string;
}

const AWAL_OCR: OcrState = { ok: false, message: "", runId: "", jenis: "", data: {}, peringatan: [] };
const AWAL_SIMPAN: SimpanOcrState = { ok: false, message: "", personId: "" };

const MAKS_BAYTES = 5 * 1024 * 1024;

function keRekam(data: DataOcr): Record<string, string> {
  const rekam: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) rekam[k] = v ?? "";
  return rekam;
}

export async function prosesOcrDokumen(_prev: OcrState | null, formData: FormData): Promise<OcrState> {
  const identity = await requireIdentity("secretariat:read");
  const sql = getV9Sql();

  const jenis = String(formData.get("jenis") ?? "").trim();
  if (jenis !== "ktp" && jenis !== "akta") {
    return { ...AWAL_OCR, message: "Jenis dokumen harus KTP atau Akta." };
  }
  const berkas = formData.get("berkas");
  if (!(berkas instanceof File) || berkas.size === 0) {
    return { ...AWAL_OCR, jenis, message: "Pilih foto dokumen terlebih dahulu." };
  }
  if (berkas.size > MAKS_BAYTES) {
    return { ...AWAL_OCR, jenis, message: "Ukuran gambar maksimal 5 MB." };
  }
  const namaBerkas = (berkas.name || "dokumen").trim().slice(0, 200);
  const baytes = new Uint8Array(await berkas.arrayBuffer());
  const mime = deteksiMimeGambar(baytes);
  if (!mime) {
    return { ...AWAL_OCR, jenis, message: "Berkas bukan gambar JPEG/PNG/WebP yang valid." };
  }

  const dataUrl = `data:${mime};base64,${Buffer.from(baytes).toString("base64")}`;
  const hasil = await ekstrakOcrDokumen(jenis as JenisDokumen, dataUrl);

  const status = hasil.status === "ok" ? "sent" : hasil.status;
  const fields = hasil.status === "ok" ? JSON.stringify(hasil.data) : "{}";
  const detail = hasil.status === "ok" ? null : hasil.reason.slice(0, 200);
  const [{ id: runId } = { id: "" }] = rowsFromResult<{ id: string }>(await sql`
    INSERT INTO v9.document_ocr_runs (organization_id, user_id, document_kind, file_name, mime_type, size_bytes, fields, status, detail)
    VALUES (
      ${identity.organizationId}, ${identity.userId}, ${jenis}, ${namaBerkas}, ${mime}, ${berkas.size},
      ${fields}::jsonb, ${status}, ${detail}
    )
    RETURNING id::text AS id
  `);

  revalidatePath("/app/sekretariat/ocr");

  if (hasil.status !== "ok") {
    return {
      ...AWAL_OCR,
      runId,
      jenis,
      message: hasil.status === "failed"
        ? `Ekstraksi gagal: ${hasil.reason} Hasil tidak dikarang.`
        : `Asisten AI tidak tersedia: ${hasil.reason} Coba lagi nanti.`,
    };
  }
  return {
    ok: true,
    message: hasil.peringatan.length ? "" : "Ekstraksi berhasil. Periksa kembali setiap kolom sebelum menyimpan.",
    runId,
    jenis,
    data: keRekam(hasil.data),
    peringatan: hasil.peringatan,
  };
}

export async function simpanDataOcr(_prev: SimpanOcrState | null, formData: FormData): Promise<SimpanOcrState> {
  const identity = await requireIdentity("membership:activate");
  const sql = getV9Sql();

  const runId = String(formData.get("run_id") ?? "").trim();
  const nama = String(formData.get("nama") ?? "").trim();
  if (!runId) return { ...AWAL_SIMPAN, message: "Sesi OCR tidak ditemukan. Ulangi unggahan." };
  if (nama.length < 2 || nama.length > 160) {
    return { ...AWAL_SIMPAN, message: "Nama wajib diisi 2–160 karakter sebelum disimpan." };
  }
  const bersih = (k: string, maks = 300) => String(formData.get(k) ?? "").trim().slice(0, maks) || null;

  // Simpan atomik: data orang + 1 baris audit + penautan ke hasil OCR.
  const baris = rowsFromResult<{ id: string }>(await sql`
    WITH run AS (
      SELECT id FROM v9.document_ocr_runs
      WHERE id = ${runId}::uuid
        AND organization_id = ${identity.organizationId}
        AND person_id IS NULL
    ),
    inserted_person AS (
      INSERT INTO v9.people (full_name, address, village, district, regency, province, status)
      SELECT ${nama}, ${bersih("alamat")}, ${bersih("desa")}, ${bersih("kecamatan")}, ${bersih("kabupaten")}, ${bersih("provinsi")}, 'active'
      FROM run
      RETURNING id
    ),
    audit AS (
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      SELECT
        ${identity.organizationId}, ${identity.userId}, 'member.person.ocr_created', 'person', p.id::text,
        jsonb_build_object(
          'full_name', ${nama}::text,
          'nik', NULLIF(${bersih("nik")}::text, ''),
          'nomor_akta', NULLIF(${bersih("nomor_akta")}::text, ''),
          'tempat_lahir', NULLIF(${bersih("tempat_lahir")}::text, ''),
          'tanggal_lahir', NULLIF(${bersih("tanggal_lahir")}::text, ''),
          'source', 'ocr_dokumen',
          'ocr_run_id', ${runId}::text
        )
      FROM inserted_person AS p
      RETURNING id
    ),
    updated_run AS (
      UPDATE v9.document_ocr_runs AS r
      SET person_id = p.id
      FROM run, inserted_person AS p
      WHERE r.id = run.id
      RETURNING r.id
    )
    SELECT p.id::text AS id
    FROM inserted_person AS p
    INNER JOIN audit ON true
    INNER JOIN updated_run ON true
  `);

  if (!baris[0]?.id) {
    return { ...AWAL_SIMPAN, message: "Hasil OCR tidak ditemukan atau sudah pernah disimpan." };
  }

  revalidatePath("/app/sekretariat/ocr");
  return { ok: true, message: `Data tersimpan sebagai orang baru: ${nama}.`, personId: baris[0].id };
}
