/**
 * Konfigurasi workflow generik (Pembuat Alur Kerja) — meta empat alur
 * operasional yang dipantau /studio/workflow, pembantu urutan tahapan, dan
 * pembacaan konfigurasi tersimpan v9.workflow_configurations. Transisi status
 * tetap milik server action domain; modul ini kebijakan pemantauan.
 */

export interface WorkflowStageMeta {
  key: string;
  label: string;
}

export interface WorkflowKindMeta {
  kind: WorkflowKind;
  label: string;
  stages: WorkflowStageMeta[];
  waitingStages: string[];
  terminalStages: string[];
  /** Kolom jam untuk hitung SLA (sejak pengajuan). */
  slaClock: "created_at" | "submitted_at";
  /** Kolom nilai untuk hitung ambang; null bila alur tanpa nilai uang. */
  amountColumn: "total_debit" | "total_amount" | null;
  amountLabel: string | null;
  defaultSlaHours: number;
  defaultApproverRole: string;
}

export type WorkflowKind = "jurnal-keuangan" | "minat-keanggotaan" | "rencana-kerja" | "pesanan-usaha";

export interface WorkflowConfig {
  approverRole: string;
  delegateRole: string | null;
  stages: string[];
  slaHours: number;
  valueThreshold: number;
  notificationsEnabled: boolean;
}

export const WORKFLOW_ROLES = [
  "super_admin", "platform_admin", "organization_admin", "field_coordinator",
  "treasurer", "secretary", "member", "government_viewer", "ngo_viewer", "partner_viewer",
] as const;

export const WORKFLOW_KINDS: readonly WorkflowKindMeta[] = [
  {
    kind: "jurnal-keuangan",
    label: "Jurnal keuangan",
    stages: [
      { key: "draft", label: "Draf" },
      { key: "submitted", label: "Diajukan" },
      { key: "approved", label: "Disetujui" },
      { key: "posted", label: "Terposting" },
      { key: "rejected", label: "Ditolak" },
    ],
    waitingStages: ["submitted"],
    terminalStages: ["posted", "rejected"],
    slaClock: "submitted_at",
    amountColumn: "total_debit",
    amountLabel: "total debit",
    defaultSlaHours: 48,
    defaultApproverRole: "organization_admin",
  },
  {
    kind: "minat-keanggotaan",
    label: "Minat keanggotaan",
    stages: [
      { key: "submitted", label: "Menunggu" },
      { key: "under_review", label: "Ditinjau" },
      { key: "approved", label: "Disetujui" },
      { key: "rejected", label: "Ditolak" },
      { key: "withdrawn", label: "Ditarik" },
    ],
    waitingStages: ["submitted", "under_review"],
    terminalStages: ["approved", "rejected", "withdrawn"],
    slaClock: "created_at",
    amountColumn: null,
    amountLabel: null,
    defaultSlaHours: 72,
    defaultApproverRole: "organization_admin",
  },
  {
    kind: "rencana-kerja",
    label: "Rencana kerja bidang",
    stages: [
      { key: "draft", label: "Draf" },
      { key: "submitted", label: "Diajukan" },
      { key: "approved", label: "Disetujui" },
      { key: "active", label: "Berjalan" },
      { key: "completed", label: "Selesai" },
      { key: "cancelled", label: "Dibatalkan" },
    ],
    waitingStages: ["submitted"],
    terminalStages: ["completed", "cancelled"],
    slaClock: "submitted_at",
    amountColumn: null,
    amountLabel: null,
    defaultSlaHours: 72,
    defaultApproverRole: "organization_admin",
  },
  {
    kind: "pesanan-usaha",
    label: "Pesanan usaha",
    stages: [
      { key: "draft", label: "Draf" },
      { key: "confirmed", label: "Dikonfirmasi" },
      { key: "processing", label: "Diproses" },
      { key: "ready", label: "Siap" },
      { key: "fulfilled", label: "Terpenuhi" },
      { key: "cancelled", label: "Dibatalkan" },
    ],
    waitingStages: ["confirmed", "processing", "ready"],
    terminalStages: ["fulfilled", "cancelled"],
    slaClock: "created_at",
    amountColumn: "total_amount",
    amountLabel: "nilai pesanan",
    defaultSlaHours: 24,
    defaultApproverRole: "organization_admin",
  },
];

export function workflowMeta(kind: string): WorkflowKindMeta | null {
  return WORKFLOW_KINDS.find((meta) => meta.kind === kind) ?? null;
}

/** Urutan tahapan terkonfigurasi; gagal-balik ke urutan bawaan bila konfigurasi
 * absen atau berisi kunci yang tidak dikenal alur. */
export function orderedStages(meta: WorkflowKindMeta, config: WorkflowConfig | null): WorkflowStageMeta[] {
  const known = new Map(meta.stages.map((stage) => [stage.key, stage]));
  const wanted = (config?.stages ?? []).map((key) => known.get(key)).filter((stage): stage is WorkflowStageMeta => Boolean(stage));
  const used = new Set(wanted.map((stage) => stage.key));
  const rest = meta.stages.filter((stage) => !used.has(stage.key));
  return [...wanted, ...rest];
}

/** Tahapan tersimpan harus tepat mengisi kunci tahap alur — tanpa duplikat. */
export function stagesSah(meta: WorkflowKindMeta, stages: unknown): stages is string[] {
  if (!Array.isArray(stages) || stages.length !== meta.stages.length) return false;
  if (!stages.every((key) => typeof key === "string")) return false;
  const keys = new Set(stages as string[]);
  return keys.size === meta.stages.length && meta.stages.every((stage) => keys.has(stage.key));
}

export interface WorkflowQueueMetrics {
  overdue: number;
  aboveThreshold: number | null;
}

/** Baris konfigurasi mentah dari v9.workflow_configurations. */
export interface WorkflowConfigRow {
  workflow_kind: string;
  approver_role: string;
  delegate_role: string | null;
  stages: unknown;
  sla_hours: number;
  value_threshold: number | string;
  notifications_enabled: boolean;
}

export function parseWorkflowConfig(row: WorkflowConfigRow): WorkflowConfig | null {
  const meta = workflowMeta(row.workflow_kind);
  if (!meta || !stagesSah(meta, row.stages)) return null;
  return {
    approverRole: row.approver_role,
    delegateRole: row.delegate_role,
    stages: row.stages as string[],
    slaHours: Number(row.sla_hours),
    valueThreshold: Number(row.value_threshold),
    notificationsEnabled: Boolean(row.notifications_enabled),
  };
}
