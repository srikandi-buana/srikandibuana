"use client";

import { useActionState, useState } from "react";
import {
  kirimPengingatWorkflow,
  resetWorkflowConfiguration,
  saveWorkflowConfiguration,
} from "@/app/actions/studio-workflows";

export interface PanelKind {
  kind: string;
  label: string;
  stages: { key: string; label: string }[];
  amountLabel: string | null;
  defaultSlaHours: number;
}

export interface PanelConfig {
  approverRole: string;
  delegateRole: string | null;
  stages: string[];
  slaHours: number;
  valueThreshold: number;
  notificationsEnabled: boolean;
}

const initialState = { ok: false, message: "" };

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

const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";
const inputCls = "sb-input min-h-11 w-full";

function RoleSelect({ id, name, value, allowEmpty }: { id: string; name: string; value: string; allowEmpty?: boolean }) {
  return (
    <select id={id} name={name} defaultValue={value} className={inputCls}>
      {allowEmpty ? <option value="">— tanpa cadangan —</option> : null}
      {Object.entries(ROLE_LABELS).map(([key, label]) => (
        <option key={key} value={key}>{label}</option>
      ))}
    </select>
  );
}

function KonfigurasiAlur({ kind, config }: { kind: PanelKind; config: PanelConfig | null }) {
  const defaultOrder = kind.stages.map((stage) => stage.key);
  const initialOrder = config && config.stages.length === defaultOrder.length && defaultOrder.every((key) => config.stages.includes(key))
    ? config.stages
    : defaultOrder;
  const [order, setOrder] = useState<string[]>(initialOrder);
  const [reason, setReason] = useState("");
  const [saveState, saveAction, savePending] = useActionState(saveWorkflowConfiguration, initialState);
  const [resetState, resetAction, resetPending] = useActionState(resetWorkflowConfiguration, initialState);
  const [remindState, remindAction, remindPending] = useActionState(kirimPengingatWorkflow, initialState);

  const geser = (index: number, delta: number) => {
    setOrder((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const labelTahap = new Map(kind.stages.map((stage) => [stage.key, stage.label]));

  return (
    <div className="rounded-sb-sm border border-line bg-paper p-4">
      <h3 className="font-display text-[15px] font-semibold text-ink">{kind.label}</h3>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        {config
          ? "Konfigurasi tersimpan. Perubahan memakai alasan dan tercatat pada riwayat konfigurasi."
          : "Belum ada konfigurasi tersimpan — alur memakai kebijakan bawaan. Simpan untuk mengaktifkan kebijakan khusus."}
      </p>

      <form action={saveAction} className="relative mt-3 space-y-3">
        <input type="hidden" name="workflow_kind" value={kind.kind} />
        {order.map((key) => <input key={key} type="hidden" name="stage" value={key} />)}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`approver-${kind.kind}`} className={labelCls}>Role penyetuju</label>
            <RoleSelect id={`approver-${kind.kind}`} name="approver_role" value={config?.approverRole ?? "organization_admin"} />
          </div>
          <div>
            <label htmlFor={`delegate-${kind.kind}`} className={labelCls}>Role cadangan</label>
            <RoleSelect id={`delegate-${kind.kind}`} name="delegate_role" value={config?.delegateRole ?? ""} allowEmpty />
          </div>
        </div>

        <div>
          <span className={labelCls}>Urutan tahapan</span>
          <ol className="space-y-1">
            {order.map((key, index) => (
              <li key={key} className="flex items-center gap-2 rounded-[10px] border border-line bg-white px-3 py-2">
                <span className="w-5 text-[11px] tabular-nums text-muted">{index + 1}.</span>
                <span className="flex-1 text-[12px] font-semibold text-ink2">{labelTahap.get(key) ?? key}</span>
                <button type="button" onClick={() => geser(index, -1)} disabled={index === 0} className="sb-btn sb-btn-outline min-h-9 px-2 text-[11px]" aria-label={`Naikkan ${labelTahap.get(key) ?? key}`}>Naik</button>
                <button type="button" onClick={() => geser(index, 1)} disabled={index === order.length - 1} className="sb-btn sb-btn-outline min-h-9 px-2 text-[11px]" aria-label={`Turunkan ${labelTahap.get(key) ?? key}`}>Turun</button>
              </li>
            ))}
          </ol>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`sla-${kind.kind}`} className={labelCls}>SLA (jam)</label>
            <input id={`sla-${kind.kind}`} name="sla_hours" type="number" min={1} max={720} step={1} defaultValue={config?.slaHours ?? kind.defaultSlaHours} className={inputCls} required />
          </div>
          <div>
            <label htmlFor={`ambang-${kind.kind}`} className={labelCls}>
              Ambang nilai{kind.amountLabel ? ` (${kind.amountLabel}, rupiah)` : ""}
            </label>
            <input
              id={`ambang-${kind.kind}`}
              name="value_threshold"
              type="number"
              min={0}
              step={1000}
              defaultValue={config?.valueThreshold ?? 0}
              className={inputCls}
              disabled={!kind.amountLabel}
              title={kind.amountLabel ? undefined : "Alur ini tanpa nilai uang"}
            />
            {!kind.amountLabel ? <p className="mt-1 text-[11px] text-muted">Alur ini tanpa nilai uang — ambang tidak berlaku.</p> : null}
          </div>
        </div>

        <label htmlFor={`notif-${kind.kind}`} className="flex items-start gap-2 text-[12px] text-ink2">
          <input
            id={`notif-${kind.kind}`}
            name="notifications_enabled"
            type="checkbox"
            defaultChecked={config?.notificationsEnabled ?? false}
            className="mt-0.5 size-4 accent-[var(--sb-success)]"
          />
          <span>Aktifkan pengingat SLA — tombol kirim pengingat mengirim email ke pemegang role penyetuju/cadangan.</span>
        </label>

        <div>
          <label htmlFor={`alasan-${kind.kind}`} className={labelCls}>Alasan perubahan (10–1000 karakter)</label>
          <textarea
            id={`alasan-${kind.kind}`}
            name="reason"
            rows={2}
            required
            minLength={10}
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="sb-input w-full"
            placeholder="Misalnya: menyesuaikan SLA pengajuan jurnal dengan kalender rapat pengurus."
          />
        </div>

        <button type="submit" disabled={savePending} className="sb-btn sb-btn-primary min-h-11 w-full sm:w-auto">
          {savePending ? "Menyimpan…" : "Simpan konfigurasi"}
        </button>
        <p role="status" className="text-[12px] text-ink2">{saveState.message}</p>
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        <form action={resetAction}>
          <input type="hidden" name="workflow_kind" value={kind.kind} />
          <input type="hidden" name="reason" value={reason} />
          <button type="submit" disabled={resetPending || !config} className="sb-btn sb-btn-outline min-h-10 px-3 text-[12px]">
            {resetPending ? "Menghapus…" : "Hapus konfigurasi"}
          </button>
        </form>
        <form action={remindAction}>
          <input type="hidden" name="workflow_kind" value={kind.kind} />
          <input type="hidden" name="reason" value={reason} />
          <button type="submit" disabled={remindPending} className="sb-btn sb-btn-outline min-h-10 px-3 text-[12px]">
            {remindPending ? "Mengirim…" : "Kirim pengingat SLA"}
          </button>
        </form>
      </div>
      <p role="status" className="mt-1 text-[12px] text-ink2">{resetState.message || remindState.message}</p>
    </div>
  );
}

/**
 * Panel konfigurasi workflow generik (Pembuat Alur Kerja). Empat alur
 * operasional masing-masing memiliki role penyetuju & cadangan, urutan
 * tahapan, SLA, ambang nilai, dan sakelar pengingat yang tersimpan dan diaudit.
 */
export function WorkflowConfigurationPanel({ kinds, configs }: { kinds: PanelKind[]; configs: Record<string, PanelConfig | null> }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {kinds.map((kind) => (
        <KonfigurasiAlur key={kind.kind} kind={kind} config={configs[kind.kind] ?? null} />
      ))}
    </div>
  );
}
