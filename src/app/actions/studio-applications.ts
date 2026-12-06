"use server";

import { revalidatePath } from 'next/cache';
import { requireIdentity } from '@/lib/session';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { isStudioAdministrator, parseApplicationStatusChange } from '@/lib/studio-controls';

export async function changeStudioApplicationStatus(_previous: { ok: boolean; message: string }, form: FormData) {
  const identity = await requireIdentity();
  if (!isStudioAdministrator(identity.roleKey)) return { ok: false, message: 'Perubahan status aplikasi hanya untuk administrator platform/organisasi.' };
  const change = parseApplicationStatusChange(form);
  if (!change) return { ok: false, message: 'Periksa alasan (10–1000 karakter), kode konfirmasi, dan versi data.' };
  const { field, enabled, version, reason } = change;
  try {
    const sql = getV9Sql();
    const result = rowsFromResult<{ id: string }>(await sql`
      WITH before_row AS MATERIALIZED (
        SELECT app.organization_id, app.field_key, app.is_enabled, app.updated_at
        FROM v9.field_applications AS app
        INNER JOIN v9.organization_units AS unit
          ON unit.id = app.unit_id AND unit.organization_id = app.organization_id
        WHERE app.organization_id = ${identity.organizationId} AND app.field_key = ${field}
          AND app.updated_at = ${version}::timestamptz
          AND app.is_enabled IS DISTINCT FROM ${enabled}
          AND (${enabled} = false OR unit.is_active = true)
        FOR UPDATE OF app, unit
      ), changed AS (
        UPDATE v9.field_applications AS app
        SET is_enabled = ${enabled}, updated_at = clock_timestamp()
        FROM before_row
        WHERE app.organization_id = before_row.organization_id AND app.field_key = before_row.field_key
          AND app.updated_at = before_row.updated_at
        RETURNING app.organization_id, app.field_key, app.is_enabled
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'studio.application.status_changed', 'field_application', changed.field_key,
          jsonb_build_object('is_enabled', before_row.is_enabled),
          jsonb_build_object('is_enabled', changed.is_enabled, 'reason', ${reason}::text)
        FROM changed JOIN before_row USING (organization_id, field_key) RETURNING id
      ) SELECT id::text FROM audit
    `);
    if (!result.length) return { ok: false, message: 'Tidak ada perubahan. Data mungkin berubah, status sudah sama, atau unit organisasi belum aktif. Muat ulang dan periksa unit.' };
    revalidatePath('/studio');
    revalidatePath('/studio/aplikasi');
    revalidatePath('/studio/modul');
    revalidatePath('/app', 'layout');
    return { ok: true, message: 'Status aplikasi tersimpan dan diaudit. Data historis dan kewenangan akun tidak diubah.' };
  } catch {
    console.error('[studio-applications] status change failed');
    return { ok: false, message: 'Status belum dapat disimpan. Periksa koneksi dan izin database; jangan menganggap perubahan berhasil.' };
  }
}
