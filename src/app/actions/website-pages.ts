"use server";

import { revalidatePath } from "next/cache";
import { clearTtlCache } from "@/lib/ttl-cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";

export interface WebsitePagesState { ok: boolean; message: string; }

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Rute sistem & halaman publik bawaan — tidak boleh ditimpa halaman CMS.
const RESERVED_SLUGS = new Set([
  "app", "studio", "portal", "api", "masuk", "keluar", "gabung", "verifikasi-email",
  "verifikasi-surat", "aktivasi-anggota", "profil", "program", "pelatihan", "kegiatan",
  "kabar", "galeri", "kemitraan", "dokumen", "faq", "kontak", "privasi", "bantuan",
  "kebijakan", "produk", "sitemap", "robots", "not-found", "error", "halaman",
]);

function validate(fields: { title: string; slug: string; summary: string; content: string; status: string; note: string }): string | null {
  if (fields.title.length < 3 || fields.title.length > 160) return "Judul halaman wajib 3–160 karakter.";
  if (fields.slug.length < 2 || fields.slug.length > 80 || !SLUG_PATTERN.test(fields.slug)) return "Alamat halaman (slug) hanya huruf kecil, angka, dan tanda hubung, panjang 2–80 karakter.";
  if (RESERVED_SLUGS.has(fields.slug)) return "Alamat halaman tersebut dipakai oleh rute sistem atau halaman bawaan. Pilih alamat lain.";
  if (fields.summary.length > 300) return "Ringkasan maksimal 300 karakter.";
  if (!fields.content.trim()) return "Isi halaman tidak boleh kosong.";
  if (fields.content.length > 50000) return "Isi halaman maksimal 50.000 karakter.";
  if (fields.status !== "draft" && fields.status !== "published") return "Status halaman tidak dikenal.";
  if (fields.note.length > 200) return "Catatan revisi maksimal 200 karakter.";
  return null;
}

function parsed(formData: FormData) {
  return {
    pageId: String(formData.get("id") ?? "").trim(),
    title: String(formData.get("judul") ?? "").trim(),
    slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
    summary: String(formData.get("ringkasan") ?? "").trim(),
    content: String(formData.get("isi") ?? "").replace(/\r\n/g, "\n"),
    status: String(formData.get("status") ?? "draft").trim(),
    note: String(formData.get("catatan") ?? "").trim(),
  };
}

/** Simpan halaman CMS (baru/ubah) + satu baris revisi atomik. */
export async function saveWebsitePage(_previous: WebsitePagesState, formData: FormData): Promise<WebsitePagesState> {
  const identity = await requireIdentity("cms:publish");
  const fields = parsed(formData);
  const invalid = validate(fields);
  if (invalid) return { ok: false, message: invalid };

  try {
    const sql = getV9Sql();
    if (!fields.pageId) {
      const result = await sql`
        WITH saved AS (
          INSERT INTO v9.website_pages (organization_id, slug, title, summary, content, status, created_by, updated_by)
          VALUES (${identity.organizationId}, ${fields.slug}, ${fields.title}, ${fields.summary || null}, ${fields.content}, ${fields.status}, ${identity.userId}, ${identity.userId})
          ON CONFLICT (organization_id, slug) DO NOTHING
          RETURNING id
        ), revision AS (
          INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, created_by)
          SELECT saved.id, ${identity.organizationId}, 1, ${fields.title}, ${fields.summary || null}, ${fields.content}, ${fields.status}, ${fields.note || null}, ${identity.userId}
          FROM saved RETURNING revision
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.organizationId}, ${identity.userId}, 'website.page.created', 'website_page', saved.id::text,
            jsonb_build_object('slug', ${fields.slug}::text, 'title', ${fields.title}::text, 'status', ${fields.status}::text)
          FROM saved RETURNING id
        )
        SELECT saved.id::text AS id, revision.revision FROM saved, revision
      `;
      if (!rowsFromResult<{ id: string }>(result).length) return { ok: false, message: "Alamat halaman sudah dipakai halaman lain. Pilih alamat berbeda." };
    } else {
      const result = await sql`
        WITH saved AS (
          UPDATE v9.website_pages SET
            slug = ${fields.slug}, title = ${fields.title}, summary = ${fields.summary || null},
            content = ${fields.content}, status = ${fields.status},
            updated_by = ${identity.userId}, updated_at = now()
          WHERE id = ${fields.pageId}::uuid AND organization_id = ${identity.organizationId}
          RETURNING id
        ), revision AS (
          INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, created_by)
          SELECT saved.id, ${identity.organizationId},
            (SELECT coalesce(max(previous.revision), 0) + 1 FROM v9.website_page_revisions AS previous WHERE previous.page_id = saved.id),
            ${fields.title}, ${fields.summary || null}, ${fields.content}, ${fields.status}, ${fields.note || null}, ${identity.userId}
          FROM saved RETURNING revision
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.organizationId}, ${identity.userId}, 'website.page.updated', 'website_page', saved.id::text,
            jsonb_build_object('slug', ${fields.slug}::text, 'title', ${fields.title}::text, 'status', ${fields.status}::text, 'revision', revision.revision)
          FROM saved, revision RETURNING id
        )
        SELECT saved.id::text AS id, revision.revision FROM saved, revision
      `;
      if (!rowsFromResult<{ id: string }>(result).length) return { ok: false, message: "Halaman tidak ditemukan atau sudah dihapus." };
    }
  } catch (reason) {
    if (reason instanceof Error && /unique|duplicate/i.test(reason.message)) {
      return { ok: false, message: "Alamat halaman sudah dipakai halaman lain. Pilih alamat berbeda." };
    }
    console.warn("[website-pages] save failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Penyimpanan gagal. Tidak ada perubahan yang tersimpan." };
  }

  clearTtlCache();
  revalidatePath("/studio/website");
  revalidatePath(`/${fields.slug}`);
  return { ok: true, message: fields.pageId ? `Halaman "${fields.title}" diperbarui — revisi baru tercatat.` : `Halaman "${fields.title}" dibuat dengan revisi #1.` };
}

/** Pulihkan isi halaman ke snapshot revisi tertentu (menambah revisi baru). */
export async function restoreWebsitePageRevision(_previous: WebsitePagesState, formData: FormData): Promise<WebsitePagesState> {
  const identity = await requireIdentity("cms:publish");
  const pageId = String(formData.get("id") ?? "").trim();
  const revision = Number.parseInt(String(formData.get("revisi") ?? ""), 10);
  if (!/^[0-9a-f-]{36}$/i.test(pageId) || !Number.isInteger(revision) || revision < 1) {
    return { ok: false, message: "Permintaan pemulihan tidak valid." };
  }

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH source AS MATERIALIZED (
        SELECT previous.page_id, previous.organization_id, previous.revision, previous.title, previous.summary, previous.content, previous.status
        FROM v9.website_page_revisions AS previous
        WHERE previous.page_id = ${pageId}::uuid
          AND previous.organization_id = ${identity.organizationId}
          AND previous.revision = ${revision}
      ), saved AS (
        UPDATE v9.website_pages AS page SET
          title = source.title, summary = source.summary, content = source.content, status = source.status,
          updated_by = ${identity.userId}, updated_at = now()
        FROM source WHERE page.id = source.page_id
        RETURNING page.id
      ), revision_row AS (
        INSERT INTO v9.website_page_revisions (page_id, organization_id, revision, title, summary, content, status, change_note, restored_from, created_by)
        SELECT source.page_id, source.organization_id,
          (SELECT coalesce(max(previous.revision), 0) + 1 FROM v9.website_page_revisions AS previous WHERE previous.page_id = source.page_id),
          source.title, source.summary, source.content, source.status,
          'Pemulihan revisi #' || source.revision, source.revision, ${identity.userId}
        FROM source JOIN saved ON true
        RETURNING revision
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'website.page.revision_restored', 'website_page', ${pageId},
          jsonb_build_object('restored_from', ${revision}::int, 'new_revision', revision_row.revision)
        FROM revision_row RETURNING id
      )
      SELECT revision_row.revision FROM revision_row
    `;
    const rows = rowsFromResult<{ revision: number }>(result);
    if (!rows.length) return { ok: false, message: "Revisi tidak ditemukan." };
    clearTtlCache();
    revalidatePath("/studio/website");
    return { ok: true, message: `Revisi #${revision} dipulihkan sebagai revisi #${rows[0].revision}.` };
  } catch {
    return { ok: false, message: "Versi sebelumnya tidak dapat dikembalikan. Halaman tidak berubah." };
  }
}

/** Hapus halaman beserta seluruh riwayat revisinya (dengan konfirmasi UI). */
export async function deleteWebsitePage(_previous: WebsitePagesState, formData: FormData): Promise<WebsitePagesState> {
  const identity = await requireIdentity("cms:publish");
  const pageId = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("judul") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(pageId)) return { ok: false, message: "Permintaan penghapusan tidak valid." };

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH deleted AS (
        DELETE FROM v9.website_pages
        WHERE id = ${pageId}::uuid AND organization_id = ${identity.organizationId}
        RETURNING id, slug
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'website.page.deleted', 'website_page', deleted.id::text,
          jsonb_build_object('slug', deleted.slug)
        FROM deleted RETURNING id
      )
      SELECT deleted.slug FROM deleted
    `;
    const rows = rowsFromResult<{ slug: string }>(result);
    if (!rows.length) return { ok: false, message: "Halaman tidak ditemukan atau sudah dihapus." };
    clearTtlCache();
    revalidatePath("/studio/website");
    return { ok: true, message: `Halaman "${title || rows[0].slug}" beserta seluruh revisinya dihapus.` };
  } catch {
    return { ok: false, message: "Penghapusan gagal. Tidak ada data yang berubah." };
  }
}
