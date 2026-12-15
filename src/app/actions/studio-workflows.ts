"use server";

import { revalidatePath } from "next/cache";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isStudioAdministrator } from "@/lib/studio-controls";
import {
  WORKFLOW_ROLES, workflowMeta, stagesSah,
} from "@/lib/workflow-config";
import { sendWorkflowSlaReminderEmail } from "@/lib/workflow-email";

/**
 * Pembuat Alur Kerja (Workflow Studio) — konfigurasi workflow generik yang
 * tersimpan, bukan tampilan semu: role penyetuju & cadangan, urutan tahapan,
 * jam SLA, ambang nilai, dan sakelar pengingat per alur operasional. Transisi
 * status tetap dijalankan server action domain masing-masing; modul ini
 * kebijakan pemantauan. Semua perubahan beralasan dan diaudit.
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

function alasanSah(reason: string): boolean {
  return reason.length >= 10 && reason.length <= 1000;
}

const ROLE_SAH = new Set<string>(WORKFLOW_ROLES);

export async function saveWorkflowConfiguration(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan konfigurasi alur kerja hanya untuk administrator." };
  }
  const kind = teks(form, "workflow_kind");
  const approverRole = teks(form, "approver_role");
  const delegateRole = teks(form, "delegate_role");
  const stages = form.getAll("stage").map((value) => String(value).trim()).filter(Boolean);
  const slaHours = Number(teks(form, "sla_hours"));
  const valueThreshold = Number(teks(form, "value_threshold"));
  const notifications = form.get("notifications_enabled") === "on" || form.get("notifications_enabled") === "true";
  const reason = teks(form, "reason");

  const meta = workflowMeta(kind);
  if (!meta) return { ok: false, message: "Alur kerja tidak dikenal." };
  if (!ROLE_SAH.has(approverRole)) return { ok: false, message: "Role penyetuju tidak dikenal." };
  if (delegateRole && (!ROLE_SAH.has(delegateRole) || delegateRole === approverRole)) {
    return { ok: false, message: "Role cadangan tidak dikenal atau tidak boleh sama dengan role penyetuju." };
  }
  if (!stagesSah(meta, stages)) {
    return { ok: false, message: "Urutan tahapan harus memuat semua kunci tahap alur ini tepat satu kali." };
  }
  if (!Number.isInteger(slaHours) || slaHours < 1 || slaHours > 720) {
    return { ok: false, message: "SLA harus bilangan bulat 1–720 jam." };
  }
  if (!Number.isFinite(valueThreshold) || valueThreshold < 0 || valueThreshold > 1000000000000) {
    return { ok: false, message: "Ambang nilai tidak valid (0 s/d 1.000.000.000.000)." };
  }
  if (!alasanSah(reason)) return { ok: false, message: "Alasan perubahan wajib 10–1000 karakter." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ workflow_kind: string }>(await sql`
      WITH existing AS MATERIALIZED (
        SELECT row_to_json(w)::jsonb AS prev FROM v9.workflow_configurations AS w
        WHERE organization_id = ${identity.organizationId} AND workflow_kind = ${kind}
      ),
      saved AS (
        INSERT INTO v9.workflow_configurations (
          organization_id, workflow_kind, approver_role, delegate_role, stages,
          sla_hours, value_threshold, notifications_enabled, updated_by
        )
        VALUES (
          ${identity.organizationId}, ${kind}, ${approverRole}, ${delegateRole || null},
          ${JSON.stringify(stages)}::jsonb, ${slaHours}, ${valueThreshold}, ${notifications}, ${identity.userId}
        )
        ON CONFLICT (organization_id, workflow_kind) DO UPDATE SET
          approver_role = EXCLUDED.approver_role,
          delegate_role = EXCLUDED.delegate_role,
          stages = EXCLUDED.stages,
          sla_hours = EXCLUDED.sla_hours,
          value_threshold = EXCLUDED.value_threshold,
          notifications_enabled = EXCLUDED.notifications_enabled,
          updated_by = EXCLUDED.updated_by,
          updated_at = now()
        RETURNING id, organization_id, workflow_kind
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT saved.organization_id, ${identity.userId}, 'workflow.configuration_saved', 'workflow_configuration',
          'workflow_configuration',
          (SELECT prev FROM existing),
          jsonb_build_object(
            'workflow_kind', ${kind}::text,
            'approver_role', ${approverRole}::text,
            'delegate_role', ${delegateRole || null}::text,
            'stages', ${JSON.stringify(stages)}::jsonb,
            'sla_hours', ${slaHours}::int,
            'value_threshold', ${valueThreshold}::numeric,
            'notifications_enabled', ${notifications}::boolean,
            'reason', ${reason}::text
          )
        FROM saved
        RETURNING id
      )
      SELECT workflow_kind FROM saved
    `);
    if (!rows.length) {
      return { ok: false, message: "Konfigurasi belum tersimpan. Periksa koneksi lalu coba kembali." };
    }
    revalidatePath("/studio/workflow");
    return { ok: true, message: `Konfigurasi alur ${meta.label} tersimpan dan diaudit.` };
  } catch {
    return { ok: false, message: "Konfigurasi belum tersimpan. Periksa koneksi lalu coba kembali." };
  }
}

export async function resetWorkflowConfiguration(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan konfigurasi alur kerja hanya untuk administrator." };
  }
  const kind = teks(form, "workflow_kind");
  const reason = teks(form, "reason");
  const meta = workflowMeta(kind);
  if (!meta) return { ok: false, message: "Alur kerja tidak dikenal." };
  if (!alasanSah(reason)) return { ok: false, message: "Alasan penghapusan wajib 10–1000 karakter." };

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{ id: string }>(await sql`
      WITH removed AS (
        DELETE FROM v9.workflow_configurations
        WHERE organization_id = ${identity.organizationId} AND workflow_kind = ${kind}
        RETURNING id, organization_id, workflow_kind, approver_role, delegate_role, stages, sla_hours, value_threshold, notifications_enabled
      ),
      audited AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT removed.organization_id, ${identity.userId}, 'workflow.configuration_reset', 'workflow_configuration',
          'workflow_configuration',
          to_jsonb(removed),
          jsonb_build_object(
            'workflow_kind', ${kind}::text,
            'removed', true,
            'reason', ${reason}::text
          )
        FROM removed
        RETURNING id
      )
      SELECT id FROM removed
    `);
    if (!rows.length) {
      return { ok: false, message: "Tidak ada konfigurasi tersimpan untuk alur ini — tidak ada yang dihapus." };
    }
    revalidatePath("/studio/workflow");
    return { ok: true, message: `Konfigurasi alur ${meta.label} dihapus; alur kembali ke kebijakan bawaan.` };
  } catch {
    return { ok: false, message: "Konfigurasi belum dapat dihapus. Periksa koneksi lalu coba kembali." };
  }
}

/** Butir lewat SLA per alur — kueri tetap per domain (tabel dan kolom dikunci kode). */
async function butirLewatSla(
  sql: ReturnType<typeof getV9Sql>,
  kind: string,
  organizationId: string,
  slaHours: number,
): Promise<{ total: number; refs: string[] }> {
  let rows: Array<{ total: number; refs: unknown }>;
  if (kind === "jurnal-keuangan") {
    rows = rowsFromResult(await sql`
      SELECT count(*)::int AS total,
        coalesce((SELECT jsonb_agg(x.reference_no) FROM (
          SELECT reference_no FROM v9.finance_journals
          WHERE organization_id = ${organizationId} AND status = 'submitted'
            AND submitted_at < now() - make_interval(hours => ${slaHours})
          ORDER BY submitted_at ASC LIMIT 10) x), '[]'::jsonb) AS refs
      FROM v9.finance_journals
      WHERE organization_id = ${organizationId} AND status = 'submitted'
        AND submitted_at < now() - make_interval(hours => ${slaHours})
    `);
  } else if (kind === "minat-keanggotaan") {
    rows = rowsFromResult(await sql`
      SELECT count(*)::int AS total,
        coalesce((SELECT jsonb_agg(x.reference_no) FROM (
          SELECT reference_no FROM v9.membership_interests
          WHERE organization_id = ${organizationId} AND status IN ('submitted', 'under_review')
            AND created_at < now() - make_interval(hours => ${slaHours})
          ORDER BY created_at ASC LIMIT 10) x), '[]'::jsonb) AS refs
      FROM v9.membership_interests
      WHERE organization_id = ${organizationId} AND status IN ('submitted', 'under_review')
        AND created_at < now() - make_interval(hours => ${slaHours})
    `);
  } else if (kind === "rencana-kerja") {
    rows = rowsFromResult(await sql`
      SELECT count(*)::int AS total,
        coalesce((SELECT jsonb_agg(x.reference_no) FROM (
          SELECT reference_no FROM v9.field_workplans
          WHERE organization_id = ${organizationId} AND status = 'submitted'
            AND submitted_at < now() - make_interval(hours => ${slaHours})
          ORDER BY submitted_at ASC LIMIT 10) x), '[]'::jsonb) AS refs
      FROM v9.field_workplans
      WHERE organization_id = ${organizationId} AND status = 'submitted'
        AND submitted_at < now() - make_interval(hours => ${slaHours})
    `);
  } else {
    rows = rowsFromResult(await sql`
      SELECT count(*)::int AS total,
        coalesce((SELECT jsonb_agg(x.reference_no) FROM (
          SELECT reference_no FROM v9.business_orders
          WHERE organization_id = ${organizationId} AND field_key = 'usaha'
            AND status IN ('confirmed', 'processing', 'ready')
            AND created_at < now() - make_interval(hours => ${slaHours})
          ORDER BY created_at ASC LIMIT 10) x), '[]'::jsonb) AS refs
      FROM v9.business_orders
      WHERE organization_id = ${organizationId} AND field_key = 'usaha'
        AND status IN ('confirmed', 'processing', 'ready')
        AND created_at < now() - make_interval(hours => ${slaHours})
    `);
  }
  const record = rows[0];
  return {
    total: Number(record?.total ?? 0),
    refs: Array.isArray(record?.refs) ? (record.refs as unknown[]).filter((r): r is string => typeof r === "string") : [],
  };
}

/**
 * Pengingat SLA — hanya terkirim bila konfigurasi alur mengaktifkan sakelar
 * notifikasi. Penerima = pemegang role penyetuju/cadangan pada organisasi
 * (role_assignments). Setiap percobaan teraudit; keputusan status tidak berubah.
 */
export async function kirimPengingatWorkflow(_prev: Hasil, form: FormData): Promise<Hasil> {
  const identity = await requireIdentity();
  if (!berwenang(identity)) {
    return { ok: false, message: "Pengelolaan konfigurasi alur kerja hanya untuk administrator." };
  }
  const kind = teks(form, "workflow_kind");
  const reason = teks(form, "reason");
  const meta = workflowMeta(kind);
  if (!meta) return { ok: false, message: "Alur kerja tidak dikenal." };
  if (!alasanSah(reason)) return { ok: false, message: "Alasan pengingat wajib 10–1000 karakter." };

  try {
    const sql = getV9Sql();
    const configRows = rowsFromResult<{ approver_role: string; delegate_role: string | null; sla_hours: number; notifications_enabled: boolean }>(await sql`
      SELECT approver_role, delegate_role, sla_hours, notifications_enabled
      FROM v9.workflow_configurations
      WHERE organization_id = ${identity.organizationId} AND workflow_kind = ${kind}
    `);
    const config = configRows[0];
    if (!config) {
      return { ok: false, message: "Simpan konfigurasi alur ini terlebih dahulu sebelum mengirim pengingat." };
    }
    if (!config.notifications_enabled) {
      return { ok: false, message: "Sakelar notifikasi alur ini masih nonaktif — pengingat tidak dikirim." };
    }

    const slaHours = Number(config.sla_hours);
    const { total, refs } = await butirLewatSla(sql, kind, identity.organizationId, slaHours);
    if (!total) {
      return { ok: false, message: "Tidak ada butir yang melewati SLA saat ini — pengingat tidak diperlukan." };
    }

    const recipients = rowsFromResult<{ email: string }>(await sql`
      SELECT DISTINCT account.email
      FROM v9.role_assignments AS assignment
      INNER JOIN v9.user_accounts AS account ON account.id = assignment.user_id
      WHERE assignment.organization_id = ${identity.organizationId}
        AND (assignment.role_key = ${config.approver_role}
          OR (${config.delegate_role}::text IS NOT NULL AND assignment.role_key = ${config.delegate_role}))
        AND account.email IS NOT NULL
    `);
    const penerima = recipients.map((row) => row.email).filter((email) => typeof email === "string" && email.length > 3);
    if (!penerima.length) {
      return { ok: false, message: "Tidak ada pemegang role penyetuju/cadangan dengan email aktif pada organisasi ini." };
    }

    let accepted = 0;
    const organizationRow = rowsFromResult<{ legal_name: string }>(await sql`
      SELECT legal_name FROM v9.organizations WHERE id = ${identity.organizationId}
    `);
    for (const to of penerima) {
      const ok = await sendWorkflowSlaReminderEmail(to, {
        workflowLabel: meta.label,
        organizationName: organizationRow[0]?.legal_name ?? "Srikandi Buana",
        overdueCount: total,
        referenceNos: refs,
        slaHours,
        reason,
      });
      if (ok) accepted += 1;
    }

    await sql`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (
        ${identity.organizationId}, ${identity.userId}, 'workflow.sla_reminder_sent', 'workflow_configuration', ${kind},
        jsonb_build_object(
          'workflow_kind', ${kind}::text,
          'overdue_count', ${total}::int,
          'recipients', ${penerima.length}::int,
          'accepted', ${accepted}::int,
          'reason', ${reason}::text
        )
      )
    `;
    revalidatePath("/studio/workflow");
    if (!accepted) {
      return {
        ok: false,
        message: `Pengingat untuk ${total} butir lewat SLA belum terkonfirmasi terkirim oleh server email; percobaan tetap tercatat pada audit.`,
      };
    }
    return {
      ok: true,
      message: `Pengingat SLA terkirim ke ${accepted} dari ${penerima.length} penerima tentang ${total} butir lewat SLA.`,
    };
  } catch {
    return { ok: false, message: "Pengingat belum dapat dikirim. Periksa koneksi lalu coba kembali." };
  }
}
