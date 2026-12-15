"use server";

import { randomUUID } from "node:crypto";
import { getV9Sql } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import {
  MAX_FILE_BYTES,
  isAllowedFile,
  sha256Hex,
  storeFileBlob,
  uploadCloudinaryAsset,
  verifyFileSignature,
} from "@/lib/cloudinary-files";

export interface ProfileCvInput {
  summary: string;
  educations: Array<{
    institution: string;
    level: string;
    fieldOfStudy: string;
    startYear: number | null;
    endYear: number | null;
    notes: string;
  }>;
  experiences: Array<{
    organizationName: string;
    roleTitle: string;
    kind: string;
    description: string;
    startYear: number | null;
    endYear: number | null;
  }>;
  skills: string[];
}

export interface ProfileCvResult {
  ok: boolean;
  message: string;
}

const EXPERIENCE_KINDS = new Set(["pekerjaan", "organisasi", "relawan", "lainnya"]);
const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const YEAR_MIN = 1940;
const YEAR_MAX = 2100;

function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

/** "2018" → 2018; kosong → null; selain itu → "invalid". */
function parseYear(value: unknown): number | null | "invalid" {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d{4}$/.test(raw)) return "invalid";
  const year = Number(raw);
  if (year < YEAR_MIN || year > YEAR_MAX) return "invalid";
  return year;
}

/**
 * Menyimpan bagian "Tentang" (profil lengkap): ringkasan diri, pendidikan,
 * pengalaman kerja/organisasi, dan keterampilan — milik akun yang masuk saja.
 */
export async function saveProfileCv(input: ProfileCvInput): Promise<ProfileCvResult> {
  const identity = await requireIdentity("member:self");
  const summary = String(input?.summary ?? "").trim().slice(0, 2000);

  const rawEducations = Array.isArray(input?.educations) ? input.educations.slice(0, 20) : [];
  const rawExperiences = Array.isArray(input?.experiences) ? input.experiences.slice(0, 30) : [];
  const rawSkills = Array.isArray(input?.skills) ? input.skills : [];

  const educations: Array<{
    institution: string; level: string; fieldOfStudy: string;
    startYear: number | null; endYear: number | null; notes: string;
  }> = [];
  for (const item of rawEducations) {
    const institution = cleanText(item?.institution, 160);
    if (!institution) continue;
    const startYear = parseYear(item?.startYear);
    const endYear = parseYear(item?.endYear);
    if (startYear === "invalid" || endYear === "invalid") {
      return { ok: false, message: "Tahun pendidikan harus berupa empat digit tahun." };
    }
    if (startYear !== null && endYear !== null && endYear < startYear) {
      return { ok: false, message: "Tahun selesai pendidikan tidak boleh sebelum tahun mulai." };
    }
    educations.push({
      institution,
      level: cleanText(item?.level, 40),
      fieldOfStudy: cleanText(item?.fieldOfStudy, 120),
      startYear,
      endYear,
      notes: cleanText(item?.notes, 500),
    });
  }

  const experiences: Array<{
    organizationName: string; roleTitle: string; kind: string;
    description: string; startYear: number | null; endYear: number | null;
  }> = [];
  for (const item of rawExperiences) {
    const organizationName = cleanText(item?.organizationName, 160);
    if (!organizationName) continue;
    const kind = cleanText(item?.kind, 20) || "lainnya";
    if (!EXPERIENCE_KINDS.has(kind)) {
      return { ok: false, message: "Jenis pengalaman tidak dikenali." };
    }
    const startYear = parseYear(item?.startYear);
    const endYear = parseYear(item?.endYear);
    if (startYear === "invalid" || endYear === "invalid") {
      return { ok: false, message: "Tahun pengalaman harus berupa empat digit tahun." };
    }
    if (startYear !== null && endYear !== null && endYear < startYear) {
      return { ok: false, message: "Tahun selesai pengalaman tidak boleh sebelum tahun mulai." };
    }
    experiences.push({
      organizationName,
      roleTitle: cleanText(item?.roleTitle, 120),
      kind,
      description: cleanText(item?.description, 1000),
      startYear,
      endYear,
    });
  }

  const skills: string[] = [];
  for (const raw of rawSkills) {
    const label = cleanText(raw, 60);
    if (label && !skills.includes(label)) skills.push(label);
    if (skills.length >= 30) break;
  }

  try {
    const sql = getV9Sql();
    const orgId = identity.organizationId;
    const userId = identity.userId;

    await sql`
      INSERT INTO v9.person_profiles (person_id, organization_id, summary, updated_at)
      SELECT account.person_id, ${orgId}, ${summary}, now()
      FROM v9.user_accounts AS account
      WHERE account.id = ${userId}::uuid
      ON CONFLICT (person_id) DO UPDATE
        SET summary = EXCLUDED.summary, updated_at = now()
    `;

    await sql`
      DELETE FROM v9.person_educations
      WHERE person_id = (SELECT account.person_id FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid)
    `;
    for (const [index, item] of educations.entries()) {
      await sql`
        INSERT INTO v9.person_educations (
          organization_id, person_id, institution, level, field_of_study,
          start_year, end_year, notes, sort_order
        )
        SELECT ${orgId}, account.person_id, ${item.institution}, ${item.level},
          ${item.fieldOfStudy}, ${item.startYear}, ${item.endYear}, ${item.notes}, ${index}
        FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid
      `;
    }

    await sql`
      DELETE FROM v9.person_experiences
      WHERE person_id = (SELECT account.person_id FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid)
    `;
    for (const [index, item] of experiences.entries()) {
      await sql`
        INSERT INTO v9.person_experiences (
          organization_id, person_id, organization_name, role_title, kind,
          description, start_year, end_year, sort_order
        )
        SELECT ${orgId}, account.person_id, ${item.organizationName}, ${item.roleTitle},
          ${item.kind}, ${item.description}, ${item.startYear}, ${item.endYear}, ${index}
        FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid
      `;
    }

    await sql`
      DELETE FROM v9.person_skills
      WHERE person_id = (SELECT account.person_id FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid)
    `;
    for (const [index, label] of skills.entries()) {
      await sql`
        INSERT INTO v9.person_skills (organization_id, person_id, skill_label, sort_order)
        SELECT ${orgId}, account.person_id, ${label}, ${index}
        FROM v9.user_accounts AS account
        WHERE account.id = ${userId}::uuid
        ON CONFLICT (person_id, organization_id, skill_label) DO NOTHING
      `;
    }

    return { ok: true, message: "Perubahan tersimpan." };
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : "UnknownError";
    console.warn("[profile-cv] save failed", name);
    return { ok: false, message: "Data diri belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/**
 * Mengunggah foto profil atau banner hero (gambar JPEG/PNG/WebP, maks 3 MiB)
 * lewat layanan berkas organisasi (Cloudinary) — cakupan milik sendiri.
 */
export async function saveProfileMedia(formData: FormData): Promise<ProfileCvResult> {
  const identity = await requireIdentity("member:self");
  const kind = String(formData.get("kind") ?? "");
  if (kind !== "avatar" && kind !== "banner") {
    return { ok: false, message: "Jenis unggahan tidak dikenali." };
  }
  const submitted = formData.get("file");
  if (!(submitted instanceof File)) {
    return { ok: false, message: "Pilih satu berkas gambar untuk diunggah." };
  }
  if (!isAllowedFile(submitted) || !IMAGE_MIMES.has(submitted.type) || submitted.size > MAX_FILE_BYTES) {
    return { ok: false, message: "Format gambar harus JPEG, PNG, atau WebP (maksimal 3 MiB)." };
  }

  try {
    const bytes = await verifyFileSignature(submitted);
    const assetId = randomUUID();
    const category = kind === "avatar" ? "profile_photo" : "profile_banner";
    const extension = submitted.type === "image/png" ? "png" : submitted.type === "image/webp" ? "webp" : "jpg";
    const fileName = `${kind === "avatar" ? "foto-profil" : "banner-profil"}.${extension}`;
    const cloudinary = await uploadCloudinaryAsset({
      bytes,
      fileName,
      mimeType: submitted.type,
      organizationId: identity.organizationId,
      assetId,
    });

    const sql = getV9Sql();
    const orgId = identity.organizationId;
    const userId = identity.userId;

    await sql`
      INSERT INTO v9.file_assets (
        id, organization_id, uploaded_by, category, scope_kind, scope_ref,
        file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
        cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
        cloudinary_version, cloudinary_format
      )
      VALUES (
        ${assetId}::uuid, ${orgId}, ${userId}, ${category}, 'self', NULL,
        ${fileName}, ${submitted.type}, ${bytes.byteLength}, ${sha256Hex(bytes)},
        ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
        'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
      )
    `;

    // Penyimpanan basis data (fallback tanpa Cloudinary): simpan isi berkas di v9.file_blobs.
    if (cloudinary.asset_id === null) {
      await storeFileBlob(assetId, bytes);
    }

    await sql`
      INSERT INTO v9.person_profiles (person_id, organization_id, updated_at)
      SELECT account.person_id, ${orgId}, now()
      FROM v9.user_accounts AS account
      WHERE account.id = ${userId}::uuid
      ON CONFLICT (person_id) DO UPDATE SET updated_at = now()
    `;
    if (kind === "avatar") {
      await sql`
        UPDATE v9.person_profiles AS profile
        SET avatar_asset_id = ${assetId}::uuid, updated_at = now()
        WHERE profile.person_id = (
          SELECT account.person_id FROM v9.user_accounts AS account
          WHERE account.id = ${userId}::uuid
        )
      `;
    } else {
      await sql`
        UPDATE v9.person_profiles AS profile
        SET banner_asset_id = ${assetId}::uuid, updated_at = now()
        WHERE profile.person_id = (
          SELECT account.person_id FROM v9.user_accounts AS account
          WHERE account.id = ${userId}::uuid
        )
      `;
    }

    // Cabut unggahan lama dengan kategori yang sama (tetap dapat diganti kapan saja).
    await sql`
      UPDATE v9.file_assets AS asset
      SET status = 'revoked'
      WHERE asset.id <> ${assetId}::uuid
        AND asset.category = ${category}
        AND asset.uploaded_by = ${userId}
        AND asset.status = 'active'
    `;

    return {
      ok: true,
      message: kind === "avatar" ? "Foto profil diperbarui." : "Banner hero diperbarui.",
    };
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : "UnknownError";
    console.warn("[profile-cv] media upload failed", name);
    return {
      ok: false,
      message: "Unggahan belum berhasil. Pastikan gambar JPEG/PNG/WebP di bawah 3 MiB lalu coba kembali.",
    };
  }
}

/**
 * Menyimpan status personal — baris singkat di bawah nama pada profil
 * (maks 160 karakter), seperti "Tentang" pada aplikasi pesan. Milik sendiri.
 */
export async function simpanStatusPersonal(input: { statusPersonal?: unknown }): Promise<ProfileCvResult> {
  const identity = await requireIdentity("member:self");
  const statusPersonal = cleanText(input?.statusPersonal, 160);
  try {
    const sql = getV9Sql();
    await sql`
      INSERT INTO v9.person_profiles (person_id, organization_id, status_personal, updated_at)
      SELECT account.person_id, ${identity.organizationId}, ${statusPersonal}, now()
      FROM v9.user_accounts AS account
      WHERE account.id = ${identity.userId}::uuid
      ON CONFLICT (person_id) DO UPDATE
        SET status_personal = EXCLUDED.status_personal, updated_at = now()
    `;
    return { ok: true, message: "Status personal tersimpan." };
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : "UnknownError";
    console.warn("[profile-cv] status save failed", name);
    return { ok: false, message: "Status personal belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}

/** Kendali privasi profil: visibilitas tiap bagian + status aktivitas di direktori. */
export interface PrivasiProfilInput {
  tampilkanAktivitas?: unknown;
  tampilkanRingkasan?: unknown;
  tampilkanMinat?: unknown;
  tampilkanPendidikan?: unknown;
  tampilkanPengalaman?: unknown;
  tampilkanKeterampilan?: unknown;
}

/**
 * Menyimpan kendali privasi profil milik sendiri. Nonaktif berarti bagian
 * tersebut tidak ditampilkan kepada orang lain (direktori & profil anggota);
 * pemilik selalu melihat datanya sendiri.
 */
export async function simpanPrivasiProfil(input: PrivasiProfilInput): Promise<ProfileCvResult> {
  const identity = await requireIdentity("member:self");
  const aktif = (nilai: unknown): boolean => nilai === true;
  const tampilkanAktivitas = aktif(input?.tampilkanAktivitas);
  const tampilkanRingkasan = aktif(input?.tampilkanRingkasan);
  const tampilkanMinat = aktif(input?.tampilkanMinat);
  const tampilkanPendidikan = aktif(input?.tampilkanPendidikan);
  const tampilkanPengalaman = aktif(input?.tampilkanPengalaman);
  const tampilkanKeterampilan = aktif(input?.tampilkanKeterampilan);
  try {
    const sql = getV9Sql();
    await sql`
      INSERT INTO v9.person_profiles (
        person_id, organization_id,
        tampilkan_aktivitas, tampilkan_ringkasan, tampilkan_minat,
        tampilkan_pendidikan, tampilkan_pengalaman, tampilkan_keterampilan, updated_at
      )
      SELECT account.person_id, ${identity.organizationId},
        ${tampilkanAktivitas}, ${tampilkanRingkasan}, ${tampilkanMinat},
        ${tampilkanPendidikan}, ${tampilkanPengalaman}, ${tampilkanKeterampilan}, now()
      FROM v9.user_accounts AS account
      WHERE account.id = ${identity.userId}::uuid
      ON CONFLICT (person_id) DO UPDATE
        SET tampilkan_aktivitas = EXCLUDED.tampilkan_aktivitas,
            tampilkan_ringkasan = EXCLUDED.tampilkan_ringkasan,
            tampilkan_minat = EXCLUDED.tampilkan_minat,
            tampilkan_pendidikan = EXCLUDED.tampilkan_pendidikan,
            tampilkan_pengalaman = EXCLUDED.tampilkan_pengalaman,
            tampilkan_keterampilan = EXCLUDED.tampilkan_keterampilan,
            updated_at = now()
    `;
    return { ok: true, message: "Kendali privasi tersimpan." };
  } catch (reason) {
    const name = reason instanceof Error ? reason.name : "UnknownError";
    console.warn("[profile-cv] privacy save failed", name);
    return { ok: false, message: "Kendali privasi belum dapat disimpan. Periksa koneksi lalu coba kembali." };
  }
}
