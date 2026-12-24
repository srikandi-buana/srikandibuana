import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  MAX_FILE_BYTES, getCloudinaryConfig, isAllowedDocumentCenterFile, isAllowedFile,
  sanitizeStoredFileName, sha256Hex, storeFileBlob, uploadCloudinaryAsset, verifyFileSignature,
} from "@/lib/cloudinary-files";
import {
  fileAssetsHasDocumentCenterColumns, fileAssetsHasReviewColumns, isOdfMime,
  normalizeDocumentClass, ZIP_CONTAINER_MIMES,
} from "@/lib/dokumen-center";
import { validateZipArchive } from "@/lib/zip-validation";
import { isSameOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET() {
  const identity = await getIdentity();
  if (!identity || !can(identity, "files:upload")) {
    return fail("Akses pemeriksaan penyimpanan tidak diizinkan.", 403);
  }

  try {
    getCloudinaryConfig();
    return NextResponse.json({ ready: true }, {
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    const invalidConfiguration =
      error instanceof Error && error.message.includes("invalid");
    return NextResponse.json({
      ready: false,
      code: invalidConfiguration ? "invalid_configuration" : "not_configured",
      error: "Layanan penyimpanan belum siap. Administrator perlu memeriksa konfigurasi Cloudinary.",
    }, {
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
}

export async function POST(request: Request) {
  const identity = await getIdentity();
  if (!identity || !can(identity, "files:upload")) return fail("Akses unggah tidak diizinkan.", 403);
  const bearerAuthenticated = /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");
  if (!bearerAuthenticated && !isSameOrigin(request.headers.get("origin"), [request.headers.get("host"), request.headers.get("x-forwarded-host")])) {
    return fail("Permintaan lintas situs ditolak.", 403);
  }

  let phase: "validation" | "cloudinary_upload" | "database_persist" = "validation";
  let cloudinaryUploaded = false;

  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_FILE_BYTES + 128 * 1024) {
      return fail("Ukuran permintaan melebihi batas unggahan 3 MiB.", 413);
    }
    const form = await request.formData();
    const submitted = form.get("file");
    if (!(submitted instanceof File)) return fail("Pilih satu berkas untuk diunggah.", 400);
    const fileName = sanitizeStoredFileName(submitted.name);
    // Mandat Document Center T1: unggahan Pusat Berkas (context=dokumen) hanya
    // menerima tipe dokumen yang magic bytes-nya sudah tervalidasi; media
    // (gambar/video) ditolak dengan pesan jujur — domainnya Galeri/Media Center.
    const documentCenterContext = String(form.get("context") ?? "") === "dokumen";
    if (!fileName) return fail("Nama berkas tidak valid.", 400);
    if (documentCenterContext) {
      if (!isAllowedDocumentCenterFile(submitted)) {
        return fail(
          "Pusat Dokumen hanya menerima dokumen: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ODT/ODS/ODP, CSV, dan ZIP (maks 3 MiB). Gambar dan video dikelola melalui Galeri / Media Center.",
          400,
        );
      }
    } else if (!isAllowedFile(submitted)) {
      return fail("Format tidak didukung atau ukuran melebihi 3 MiB.", 400);
    }

    const scope = String(form.get("scope_kind") ?? "self");
    if (!["self", "field", "organization"].includes(scope)) return fail("Lingkup berkas tidak valid.", 400);
    if (scope === "organization" && !can(identity, "files:manage")) {
      return fail("Hanya pengelola organisasi yang dapat mengunggah berkas lingkup organisasi.", 403);
    }
    if (scope === "field" && !identity.field) {
      return fail("Akun ini tidak memiliki lingkup bidang aktif.", 403);
    }

    const category = String(form.get("category") ?? "general").trim().slice(0, 60) || "general";
    // Metadata klasifikasi Pusat Dokumen (T1) — hanya dari konteks dokumen; nilai
    // kelas tak dikenal DITOLAK (400), bukan didiamkan.
    const documentClass = documentCenterContext ? normalizeDocumentClass(form.get("document_class")) : null;
    if (documentCenterContext && form.get("document_class") && !documentClass) {
      return fail("Klasifikasi dokumen tidak dikenal. Pilih Publik, Anggota, atau Arsip Internal.", 400);
    }
    const title = documentCenterContext ? String(form.get("title") ?? "").trim().slice(0, 200) || null : null;
    const description = documentCenterContext ? String(form.get("description") ?? "").trim().slice(0, 2000) || null : null;
    const bytes = await verifyFileSignature(submitted);
    if (bytes.byteLength > MAX_FILE_BYTES) return fail("Ukuran berkas melebihi 3 MiB.", 400);

    // T2 mandat Document Center: setiap kontainer ZIP (ZIP/OOXML/ODF) wajib lolos
    // validasi struktur — path traversal, ZIP bomb, executable, arsip bersarang.
    // Validasi struktur ≠ antivirus; malware scan tidak tersedia (#D2=C, jujur).
    let zipValidated = false;
    if (documentCenterContext && ZIP_CONTAINER_MIMES.has(submitted.type)) {
      const verdict = validateZipArchive(bytes, { requireOdfMimetype: isOdfMime(submitted.type) });
      if (!verdict.ok) {
        return fail(`Berkas tidak lolos validasi arsip: ${verdict.reason}.`, 400);
      }
      zipValidated = true;
    }

    // T2: deteksi duplikat (sha256) HANYA terhadap berkas yang memang terlihat oleh
    // pengunggah (milik sendiri / lingkup organisasi / bidangnya) — tidak membocorkan
    // keberadaan berkas privat akun lain (mandat §G). allow_duplicate=true = sadar.
    const contentSha256 = sha256Hex(bytes);
    if (documentCenterContext && String(form.get("allow_duplicate") ?? "") !== "true") {
      const dupSql = getV9Sql();
      const duplicate = rowsFromResult<{ file_name: string; created_at: string }>(await dupSql`
        SELECT asset.file_name, asset.created_at::text AS created_at
        FROM v9.file_assets AS asset
        WHERE asset.organization_id = ${identity.organizationId}
          AND asset.sha256 = ${contentSha256}
          AND asset.status = 'active'
          AND (
            asset.uploaded_by = ${identity.userId}
            OR asset.scope_kind = 'organization'
            OR (asset.scope_kind = 'field' AND asset.scope_ref = ${identity.field ?? null})
          )
        ORDER BY asset.created_at DESC
        LIMIT 1
      `)[0];
      if (duplicate) {
        return fail(
          `Berkas identik sudah ada di ruang Anda: "${duplicate.file_name}" (diunggah ${new Date(duplicate.created_at).toLocaleDateString("id-ID")}). Unggahan dibatalkan untuk menghindari duplikat — hapus berkas lama atau ulangi dengan izin duplikat bila memang disengaja.`,
          409,
        );
      }
    }

    const id = randomUUID();
    phase = "cloudinary_upload";
    const cloudinary = await uploadCloudinaryAsset({
      bytes,
      fileName,
      mimeType: submitted.type,
      organizationId: identity.organizationId,
      assetId: id,
    });
    cloudinaryUploaded = true;
    phase = "database_persist";
    const sql = getV9Sql();
    // Kompatibilitas penerapan (mandat §8): produksi dapat menjalankan kode ini
    // SEBELUM migrasi 0133 diterapkan. Bila kolom klasifikasi belum ada, unggahan
    // tetap tersimpan TANPA kolom baru (jujur — bukan 500), lalu dicatat di audit.
    const documentColumnsReady = await fileAssetsHasDocumentCenterColumns(sql);
    // T3 (mandat §E): dokumen kelas Publik TIDAK langsung terbit — status review
    // awal 'menunggu' dicatat bila kolom 0134 sudah ada (kompatibilitas penerapan).
    const reviewColumnsReady = documentColumnsReady && await fileAssetsHasReviewColumns(sql);
    const initialReviewStatus = documentClass === "publik" ? "menunggu" : null;
    const inserted = documentColumnsReady && reviewColumnsReady
      ? await sql`
      WITH asset AS (
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format,
          document_class, title, description, review_status
        )
        VALUES (
          ${id}, ${identity.organizationId}, ${identity.userId}, ${category},
          ${scope}, ${scope === "field" ? identity.field ?? null : null},
          ${fileName}, ${submitted.type}, ${bytes.byteLength}, ${contentSha256},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null},
          ${documentClass}, ${title}, ${description}, ${initialReviewStatus}
        )
        RETURNING id, file_name, mime_type, size_bytes, created_at
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'file.uploaded',
          'file_asset', asset.id::text,
          jsonb_build_object('file_name', asset.file_name, 'mime_type', asset.mime_type,
            'size_bytes', asset.size_bytes, 'scope_kind', ${scope}::text, 'category', ${category}::text,
            'document_class', ${documentClass}::text, 'document_center', ${documentCenterContext}::boolean,
            'zip_validated', ${zipValidated}::boolean, 'sha256', ${contentSha256}::text,
            'review_status', ${initialReviewStatus}::text)
        FROM asset
        RETURNING id
      )
      SELECT asset.id::text AS id, asset.file_name, asset.mime_type, asset.size_bytes
      FROM asset INNER JOIN audit ON true
    `
      : documentColumnsReady
      ? await sql`
      WITH asset AS (
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format,
          document_class, title, description
        )
        VALUES (
          ${id}, ${identity.organizationId}, ${identity.userId}, ${category},
          ${scope}, ${scope === "field" ? identity.field ?? null : null},
          ${fileName}, ${submitted.type}, ${bytes.byteLength}, ${contentSha256},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null},
          ${documentClass}, ${title}, ${description}
        )
        RETURNING id, file_name, mime_type, size_bytes, created_at
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'file.uploaded',
          'file_asset', asset.id::text,
          jsonb_build_object('file_name', asset.file_name, 'mime_type', asset.mime_type,
            'size_bytes', asset.size_bytes, 'scope_kind', ${scope}::text, 'category', ${category}::text,
            'document_class', ${documentClass}::text, 'document_center', ${documentCenterContext}::boolean,
            'zip_validated', ${zipValidated}::boolean, 'sha256', ${contentSha256}::text)
        FROM asset
        RETURNING id
      )
      SELECT asset.id::text AS id, asset.file_name, asset.mime_type, asset.size_bytes
      FROM asset INNER JOIN audit ON true
    `
      : await sql`
      WITH asset AS (
        INSERT INTO v9.file_assets (
          id, organization_id, uploaded_by, category, scope_kind, scope_ref,
          file_name, mime_type, size_bytes, sha256, cloudinary_asset_id,
          cloudinary_public_id, cloudinary_resource_type, cloudinary_delivery_type,
          cloudinary_version, cloudinary_format
        )
        VALUES (
          ${id}, ${identity.organizationId}, ${identity.userId}, ${category},
          ${scope}, ${scope === "field" ? identity.field ?? null : null},
          ${fileName}, ${submitted.type}, ${bytes.byteLength}, ${contentSha256},
          ${cloudinary.asset_id}, ${cloudinary.public_id}, ${cloudinary.resource_type},
          'authenticated', ${cloudinary.version}, ${cloudinary.format ?? null}
        )
        RETURNING id, file_name, mime_type, size_bytes, created_at
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${identity.organizationId}, ${identity.userId}, 'file.uploaded',
          'file_asset', asset.id::text,
          jsonb_build_object('file_name', asset.file_name, 'mime_type', asset.mime_type,
            'size_bytes', asset.size_bytes, 'scope_kind', ${scope}::text, 'category', ${category}::text,
            'document_center', ${documentCenterContext}::boolean,
            'zip_validated', ${zipValidated}::boolean, 'sha256', ${contentSha256}::text,
            'document_center_columns', 'migrasi-0133-belum-diterapkan')
        FROM asset
        RETURNING id
      )
      SELECT asset.id::text AS id, asset.file_name, asset.mime_type, asset.size_bytes
      FROM asset INNER JOIN audit ON true
    `;
    const row = rowsFromResult<{ id: string; file_name: string; mime_type: string; size_bytes: number }>(inserted)[0];
    if (!row) return fail("Berkas tersimpan di Cloudinary, tetapi pencatatan metadata gagal. Hubungi administrator.", 502);

    // Penyimpanan basis data (fallback tanpa Cloudinary): isi berkas ke v9.file_blobs.
    if (cloudinary.asset_id === null) {
      await storeFileBlob(id, bytes);
    }

    const uploadedMessage = initialReviewStatus === "menunggu"
      ? "Berkas tersimpan. Dokumen berklasifikasi Publik berstatus MENUNGGU REVIEW — tidak otomatis terbit hanya karena diunggah (mandat §E)."
      : "Berkas berhasil diunggah.";
    return NextResponse.json({ ...row, message: uploadedMessage }, {
      status: 201,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    const candidateCode =
      error && typeof error === "object" && "code" in error ? error.code : null;
    const databaseCode =
      typeof candidateCode === "string" && /^[A-Z0-9]{5}$/.test(candidateCode)
        ? candidateCode
        : null;
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error("[file-upload] Upload failed", {
      phase,
      errorType,
      databaseCode: databaseCode ?? "unavailable",
      cloudinaryUploaded,
    });
    if (cloudinaryUploaded && phase === "database_persist") {
      return fail(
        "Berkas sudah diterima penyimpanan Cloudinary, tetapi metadata aplikasi belum tersimpan. Jangan unggah ulang berkas yang sama; administrator perlu memulihkan pencatatannya.",
        502,
      );
    }
    return fail(error instanceof Error && error.message.includes("not configured")
      ? "Layanan penyimpanan belum dikonfigurasi oleh administrator."
      : "Unggahan gagal pada tahap pengiriman ke penyimpanan. Periksa berkas dan koneksi, lalu coba kembali.", 502);
  }
}
