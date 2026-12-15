"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isStudioAdministrator } from "@/lib/studio-controls";
import { clearTtlCache } from "@/lib/ttl-cache";
import { CONFIG_HISTORY_KINDS } from "@/lib/studio-history-schema";

/**
 * Persetujuan & Pengembalian Perubahan (Release Studio) — dua operasi nyata:
 * (1) register persetujuan rilis: pengajuan dengan daftar periksa gerbang rilis,
 * keputusan oleh pihak lain selain pengaju (pengaju ≠ penyetuju), pembatalan
 * oleh pengaju; (2) rollback konfigurasi: mengembalikan keadaan sebuah perubahan
 * konfigurasi tersimpan (system_settings / workflow_configurations /
 * dashboard_layouts) ke snapshot
 * sebelum perubahan, sebagai versi baru yang diaudit. Rollback konfigurasi BUKAN
 * migrasi data — data operasional tidak disentuh. Riwayat commit dan deployment
 * tetap diperiksa pada GitHub dan Vercel.
 */

type Hasil = { ok: boolean; message: string };

function berwenang(identity: { roleKey: string; permissions: string[] }): boolean {
  return isStudioAdministrator(identity.roleKey)
    || identity.roleKey === "super_admin"
    || identity.permissions.includes("*");
}

function teks(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Gerbang rilis — kunci wajib pada daftar periksa pengajuan. */
export const GERBANG_RILIS = [
  { key: "kode", label: "Pemeriksaan kode" },
  { key: "pratinjau", label: "Preview" },
  { key: "fungsional", label: "Uji fungsional" },
  { key: "perangkat", label: "Uji perangkat" },
  { key: "persetujuan", label: "Persetujuan Production" },
] as const;

const GERBANG_SAH = new Set<string>(GERBANG_RILIS.map((gate) => gate.key));

function gerbangLengkap(form: FormData): Record<string, boolean> | null {
  const gates: Record<string, boolean> = {};
  for (const gate of GERBANG_RILIS) {
    const raw = form.get(`gate_${gate.key}`);
    const checked = raw === "on" || raw === "true";
    if (!checked) return null;
    gates[gate.key] = true;
  }
  return gates;
}

export async function ajukanPersetujuanRilis(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan persetujuan rilis hanya untuk administrator." };
  }
  const commitRef = teks(form, "commit_ref");
  const notes = teks(form, "notes");
  const gates = gerbangLengkap(form);
  if (commitRef.length < 3 || commitRef.length > 100) {
    return { ok: false, message: "Referensi commit/tag wajib 3–100 karakter." };
  }
  if (notes.length < 10 || notes.length > 1000) {
    return { ok: false, message: "Catatan rilis wajib 10–1000 karakter." };
  }
  if (!gates) {
    return { ok: false, message: "Semua gerbang rilis wajib dicentang sebelum mengajukan persetujuan." };
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ reference_no: string }>(await sql`
      WITH requested AS (
        INSERT INTO v9.release_approvals (
          organization_id, commit_ref, notes, gates, requested_by
        )
        VALUES (
          ${identity.organizationId}, ${commitRef}, ${notes}, ${JSON.stringify(gates)}::jsonb, ${identity.userId}
        )
        RETURNING id, organization_id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT requested.organization_id, ${identity.userId}, 'release_approval.requested', 'release_approval',
          requested.reference_no,
          jsonb_build_object(
            'commit_ref', ${commitRef}::text,
            'notes', ${notes}::text,
            'gates', ${JSON.stringify(gates)}::jsonb
          )
        FROM requested
        RETURNING id
      )
      SELECT reference_no FROM requested
    `);
    if (!rows.length) {
      return { ok: false, message: "Pengajuan belum tersimpan. Periksa koneksi lalu coba kembali." };
    }
    revalidatePath("/studio/rilis");
    return { ok: true, message: `Pengajuan persetujuan rilis ${rows[0].reference_no} tercatat — menunggu keputusan pihak lain.` };
  } catch {
    return { ok: false, message: "Pengajuan belum tersimpan. Periksa koneksi lalu coba kembali." };
  }
}

export async function putuskanPersetujuanRilis(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan persetujuan rilis hanya untuk administrator." };
  }
  const referenceNo = teks(form, "reference_no");
  const decision = teks(form, "decision");
  const reason = teks(form, "reason");
  if (!/^RILIS-\d{4}-\d{6}$/.test(referenceNo)) return { ok: false, message: "Nomor pengajuan tidak valid." };
  if (decision !== "disetujui" && decision !== "ditolak") return { ok: false, message: "Keputusan harus disetujui atau ditolak." };
  if (reason.length < 3 || reason.length > 1000) return { ok: false, message: "Alasan keputusan wajib 3–1000 karakter." };

  try {
    const sql = getV9Sql();
    const existing = rowsFromResult<{ id: string; status: string; requested_by: string; commit_ref: string }>(await sql`
      SELECT id, status, requested_by, commit_ref FROM v9.release_approvals
      WHERE organization_id = ${identity.organizationId} AND reference_no = ${referenceNo}
    `);
    const record = existing[0];
    if (!record) return { ok: false, message: "Pengajuan tidak ditemukan pada organisasi ini." };
    if (record.status !== "menunggu") return { ok: false, message: "Pengajuan sudah diputuskan atau dibatalkan sebelumnya." };
    if (record.requested_by === identity.userId) {
      return { ok: false, message: "Pengaju tidak boleh memutuskan persetujuannya sendiri (pengaju ≠ penyetuju)." };
    }

    const rows = rowsFromResult<{ reference_no: string }>(await sql`
      WITH decided AS (
        UPDATE v9.release_approvals
        SET status = ${decision}, decided_by = ${identity.userId}, decision_reason = ${reason},
          decided_at = now(), updated_at = now()
        WHERE organization_id = ${identity.organizationId}
          AND reference_no = ${referenceNo} AND status = 'menunggu'
          AND requested_by IS DISTINCT FROM ${identity.userId}
        RETURNING id, organization_id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT decided.organization_id, ${identity.userId}, 'release_approval.decided', 'release_approval',
          decided.reference_no,
          jsonb_build_object(
            'decision', ${decision}::text,
            'commit_ref', ${record.commit_ref}::text,
            'reason', ${reason}::text
          )
        FROM decided
        RETURNING id
      )
      SELECT reference_no FROM decided
    `);
    if (!rows.length) {
      return { ok: false, message: "Keputusan belum tersimpan — pengajuan mungkin berubah di sesi lain." };
    }
    revalidatePath("/studio/rilis");
    return { ok: true, message: `Pengajuan ${rows[0].reference_no} ${decision === "disetujui" ? "disetujui" : "ditolak"} dan tercatat.` };
  } catch {
    return { ok: false, message: "Keputusan belum tersimpan. Periksa koneksi lalu coba kembali." };
  }
}

export async function batalkanPersetujuanRilis(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan persetujuan rilis hanya untuk administrator." };
  }
  const referenceNo = teks(form, "reference_no");
  const reason = teks(form, "reason");
  if (!/^RILIS-\d{4}-\d{6}$/.test(referenceNo)) return { ok: false, message: "Nomor pengajuan tidak valid." };
  if (reason.length < 3 || reason.length > 1000) return { ok: false, message: "Alasan pembatalan wajib 3–1000 karakter." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ reference_no: string }>(await sql`
      WITH cancelled AS (
        UPDATE v9.release_approvals
        SET status = 'dibatalkan', decision_reason = ${reason}, updated_at = now()
        WHERE organization_id = ${identity.organizationId}
          AND reference_no = ${referenceNo} AND status = 'menunggu'
          AND requested_by = ${identity.userId}
        RETURNING id, organization_id, reference_no
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT cancelled.organization_id, ${identity.userId}, 'release_approval.cancelled', 'release_approval',
          cancelled.reference_no,
          jsonb_build_object('reason', ${reason}::text)
        FROM cancelled
        RETURNING id
      )
      SELECT reference_no FROM cancelled
    `);
    if (!rows.length) {
      return { ok: false, message: "Hanya pengajuan menunggu milik Anda sendiri yang dapat dibatalkan." };
    }
    revalidatePath("/studio/rilis");
    return { ok: true, message: `Pengajuan ${rows[0].reference_no} dibatalkan.` };
  } catch {
    return { ok: false, message: "Pembatalan belum tersimpan. Periksa koneksi lalu coba kembali." };
  }
}

const ROLLBACK_ACTIONS = new Set<string>(CONFIG_HISTORY_KINDS.map((entry) => entry.action));

interface AuditSnapshot {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_state: unknown;
  after_state: unknown;
}

/**
 * Rollback konfigurasi: kembalikan keadaan sebelum sebuah perubahan konfigurasi
 * tersimpan — sebagai versi baru yang diaudit. Berlaku untuk entri riwayat
 * konfigurasi (system_settings: situs, profil, kebijakan, halaman login, tema,
 * kepadatan, layout Beranda), tata letak dashboard (dashboard_layouts), dan
 * konfigurasi workflow. Bukan migrasi data.
 */
export async function rollbackKonfigurasiStudio(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengembalian perubahan hanya untuk administrator." };
  }
  const auditId = teks(form, "audit_id");
  const reason = teks(form, "reason");
  if (!UUID.test(auditId)) return { ok: false, message: "Referensi audit tidak valid." };
  if (reason.length < 10 || reason.length > 1000) return { ok: false, message: "Alasan pengembalian wajib 10–1000 karakter." };

  try {
    const sql = getV9Sql();
    const found = rowsFromResult<AuditSnapshot>(await sql`
      SELECT id::text, action, entity_type, entity_id, before_state, after_state
      FROM v9.audit_events
      WHERE id = ${auditId} AND organization_id = ${identity.organizationId}
        AND (action, entity_id) IN (
          SELECT entry->>'action', entry->>'entity'
          FROM jsonb_array_elements(${JSON.stringify(CONFIG_HISTORY_KINDS.map((e) => ({ action: e.action, entity: e.entity })))}::jsonb) AS entry
        )
    `);
    const event = found[0];
    if (!event) {
      return { ok: false, message: "Perubahan ini tidak dapat dikembalikan — bukan entri riwayat konfigurasi yang dikelola." };
    }
    if (!ROLLBACK_ACTIONS.has(event.action)) {
      return { ok: false, message: "Perubahan ini tidak dapat dikembalikan otomatis." };
    }

    let changed = 0;
    if (event.entity_type === "system_setting" && event.entity_id === "dashboard_layout") {
      const before = (event.before_state ?? null) as Record<string, unknown> | null;
      const after = (event.after_state ?? null) as Record<string, unknown> | null;
      const domain = String(before?.dashboard_key ?? after?.dashboard_key ?? "");
      const role = String(before?.role_key ?? after?.role_key ?? "");
      if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(domain) || !/^[a-z0-9_-]{0,40}$/.test(role)) {
        return { ok: false, message: "Isi snapshot tata letak tidak dikenal — pengembalian tidak dilakukan." };
      }
      const valid = !before || (
        typeof before.dashboard_key === "string"
        && typeof before.role_key === "string"
        && (before.columns === 1 || before.columns === 2)
        && Array.isArray(before.widget_order)
      );
      if (!valid) {
        return { ok: false, message: "Isi snapshot tata letak tidak lengkap — pengembalian tidak dilakukan." };
      }
      const beforeJson = before === null ? null : JSON.stringify(before);
      const currentRows = rowsFromResult<{ v: Record<string, unknown> | null }>(await sql`
        SELECT row_to_json(l)::jsonb AS v FROM v9.dashboard_layouts AS l
        WHERE organization_id = ${identity.organizationId} AND dashboard_key = ${domain} AND role_key = ${role}
      `);
      const current = currentRows[0]?.v ?? null;
      const currentJson = current ? JSON.stringify(current) : null;
      const deletedRows = rowsFromResult<{ id: string }>(await sql`
        DELETE FROM v9.dashboard_layouts
        WHERE organization_id = ${identity.organizationId} AND dashboard_key = ${domain} AND role_key = ${role}
        RETURNING id
      `);
      let changedNow = deletedRows.length;
      if (beforeJson !== null) {
        const restoredRevision = Math.max(Number(current?.revision ?? 0), Number(before?.revision ?? 0)) + 1;
        const insertedRows = rowsFromResult<{ id: string }>(await sql`
          INSERT INTO v9.dashboard_layouts (organization_id, dashboard_key, role_key, columns, widget_order, custom_widgets, revision, updated_by, updated_at)
          SELECT ${identity.organizationId}, ${domain}, ${role},
            ${Number(before?.columns ?? 1)}::smallint,
            ${JSON.stringify(before?.widget_order ?? [])}::jsonb,
            ${JSON.stringify(before?.custom_widgets ?? [])}::jsonb,
            ${restoredRevision}::int,
            ${identity.userId},
            now()
          WHERE ${beforeJson}::jsonb IS NOT NULL
          RETURNING id
        `);
        changedNow += insertedRows.length;
      }
      if (changedNow) {
        await sql`
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
          VALUES (
            ${identity.organizationId}, ${identity.userId}, 'studio.config.rollback_applied', 'system_setting', 'dashboard_layout',
            ${currentJson}::jsonb,
            jsonb_build_object(
              'restored', ${beforeJson}::jsonb,
              'dashboard_key', ${domain}::text,
              'role_key', ${role}::text,
              'restored_from', ${auditId}::text,
              'reason', ${reason}::text
            )
          )
        `;
      }
      changed = changedNow;
    } else if (event.entity_type === "system_setting") {
      const settingKey = event.entity_id;
      const before = event.before_state === null || event.before_state === undefined ? null : event.before_state;
      const beforeJson = before === null ? null : JSON.stringify(before);
      const rows = rowsFromResult<{ changed: number }>(await sql`
        WITH current AS MATERIALIZED (
          SELECT setting_value FROM v9.system_settings
          WHERE organization_id = ${identity.organizationId} AND setting_key = ${settingKey}
        ),
        restored AS (
          INSERT INTO v9.system_settings (organization_id, setting_key, setting_value, visibility, updated_by, updated_at)
          SELECT ${identity.organizationId}, ${settingKey}, ${beforeJson}::jsonb, 'internal', ${identity.userId}, now()
          WHERE ${beforeJson}::jsonb IS NOT NULL
          ON CONFLICT (organization_id, setting_key) DO UPDATE SET
            setting_value = jsonb_set(
              ${beforeJson}::jsonb,
              '{revision}',
              to_jsonb(COALESCE((system_settings.setting_value->>'revision')::int, 0) + 1)
            ),
            updated_by = ${identity.userId},
            updated_at = now()
          RETURNING setting_value
        ),
        removed AS (
          DELETE FROM v9.system_settings
          WHERE organization_id = ${identity.organizationId} AND setting_key = ${settingKey}
            AND ${beforeJson}::jsonb IS NULL
          RETURNING setting_value
        ),
        audited AS (
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
          SELECT ${identity.organizationId}, ${identity.userId}, 'studio.config.rollback_applied', 'system_setting', ${settingKey},
            (SELECT setting_value FROM current),
            jsonb_build_object(
              'restored', COALESCE((SELECT setting_value FROM restored), (SELECT setting_value FROM removed), 'null'::jsonb),
              'restored_from', ${auditId}::text,
              'reason', ${reason}::text
            )
          RETURNING id
        )
        SELECT (SELECT count(*) FROM restored) + (SELECT count(*) FROM removed) AS changed
      `);
      changed = Number(rows[0]?.changed ?? 0);
    } else if (event.entity_type === "workflow_configuration") {
      const before = (event.before_state ?? null) as Record<string, unknown> | null;
      const after = (event.after_state ?? null) as Record<string, unknown> | null;
      const kind = String(before?.workflow_kind ?? after?.workflow_kind ?? "");
      if (!["jurnal-keuangan", "minat-keanggotaan", "rencana-kerja", "pesanan-usaha"].includes(kind)) {
        return { ok: false, message: "Isi snapshot konfigurasi workflow tidak dikenal — pengembalian tidak dilakukan." };
      }
      const valid = !before || (
        typeof before.approver_role === "string"
        && Array.isArray(before.stages)
        && typeof before.sla_hours === "number"
      );
      if (!valid) {
        return { ok: false, message: "Isi snapshot konfigurasi workflow tidak lengkap — pengembalian tidak dilakukan." };
      }
      const beforeJson = before === null ? null : JSON.stringify(before);
      const currentRows = rowsFromResult<{ v: unknown }>(await sql`
        SELECT row_to_json(w)::jsonb AS v FROM v9.workflow_configurations AS w
        WHERE organization_id = ${identity.organizationId} AND workflow_kind = ${kind}
      `);
      const currentJson = currentRows[0]?.v ? JSON.stringify(currentRows[0].v) : null;
      const deletedRows = rowsFromResult<{ id: string }>(await sql`
        DELETE FROM v9.workflow_configurations
        WHERE organization_id = ${identity.organizationId} AND workflow_kind = ${kind}
        RETURNING id
      `);
      let changedNow = deletedRows.length;
      if (beforeJson !== null) {
        const insertedRows = rowsFromResult<{ id: string }>(await sql`
          INSERT INTO v9.workflow_configurations (
            organization_id, workflow_kind, approver_role, delegate_role, stages,
            sla_hours, value_threshold, notifications_enabled, updated_by
          )
          SELECT ${identity.organizationId}, ${kind},
            ${String(before?.approver_role ?? "")}::text,
            ${before?.delegate_role ? String(before.delegate_role) : null}::text,
            ${JSON.stringify(before?.stages ?? [])}::jsonb,
            ${Number(before?.sla_hours ?? 24)}::int,
            ${Number(before?.value_threshold ?? 0)}::numeric,
            ${Boolean(before?.notifications_enabled)}::boolean,
            ${identity.userId}
          WHERE ${beforeJson}::jsonb IS NOT NULL
          RETURNING id
        `);
        changedNow += insertedRows.length;
      }
      if (changedNow) {
        await sql`
          INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
          VALUES (
            ${identity.organizationId}, ${identity.userId}, 'studio.config.rollback_applied', 'workflow_configuration', 'workflow_configuration',
            ${currentJson}::jsonb,
            jsonb_build_object(
              'restored', ${beforeJson}::jsonb,
              'workflow_kind', ${kind}::text,
              'restored_from', ${auditId}::text,
              'reason', ${reason}::text
            )
          )
        `;
      }
      changed = changedNow;
    } else {
      return { ok: false, message: "Perubahan ini tidak dapat dikembalikan otomatis." };
    }

    if (!changed) {
      return { ok: false, message: "Pengembalian tidak mengubah apa pun — periksa koneksi lalu coba kembali." };
    }
    clearTtlCache();
    revalidatePath("/studio/rilis");
    revalidatePath("/app", "layout");
    revalidatePath("/", "layout");
    return { ok: true, message: "Keadaan sebelum perubahan dikembalikan sebagai versi baru dan tercatat pada audit." };
  } catch {
    return { ok: false, message: "Pengembalian belum dapat dilakukan. Periksa koneksi lalu coba kembali." };
  }
}
