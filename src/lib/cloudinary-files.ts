import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export const MAX_FILE_BYTES = 3 * 1024 * 1024;

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface CloudinaryUploadResult {
  asset_id: string;
  public_id: string;
  version: number;
  resource_type: "image" | "video" | "raw";
  format?: string;
  bytes: number;
}

/** Hasil unggahan ketika Cloudinary tidak dikonfigurasi — isi berkas tersimpan di v9.file_blobs. */
export interface DatabaseUploadResult {
  asset_id: null;
  public_id: null;
  version: null;
  resource_type: null;
  format: null;
}

export type StoredUploadResult = CloudinaryUploadResult | DatabaseUploadResult;

/** Baris v9.file_assets — kolom Cloudinary dapat NULL untuk penyimpanan basis data. */
export interface StoredAssetRow extends Omit<StoredFileAsset,
  "cloudinary_asset_id" | "cloudinary_public_id" | "cloudinary_resource_type" |
  "cloudinary_delivery_type" | "cloudinary_version"
> {
  cloudinary_asset_id: string | null;
  cloudinary_public_id: string | null;
  cloudinary_resource_type: "image" | "video" | "raw" | null;
  cloudinary_delivery_type: "authenticated" | null;
  cloudinary_version: number | null;
}

export interface StoredFileAsset {
  id: string;
  organization_id: string;
  uploaded_by: string | null;
  category: string;
  scope_kind: "organization" | "field" | "self";
  scope_ref: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  cloudinary_asset_id: string;
  cloudinary_public_id: string;
  cloudinary_resource_type: "image" | "video" | "raw";
  cloudinary_delivery_type: "authenticated";
  cloudinary_version: number;
  cloudinary_format: string | null;
  status: "active" | "revoked";
}

export function getCloudinaryConfig(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary environment is not configured.");
  }
  if (!/^[a-z0-9-]{2,64}$/i.test(cloudName) || !/^\d+$/.test(apiKey)) {
    throw new Error("Cloudinary environment is invalid.");
  }
  return { cloudName, apiKey, apiSecret };
}

/**
 * True ketika kredensial CLOUDINARY_* tersedia. Tanpa kredensial, penyimpanan
 * berkas otomatis memakai basis data (v9.file_blobs) agar unggahan — termasuk
 * foto profil dan banner — tetap berfungsi.
 */
export function isCloudinaryConfigured(): boolean {
  try {
    getCloudinaryConfig();
    return true;
  } catch {
    return false;
  }
}

/** Menyimpan isi berkas ke v9.file_blobs (fallback ketika Cloudinary tidak dikonfigurasi). */
export async function storeFileBlob(assetId: string, bytes: Buffer): Promise<void> {
  const sql = getV9Sql();
  const hex = bytes.toString("hex");
  await sql`
    INSERT INTO v9.file_blobs (asset_id, content)
    VALUES (${assetId}::uuid, decode(${hex}, 'hex'))
    ON CONFLICT (asset_id) DO NOTHING
  `;
}

/**
 * Mengambil isi berkas dari v9.file_blobs dalam heksadesimal (driver-agnostik:
 * bekerja sama untuk Neon HTTP, postgres.js, maupun PGlite).
 */
export async function readStoredFileBlob(assetId: string): Promise<Buffer | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{ content_hex: string }>(await sql`
    SELECT encode(content, 'hex') AS content_hex
    FROM v9.file_blobs
    WHERE asset_id = ${assetId}::uuid
    LIMIT 1
  `);
  const hex = rows[0]?.content_hex;
  if (!hex) return null;
  return Buffer.from(hex, "hex");
}

export function sanitizeStoredFileName(value: string): string {
  const leaf = value.replace(/\\/g, "/").split("/").pop() ?? "";
  return leaf
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^\p{L}\p{N} ._()\-]/gu, "_")
    .trim()
    .slice(0, 180);
}

export function resourceTypeForMime(mimeType: string): "image" | "video" | "raw" {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  return "raw";
}

/**
 * Mandat Document Center T1+T2 (#D1/#D5/#D8): allowlist KHUSUS unggahan Pusat
 * Berkas — dokumen saja. Sejak T2, DOC/XLS/PPT (OLE2), ODT/ODS/ODP (kontainer
 * ZIP), CSV (teks UTF-8) dan ZIP diterima karena VALIDATOR-nya sudah ada:
 * `verifyFileSignature` (magic bytes) + `validateZipArchive` (struktur arsip,
 * path traversal/ZIP bomb/executable/arsip bersarang) untuk semua kontainer ZIP.
 * Validasi struktur ≠ antivirus — malware scan TIDAK ADA dan TIDAK diklaim (#D2=C).
 * Gambar/video BUKAN jenis utama Pusat Dokumen — dikelola melalui Galeri.
 * Allowlist GLOBAL `isAllowedFile` SENGAJA tidak diperluas (layanan bersama).
 */
export function isAllowedDocumentCenterFile(file: File): boolean {
  const allowed = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/msword",
    "application/vnd.ms-excel",
    "application/vnd.ms-powerpoint",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/vnd.oasis.opendocument.presentation",
    "text/csv",
    "application/csv",
    "application/zip",
  ]);
  return file.size > 0 && file.size <= MAX_FILE_BYTES && allowed.has(file.type);
}

export function isAllowedFile(file: File): boolean {
  const allowed = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "video/mp4",
  ]);
  return file.size > 0 && file.size <= MAX_FILE_BYTES && allowed.has(file.type);
}

function isValidUtf8(bytes: Buffer): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export async function verifyFileSignature(file: File): Promise<Buffer> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = file.type;
  const valid =
    (mime === "application/pdf" && bytes.subarray(0, 5).toString("ascii") === "%PDF-") ||
    (mime === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (mime === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) ||
    (mime === "image/webp" && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") ||
    (mime.startsWith("application/vnd.openxmlformats-officedocument.") && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    // T2 Document Center: dokumen Office lawas = kontainer OLE2 (magic 8 byte).
    ((mime === "application/msword" || mime === "application/vnd.ms-excel" || mime === "application/vnd.ms-powerpoint") &&
      bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) ||
    // T2: ZIP & ODF = kontainer ZIP (validasi struktur menyusul di validateZipArchive).
    ((mime === "application/zip" || mime.startsWith("application/vnd.oasis.opendocument.")) &&
      bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05) && (bytes[3] === 0x04 || bytes[3] === 0x06)) ||
    // T2: CSV = teks — tanpa byte NUL dan wajib UTF-8 sah (jali percaya ekstensi, mandat §C).
    ((mime === "text/csv" || mime === "application/csv") && bytes.length > 0 && !bytes.includes(0) && isValidUtf8(bytes)) ||
    (mime === "video/mp4" && bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp");
  if (!valid) throw new Error("Isi berkas tidak cocok dengan format yang diizinkan.");
  return bytes;
}

export async function uploadCloudinaryAsset(input: {
  bytes: Buffer;
  fileName: string;
  mimeType: string;
  organizationId: string;
  assetId: string;
}): Promise<StoredUploadResult> {
  if (!isCloudinaryConfigured()) {
    // Fallback basis data: env CLOUDINARY_* belum tersedia. Pemanggil wajib
    // menyimpan isi berkas ke v9.file_blobs (storeFileBlob) saat hasil ini.
    return {
      asset_id: null,
      public_id: null,
      version: null,
      resource_type: null,
      format: null,
    };
  }
  const config = getCloudinaryConfig();
  const resourceType = resourceTypeForMime(input.mimeType);
  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.bytes)], { type: input.mimeType });
  form.set("file", blob, input.fileName);
  form.set("folder", `srikandi-buana/${input.organizationId}`);
  const rawExtensionByMime: Record<string, string> = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  };
  const publicId = resourceType === "raw"
    ? `${input.assetId}.${rawExtensionByMime[input.mimeType] ?? "bin"}`
    : input.assetId;
  form.set("public_id", publicId);
  form.set("type", "authenticated");
  form.set("overwrite", "false");
  form.set("unique_filename", "false");
  form.set("use_filename", "false");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/${resourceType}/upload`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}`,
      },
      body: form,
      cache: "no-store",
    },
  );
  const payload = await response.json() as CloudinaryUploadResult & { error?: { message?: string } };
  if (!response.ok || !payload.asset_id || !payload.public_id || !payload.version || payload.bytes !== input.bytes.byteLength) {
    throw new Error(payload.error?.message || "Cloudinary menolak unggahan berkas.");
  }
  return payload;
}

export function sha256Hex(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createOpaqueShareToken(): string {
  return randomBytes(32).toString("base64url");
}

function cloudinaryUrlSignature(value: string, secret: string): string {
  const digest = createHash("sha1").update(value + secret).digest("base64");
  return digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "").slice(0, 8);
}

/** Creates a signed delivery URL for an authenticated Cloudinary asset. */
export function getCloudinarySignedDeliveryUrl(asset: Pick<StoredFileAsset,
  "cloudinary_public_id" | "cloudinary_resource_type" | "cloudinary_delivery_type" | "cloudinary_version" | "cloudinary_format"
>): string {
  const config = getCloudinaryConfig();
  if (asset.cloudinary_delivery_type !== "authenticated") {
    throw new Error("Unsupported Cloudinary delivery type.");
  }
  const publicId = asset.cloudinary_public_id
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const rawHasExtension = asset.cloudinary_resource_type === "raw" &&
    !!asset.cloudinary_format &&
    asset.cloudinary_public_id.toLowerCase().endsWith(`.${asset.cloudinary_format.toLowerCase()}`);
  const extension = asset.cloudinary_resource_type !== "raw" && asset.cloudinary_format
    ? `.${asset.cloudinary_format}`
    : asset.cloudinary_resource_type === "raw" && asset.cloudinary_format && !rawHasExtension
      ? `.${asset.cloudinary_format}`
      : "";
  const versionPath = `v${asset.cloudinary_version}/`;
  const signingPayload = `${versionPath}${asset.cloudinary_public_id}${extension}`;
  const signature = cloudinaryUrlSignature(signingPayload, config.apiSecret);
  return `https://res.cloudinary.com/${config.cloudName}/${asset.cloudinary_resource_type}/authenticated/s--${signature}--/${versionPath}${publicId}${extension}`;
}

/**
 * Mengambil isi berkas milik suatu aset: dari Cloudinary bila aset tersimpan di
 * sana, atau dari v9.file_blobs untuk penyimpanan basis data.
 */
export async function fetchStoredAsset(asset: StoredAssetRow): Promise<Response> {
  if (
    asset.cloudinary_public_id &&
    asset.cloudinary_resource_type &&
    asset.cloudinary_version !== null &&
    asset.cloudinary_delivery_type === "authenticated"
  ) {
    return fetchCloudinaryAsset(asset as unknown as StoredFileAsset);
  }
  const bytes = await readStoredFileBlob(asset.id);
  if (!bytes) {
    throw new Error("Stored file blob was not found.");
  }
  return new Response(new Uint8Array(bytes));
}

export async function fetchCloudinaryAsset(asset: StoredFileAsset): Promise<Response> {
  const url = getCloudinarySignedDeliveryUrl(asset);
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok || !response.body) {
    throw new Error(`Cloudinary delivery failed (${response.status}).`);
  }
  return response;
}

export function attachmentDisposition(fileName: string, inline: boolean): string {
  const safeName = sanitizeStoredFileName(fileName) || "berkas";
  const fallback = safeName.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "berkas";
  return `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(safeName)}`;
}
