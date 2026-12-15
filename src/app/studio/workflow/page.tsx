import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import {
  Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireRoles } from "@/lib/session";
import {
  WORKFLOW_KINDS, orderedStages, parseWorkflowConfig,
  type WorkflowConfig,
} from "@/lib/workflow-config";
import {
  WorkflowConfigurationPanel,
  type PanelConfig,
  type PanelKind,
} from "@/components/workflow-configuration-panel";

export const metadata: Metadata = { title: "Pembuat Alur Kerja" };

interface QueueRow {
  counts: Record<string, number>;
  lewat_sla: number;
  atas_ambang: number | null;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function countLabel(value: number | undefined): string {
  return Number(value ?? 0).toLocaleString("id-ID");
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super admin",
  platform_admin: "Admin platform",
  organization_admin: "Admin organisasi",
  field_coordinator: "Koordinator bidang",
  treasurer: "Bendahara",
  secretary: "Sekretaris",
  member: "Anggota",
  government_viewer: "Peninjau pemerintah",
  ngo_viewer: "Peninjau LSM",
  partner_viewer: "Peninjau mitra",
};

function roleLabel(role: string | null): string {
  return (role && ROLE_LABELS[role]) || "—";
}

const QUEUE_LINKS: Record<string, { href: string; label: string }> = {
  "jurnal-keuangan": { href: "/app/pengurus/persetujuan", label: "Buka antrean persetujuan" },
  "minat-keanggotaan": { href: "/app/bidang/organisasi/pengajuan", label: "Tinjau pendaftaran" },
  "rencana-kerja": { href: "/app/pengurus/program", label: "Buka program & rencana kerja" },
  "pesanan-usaha": { href: "/app/bidang/usaha/pesanan", label: "Buka register pesanan" },
};

const QUEUE_BADGES: Record<string, string> = {
  "jurnal-keuangan": "Finance",
  "minat-keanggotaan": "Organisasi",
  "rencana-kerja": "Bidang",
  "pesanan-usaha": "Usaha",
};

export default async function WorkflowStudio() {
  const identity = await requireRoles(["platform_admin", "organization_admin"]);
  const canReadFinance = can(identity, "finance:read");
  const canReadMembership = can(identity, "field:organisasi:review");
  const canReadWorkplans = can(identity, "approval:read") || can(identity, "organization:team:approve");
  const canReadOrders = can(identity, "field:usaha:read");

  let queues: Partial<Record<string, QueueRow | null>> = {};
  let configs: Record<string, WorkflowConfig | null> = {};
  let unavailable = false;

  const metaByKind = new Map<string, (typeof WORKFLOW_KINDS)[number]>(WORKFLOW_KINDS.map((meta) => [meta.kind, meta]));
  const cfg = (kind: string): WorkflowConfig | null => configs[kind] ?? null;

  try {
    const sql = getV9Sql();
    const configResult = await sql`
      SELECT workflow_kind, approver_role, delegate_role, stages, sla_hours, value_threshold, notifications_enabled
      FROM v9.workflow_configurations
      WHERE organization_id = ${identity.organizationId}
    `;
    for (const row of rowsFromResult(configResult)) {
      const parsed = parseWorkflowConfig(row as Parameters<typeof parseWorkflowConfig>[0]);
      const kind = (row as { workflow_kind: string }).workflow_kind;
      configs[kind] = parsed;
    }

    const slaHours = (kind: string): number => cfg(kind)?.slaHours ?? metaByKind.get(kind)?.defaultSlaHours ?? 48;
    const threshold = (kind: string): number => cfg(kind)?.valueThreshold ?? 0;

    const [financeResult, membershipResult, workplanResult, orderResult] = await Promise.all([
      canReadFinance ? sql`
        SELECT
          count(*) FILTER (WHERE status = 'draft')::int AS draft,
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted,
          count(*) FILTER (WHERE status = 'approved')::int AS approved,
          count(*) FILTER (WHERE status = 'posted')::int AS posted,
          count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
          count(*) FILTER (WHERE status = 'submitted' AND submitted_at < now() - make_interval(hours => ${slaHours("jurnal-keuangan")}))::int AS lewat_sla,
          count(*) FILTER (WHERE status NOT IN ('posted', 'rejected') AND total_debit > ${threshold("jurnal-keuangan")})::int AS atas_ambang
        FROM v9.finance_journals
        WHERE organization_id = ${identity.organizationId}
      ` : Promise.resolve(null),
      canReadMembership ? sql`
        SELECT
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted,
          count(*) FILTER (WHERE status = 'under_review')::int AS under_review,
          count(*) FILTER (WHERE status = 'approved')::int AS approved,
          count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
          count(*) FILTER (WHERE status = 'withdrawn')::int AS withdrawn,
          count(*) FILTER (WHERE status IN ('submitted', 'under_review') AND created_at < now() - make_interval(hours => ${slaHours("minat-keanggotaan")}))::int AS lewat_sla,
          NULL::int AS atas_ambang
        FROM v9.membership_interests
        WHERE organization_id = ${identity.organizationId}
      ` : Promise.resolve(null),
      canReadWorkplans ? sql`
        SELECT
          count(*) FILTER (WHERE status = 'draft')::int AS draft,
          count(*) FILTER (WHERE status = 'submitted')::int AS submitted,
          count(*) FILTER (WHERE status = 'approved')::int AS approved,
          count(*) FILTER (WHERE status = 'active')::int AS active,
          count(*) FILTER (WHERE status = 'completed')::int AS completed,
          count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
          count(*) FILTER (WHERE status = 'submitted' AND submitted_at < now() - make_interval(hours => ${slaHours("rencana-kerja")}))::int AS lewat_sla,
          NULL::int AS atas_ambang
        FROM v9.field_workplans
        WHERE organization_id = ${identity.organizationId}
      ` : Promise.resolve(null),
      canReadOrders ? sql`
        SELECT
          count(*) FILTER (WHERE status = 'draft')::int AS draft,
          count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
          count(*) FILTER (WHERE status = 'processing')::int AS processing,
          count(*) FILTER (WHERE status = 'ready')::int AS ready,
          count(*) FILTER (WHERE status = 'fulfilled')::int AS fulfilled,
          count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
          count(*) FILTER (WHERE status IN ('confirmed', 'processing', 'ready') AND created_at < now() - make_interval(hours => ${slaHours("pesanan-usaha")}))::int AS lewat_sla,
          count(*) FILTER (WHERE status NOT IN ('fulfilled', 'cancelled') AND total_amount > ${threshold("pesanan-usaha")})::int AS atas_ambang
        FROM v9.business_orders
        WHERE organization_id = ${identity.organizationId}
          AND field_key = 'usaha'
      ` : Promise.resolve(null),
    ]);

    const pick = (result: unknown, keys: string[]): QueueRow | null => {
      if (!result) return null;
      const row = rowsFromResult<Record<string, number | null>>(result)[0] ?? null;
      if (!row) return null;
      const counts: Record<string, number> = {};
      for (const key of keys) counts[key] = Number(row[key] ?? 0);
      return {
        counts,
        lewat_sla: Number(row.lewat_sla ?? 0),
        atas_ambang: row.atas_ambang === null || row.atas_ambang === undefined ? null : Number(row.atas_ambang),
      };
    };

    queues = {
      "jurnal-keuangan": pick(financeResult, ["draft", "submitted", "approved", "posted", "rejected"]),
      "minat-keanggotaan": pick(membershipResult, ["submitted", "under_review", "approved", "rejected", "withdrawn"]),
      "rencana-kerja": pick(workplanResult, ["draft", "submitted", "approved", "active", "completed", "cancelled"]),
      "pesanan-usaha": pick(orderResult, ["draft", "confirmed", "processing", "ready", "fulfilled", "cancelled"]),
    };
  } catch (reason) {
    unavailable = true;
    console.warn("[workflow-studio] Queue data unavailable", safeErrorType(reason));
  }

  const panelKinds: PanelKind[] = WORKFLOW_KINDS.map((meta) => ({
    kind: meta.kind,
    label: meta.label,
    stages: meta.stages,
    amountLabel: meta.amountLabel,
    defaultSlaHours: meta.defaultSlaHours,
  }));
  const panelConfigs: Record<string, PanelConfig | null> = {};
  for (const meta of WORKFLOW_KINDS) {
    const config = cfg(meta.kind);
    panelConfigs[meta.kind] = config
      ? {
        approverRole: config.approverRole,
        delegateRole: config.delegateRole,
        stages: config.stages,
        slaHours: config.slaHours,
        valueThreshold: config.valueThreshold,
        notificationsEnabled: config.notificationsEnabled,
      }
      : null;
  }

  const pendingTotal =
    Number(queues["jurnal-keuangan"]?.counts.submitted ?? 0) +
    Number(queues["minat-keanggotaan"]?.counts.submitted ?? 0) +
    Number(queues["minat-keanggotaan"]?.counts.under_review ?? 0) +
    Number(queues["rencana-kerja"]?.counts.submitted ?? 0);
  const lewatSlaTotal = Object.values(queues).reduce((sum, queue) => sum + Number(queue?.lewat_sla ?? 0), 0);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Pembuat Alur Kerja"
        title="Alur operasional yang terpasang"
        description="Pemantauan antrean dan status dari modul domain. Transisi status dijalankan oleh server action masing-masing; kebijakan generik — role penyetuju & cadangan, urutan tahapan, SLA, ambang nilai, dan pengingat — tersimpan melalui konfigurasi di bawah dan dipakai untuk menghitung antrean."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone="success">Antrean aktif</Badge><Badge tone="accent">Konfigurasi aktif</Badge></div>}
      />

      {unavailable ? (
        <div className="mb-4">
          <Notice tone="danger" title="Antrean workflow belum dapat dimuat">
            Data antrean disembunyikan sampai koneksi database pulih. Status tidak diganti dengan contoh.
          </Notice>
        </div>
      ) : null}

      <div id="alur-kerja" className="mt-5 grid gap-4 xl:grid-cols-2">
        {WORKFLOW_KINDS.map((meta) => {
          const queue = queues[meta.kind];
          if (!queue) return null;
          const config = cfg(meta.kind);
          const link = QUEUE_LINKS[meta.kind];
          const stages = orderedStages(meta, config);
          return (
            <Card key={meta.kind}>
              <CardHeader
                title={meta.label}
                subtitle="Urutan tahapan mengikuti konfigurasi tersimpan; keputusan di modul sumber."
                action={<Badge tone="neutral">{QUEUE_BADGES[meta.kind]}</Badge>}
              />
              <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3">
                {stages.map((stage) => (
                  <div key={stage.key} className="rounded-[10px] border border-line bg-paper p-3">
                    <div className="text-[10px] text-muted">{stage.label}</div>
                    <div className="mt-1 text-[18px] font-semibold tabular-nums text-ink">{countLabel(queue.counts[stage.key])}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                <Badge tone={queue.lewat_sla > 0 ? "warning" : "neutral"}>Lewat SLA: {countLabel(queue.lewat_sla)}</Badge>
                {queue.atas_ambang === null ? null : (
                  <Badge tone={queue.atas_ambang > 0 ? "accent" : "neutral"}>Di atas ambang: {countLabel(queue.atas_ambang)}</Badge>
                )}
                <Badge tone="neutral">Penyetuju: {roleLabel(config?.approverRole ?? "organization_admin")}</Badge>
                <Badge tone="neutral">Cadangan: {roleLabel(config?.delegateRole ?? null)}</Badge>
                <Badge tone="neutral">SLA: {countLabel(config?.slaHours ?? meta.defaultSlaHours)} jam</Badge>
                <Badge tone="neutral">Pengingat: {config?.notificationsEnabled ? "aktif" : "nonaktif"}</Badge>
              </div>
              <div className="border-t border-line px-4 py-3">
                <Link href={link.href} className="text-[11px] font-semibold text-primary-700">{link.label} <ArrowRight size={12} className="inline" /></Link>
              </div>
            </Card>
          );
        })}
      </div>

      {!Object.values(queues).some(Boolean) && !unavailable ? (
        <Card className="mt-4 p-5">
          <EmptyState title="Tidak ada antrean yang tersedia untuk akun ini" body="Hak akses saat ini tidak mencakup antrean workflow organisasi." />
        </Card>
      ) : null}

      <div id="konfigurasi" className="mt-6 scroll-mt-24">
        <h2 className="font-display text-[18px] font-semibold text-ink">Konfigurasi alur kerja</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          Empat alur masing-masing memiliki role penyetuju &amp; cadangan, urutan tahapan, jam SLA, ambang nilai, dan
          sakelar pengingat yang tersimpan per organisasi. Semua perubahan beralasan dan tercatat pada riwayat konfigurasi
          Studio Rilis.
        </p>
        <div className="mt-3">
          <WorkflowConfigurationPanel kinds={panelKinds} configs={panelConfigs} />
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <Notice tone="info" title="Konfigurasi workflow tersimpan dan dipakai">
          Role penyetuju, urutan tahapan, SLA, ambang nilai, dan pengingat kini memiliki penyimpanan khusus
          (v9.workflow_configurations) dan langsung dipakai untuk urutan chip, hitungan lewat SLA, dan butir di atas
          ambang pada antrean di atas.
        </Notice>
        <Notice tone="info" title="Pemisahan tanggung jawab">
          Halaman ini memantau antrean dan menyimpan kebijakan alur. Keputusan tetap dilakukan di modul sumber dengan
          pemeriksaan permission, validasi transisi, dan pencatatan audit.
        </Notice>
      </div>

      <SummaryStrip
        title="Ringkasan alur kerja"
        subtitle="Angka ringkas dengan arah tindak lanjut — tinjau tiap alur pada daftar di atas."
        items={[
          { label: "Menunggu pemeriksaan", value: pendingTotal, note: "Jurnal, pendaftaran, dan rencana kerja", href: "#alur-kerja", action: "Periksa antrean pemeriksaan" },
          { label: "Lewat SLA", value: lewatSlaTotal, note: "Dihitung dari jam SLA tiap alur", href: "#konfigurasi", action: "Sesuaikan SLA alur" },
          { label: "Pesanan terpenuhi", value: queues["pesanan-usaha"] ? countLabel(queues["pesanan-usaha"].counts.fulfilled) : "Tidak diizinkan", note: "Memerlukan field:usaha:read", href: "#alur-kerja", action: "Tinjau alur pesanan" },
        ]}
      />
    </div>
  );
}
