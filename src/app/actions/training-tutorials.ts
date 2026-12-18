"use server";

import { revalidatePath } from "next/cache";
import { clearTtlCache } from "@/lib/ttl-cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { isPlausibleVideoUrl } from "@/lib/video-embed";

/**
 * Tutorial & video pembelajaran — konten belajar terkelola (gate cms:publish).
 * Simpan/hapus selalu disertai satu baris audit atomik (CTE chain); tautan
 * video divalidasi sebagai URL http(s) sebelum tersimpan.
 */

export interface TrainingTutorialState { ok: boolean; message: string; }

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function validate(fields: { title: string; slug: string; summary: string; body: string; videoUrl: string; duration: string; category: string; status: string }): string | null {
  if (fields.title.length < 3 || fields.title.length > 160) return "Judul tutorial wajib 3–160 karakter.";
  if (fields.slug.length < 2 || fields.slug.length > 80 || !SLUG_PATTERN.test(fields.slug)) return "Alamat tutorial (slug) hanya huruf kecil, angka, dan tanda hubung, panjang 2–80 karakter.";
  if (fields.summary.length > 300) return "Ringkasan maksimal 300 karakter.";
  if (!fields.body.trim()) return "Isi tutorial tidak boleh kosong.";
  if (fields.body.length > 50000) return "Isi tutorial maksimal 50.000 karakter.";
  if (fields.videoUrl && !isPlausibleVideoUrl(fields.videoUrl)) return "Tautan video harus berupa alamat web http atau https yang valid.";
  if (fields.duration.length > 40) return "Label durasi maksimal 40 karakter.";
  if (fields.category.length > 120) return "Kategori maksimal 120 karakter.";
  if (!["draft", "published", "archived"].includes(fields.status)) return "Status tutorial tidak dikenal.";
  return null;
}

function parsed(formData: FormData) {
  return {
    tutorialId: String(formData.get("id") ?? "").trim(),
    title: String(formData.get("judul") ?? "").trim(),
    slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
    summary: String(formData.get("ringkasan") ?? "").trim(),
    body: String(formData.get("isi") ?? "").replace(/\r\n/g, "\n"),
    videoUrl: String(formData.get("video_url") ?? "").trim(),
    duration: String(formData.get("durasi") ?? "").trim(),
    category: String(formData.get("kategori") ?? "").trim(),
    status: String(formData.get("status") ?? "draft").trim(),
  };
}

function refresh(title: string, slug: string): void {
  clearTtlCache();
  revalidatePath("/studio/tutorial");
  revalidatePath("/tutorial");
  if (slug) revalidatePath(`/tutorial/${slug}`);
  void title;
}

/** Simpan tutorial (baru/ubah) + baris audit atomik. Slug unik per organisasi. */
export async function saveTrainingTutorial(_previous: TrainingTutorialState, formData: FormData): Promise<TrainingTutorialState> {
  const identity = await requireIdentity("cms:publish");
  const fields = parsed(formData);
  const invalid = validate(fields);
  if (invalid) return { ok: false, message: invalid };

  try {
    const sql = getV9Sql();
    if (!fields.tutorialId) {
      const result = await sql`
        WITH saved AS (
          INSERT INTO v9.training_tutorials (
            organization_id, slug, title, summary, body, video_url, duration_label,
            category_label, status, created_by, updated_by
          )
          VALUES (
            ${identity.organizationId}, ${fields.slug}, ${fields.title}, ${fields.summary || null},
            ${fields.body}, ${fields.videoUrl || null}, ${fields.duration || null},
            ${fields.category || null}, ${fields.status}, ${identity.userId}, ${identity.userId}
          )
          ON CONFLICT (organization_id, slug) DO NOTHING
          RETURNING id
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.organizationId}, ${identity.userId}, 'training.tutorial.created', 'training_tutorial', saved.id::text,
            jsonb_build_object('slug', ${fields.slug}::text, 'title', ${fields.title}::text, 'status', ${fields.status}::text)
          FROM saved RETURNING id
        )
        SELECT saved.id::text AS id FROM saved
      `;
      if (!rowsFromResult<{ id: string }>(result).length) {
        return { ok: false, message: "Alamat tutorial sudah dipakai tutorial lain. Pilih alamat berbeda." };
      }
    } else {
      const result = await sql`
        WITH saved AS (
          UPDATE v9.training_tutorials SET
            slug = ${fields.slug}, title = ${fields.title}, summary = ${fields.summary || null},
            body = ${fields.body}, video_url = ${fields.videoUrl || null},
            duration_label = ${fields.duration || null}, category_label = ${fields.category || null},
            status = ${fields.status}, updated_by = ${identity.userId}, updated_at = now()
          WHERE id = ${fields.tutorialId}::uuid AND organization_id = ${identity.organizationId}
          RETURNING id
        ), audit AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
          SELECT ${identity.organizationId}, ${identity.userId}, 'training.tutorial.updated', 'training_tutorial', saved.id::text,
            jsonb_build_object('slug', ${fields.slug}::text, 'title', ${fields.title}::text, 'status', ${fields.status}::text)
          FROM saved RETURNING id
        )
        SELECT saved.id::text AS id FROM saved
      `;
      if (!rowsFromResult<{ id: string }>(result).length) {
        return { ok: false, message: "Tutorial tidak ditemukan atau sudah dihapus." };
      }
    }
  } catch (reason) {
    if (reason instanceof Error && /unique|duplicate/i.test(reason.message)) {
      return { ok: false, message: "Alamat tutorial sudah dipakai tutorial lain. Pilih alamat berbeda." };
    }
    console.warn("[training-tutorials] save failed", reason instanceof Error ? reason.name : "UnknownError");
    return { ok: false, message: "Penyimpanan gagal. Tidak ada perubahan yang tersimpan." };
  }

  refresh(fields.title, fields.slug);
  return { ok: true, message: fields.tutorialId ? `Tutorial \"${fields.title}\" diperbarui.` : `Tutorial \"${fields.title}\" dibuat.` };
}

/** Hapus tutorial beserta jejak auditnya. */
export async function deleteTrainingTutorial(_previous: TrainingTutorialState, formData: FormData): Promise<TrainingTutorialState> {
  const identity = await requireIdentity("cms:publish");
  const tutorialId = String(formData.get("id") ?? "").trim();
  const title = String(formData.get("judul") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(tutorialId)) return { ok: false, message: "Permintaan penghapusan tidak valid." };

  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH deleted AS (
        DELETE FROM v9.training_tutorials
        WHERE id = ${tutorialId}::uuid AND organization_id = ${identity.organizationId}
        RETURNING id, slug, title
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'training.tutorial.deleted', 'training_tutorial', deleted.id::text,
          jsonb_build_object('slug', deleted.slug, 'title', deleted.title)
        FROM deleted RETURNING id
      )
      SELECT deleted.slug, deleted.title FROM deleted
    `;
    const rows = rowsFromResult<{ slug: string; title: string }>(result);
    if (!rows.length) return { ok: false, message: "Tutorial tidak ditemukan atau sudah dihapus." };
    refresh(rows[0].title, rows[0].slug);
    return { ok: true, message: `Tutorial \"${title || rows[0].title}\" dihapus.` };
  } catch {
    return { ok: false, message: "Penghapusan gagal. Tidak ada data yang berubah." };
  }
}
