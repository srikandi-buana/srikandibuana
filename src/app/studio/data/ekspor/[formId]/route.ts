import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  buildFormExportCsv, formExportColumns, type FormExportSubmission, type FormExportVersion,
} from "@/lib/field-form-export";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function tidakDitemukan(): Response {
  return new Response("Formulir tidak ditemukan.", { status: 404 });
}

/**
 * Ekspor dinamis jawaban formulir (CSV). Kolom disusun dari gabungan skema
 * seluruh versi terbit, dan setiap baris dilabeli versi skema saat diisi.
 * Akses mengikuti izin baca bidang; data organisasi lain tidak tersentuh.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ formId: string }> },
): Promise<Response> {
  const { formId } = await params;
  if (!UUID.test(formId)) return tidakDitemukan();
  const identity = await requireIdentity();
  const sql = getV9Sql();

  const formRows = rowsFromResult<{ id: string; field_key: string; title: string }>(await sql`
    SELECT id, field_key, title FROM v9.field_forms
    WHERE id = ${formId} AND organization_id = ${identity.organizationId}
    LIMIT 1
  `);
  const form = formRows[0];
  if (!form) return tidakDitemukan();
  if (!can(identity, `field:${form.field_key}:read`)) {
    return new Response("Akses ekspor jawaban formulir ditolak.", { status: 403 });
  }

  const versionRows = rowsFromResult<FormExportVersion>(await sql`
    SELECT version_no, schema_fields
    FROM v9.field_form_versions
    WHERE form_id = ${formId}
      AND organization_id = ${identity.organizationId}
      AND status = 'published'
    ORDER BY version_no
  `);
  const submissionRows = rowsFromResult<FormExportSubmission>(await sql`
    SELECT versions.version_no, subs.answers, subs.respondent_name,
      to_char(subs.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
    FROM v9.field_form_submissions AS subs
    INNER JOIN v9.field_form_versions AS versions
      ON versions.id = subs.version_id
      AND versions.organization_id = subs.organization_id
    WHERE subs.form_id = ${formId}
      AND subs.organization_id = ${identity.organizationId}
    ORDER BY subs.created_at, subs.id
  `);

  const csv = buildFormExportCsv(formExportColumns(versionRows), submissionRows);
  // Jejak ekspor (D12): setiap ekspor tercatat — siapa, apa, kapan.
  await sql`
    INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state, occurred_at)
    VALUES (${identity.organizationId}, ${identity.userId}, 'studio.data.exported', 'field_form', ${formId},
      jsonb_build_object('judul', ${form.title}::text, 'baris', ${submissionRows.length}::int, 'sumber', 'ekspor-formulir'), now())
  `;
  const tanggal = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="jawaban-formulir-${formId.slice(0, 8)}-${tanggal}.csv"`,
    },
  });
}
