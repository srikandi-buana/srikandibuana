import { excerptFromRichHtml } from "@/lib/rich-text";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import {
  Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireRoles } from "@/lib/session";
import { FIELDS } from "@/config/fields";
import { fieldVisibleSections, orderSectionKeys } from "@/config/field-nav";

import { ApplicationStatusForm } from "@/components/studio/application-status-form";
import { ApplicationTemplatePanel, type TemplateRow } from "@/components/studio/application-template-panel";
import { InstanceCreateForm } from "@/components/studio/instance-create-form";
import { MenuLayoutEditor } from "@/components/studio/menu-layout-editor";

export const metadata: Metadata = { title: "Application Studio" };

interface FieldApplicationRow {
  field_key: string;
  name: string;
  short_name: string;
  route: string;
  mandate: string | null;
  is_enabled: boolean;
  unit_name: string | null;
  unit_active: boolean;
  version: string;
}

const LABEL_AKSI: Record<string, string> = {
  "studio.application.status_changed": "Status aplikasi",
  "studio.application.template_created": "Template dibuat",
  "studio.application.template_duplicated": "Template digandakan",
  "studio.application.instance_created": "Instance dibuat",
  "studio.application.template_applied": "Template diterapkan",
  "studio.application.menu_layout_changed": "Susunan menu diubah",
};

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function configTeks(raw: unknown): { app_name: string; short_name: string; mandate: string } {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      value = null;
    }
  }
  const obj = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    app_name: typeof obj.app_name === "string" ? obj.app_name : "",
    short_name: typeof obj.short_name === "string" ? obj.short_name : "",
    mandate: typeof obj.mandate === "string" ? obj.mandate : "",
  };
}

function urutanTersimpan(raw: unknown): string[] {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      value = null;
    }
  }
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : [];
}

export default async function AplikasiStudio() {
  const identity = await requireRoles(["platform_admin", "organization_admin"]);
  let fields: FieldApplicationRow[] = [];
  let unavailable = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT
        application.field_key,
        application.name,
        application.short_name,
        application.route,
        application.mandate,
        application.is_enabled,
        unit.name AS unit_name,
        unit.is_active AS unit_active,
        application.updated_at::text AS version
      FROM v9.field_applications AS application
      LEFT JOIN v9.organization_units AS unit
        ON unit.id = application.unit_id
        AND unit.organization_id = application.organization_id
      WHERE application.organization_id = ${identity.organizationId}
      ORDER BY application.display_order, application.name
    `;
    fields = rowsFromResult<FieldApplicationRow>(result);
  } catch (reason) {
    unavailable = true;
    console.warn("[application-studio] Registry unavailable", safeErrorType(reason));
  }

  let history: { id: string; entity_id: string; action: string; occurred_at: string; after_state: { is_enabled?: boolean; reason?: string } }[] = [];
  let historyUnavailable = false;
  try {
    const sql = getV9Sql();
    history = rowsFromResult(await sql`
      SELECT id::text, entity_id, action, occurred_at::text, after_state
      FROM v9.audit_events
      WHERE organization_id = ${identity.organizationId}
        AND action LIKE 'studio.application.%'
      ORDER BY occurred_at DESC, id DESC LIMIT 20
    `);
  } catch {
    historyUnavailable = true;
  }

  let templates: TemplateRow[] = [];
  let templateConfigs: Record<string, { app_name: string; short_name: string; mandate: string }> = {};
  let unitsKosong: { id: string; name: string }[] = [];
  let layoutsTersimpan: Record<string, string[]> = {};
  let editorUnavailable = false;
  try {
    const sql = getV9Sql();
    const templateRows = rowsFromResult<{ template_key: string; name: string; description: string; source_field_key: string; config: unknown; updated_at: string }>(await sql`
      SELECT template_key, name, description, source_field_key, config, updated_at::text AS updated_at
      FROM v9.application_templates
      WHERE organization_id = ${identity.organizationId}
      ORDER BY name
    `);
    templates = templateRows.map((row) => ({
      template_key: row.template_key,
      name: row.name,
      description: row.description,
      source_field_key: row.source_field_key,
      updated_at: row.updated_at,
    }));
    templateConfigs = Object.fromEntries(templateRows.map((row) => [row.template_key, configTeks(row.config)]));
    unitsKosong = rowsFromResult(await sql`
      SELECT unit.id::text AS id, unit.name
      FROM v9.organization_units AS unit
      LEFT JOIN v9.field_applications AS application
        ON application.organization_id = unit.organization_id AND application.unit_id = unit.id
      WHERE unit.organization_id = ${identity.organizationId} AND unit.is_active = true AND application.field_key IS NULL
      ORDER BY unit.sort_order, unit.name
    `);
    const layoutRows = rowsFromResult<{ field_key: string; section_keys: unknown }>(await sql`
      SELECT field_key, section_keys
      FROM v9.application_menu_layouts
      WHERE organization_id = ${identity.organizationId}
    `);
    layoutsTersimpan = Object.fromEntries(layoutRows.map((row) => [row.field_key, urutanTersimpan(row.section_keys)]));
  } catch (reason) {
    editorUnavailable = true;
    console.warn("[application-studio] Template registry unavailable", safeErrorType(reason));
  }

  const enabled = fields.filter((field) => field.is_enabled).length;
  const terdaftar = new Set(fields.map((field) => field.field_key));
  const codeFields = FIELDS.map((field) => ({ slug: field.slug, name: field.name, registered: terdaftar.has(field.slug) }));
  const sectionsPerField = Object.fromEntries(FIELDS.map((field) => [
    field.slug,
    fieldVisibleSections(field).map((section) => ({ key: section.key, label: section.label, group: section.group })),
  ]));
  const layouts = Object.fromEntries(FIELDS.map((field) => {
    const visible = fieldVisibleSections(field).map((section) => section.key);
    return [field.slug, orderSectionKeys(visible, layoutsTersimpan[field.slug])];
  }));
  const instances = fields.map((field) => ({ field_key: field.field_key, name: field.name }));
  const templatesUntukBuat = templates.map((template) => ({
    template_key: template.template_key,
    name: template.name,
    ...templateConfigs[template.template_key],
  }));

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Application Studio"
        title="Aplikasi bidang"
        description="Status aplikasi bidang dapat diaktifkan atau dinonaktifkan oleh administrator dengan alasan dan riwayat perubahan. Daftar rute aplikasi inti dikelola melalui rilis kode; template aplikasi, penggandaan, pembuatan instance, dan susunan menu per instance tersimpan sebagai operasi nyata dengan audit."
        actions={<div className="flex flex-wrap items-center gap-2"><Link href="/studio/organisasi" className="sb-btn sb-btn-outline">Organization Studio <ArrowRight size={13} /></Link></div>}
      />

      {unavailable ? (
        <Notice tone="danger" title="Data aplikasi belum dapat dimuat">
          Data aplikasi hanya ditampilkan dari data organisasi yang tersimpan.
        </Notice>
      ) : null}
      {editorUnavailable ? (
        <Notice tone="warning" title="Editor template dan menu belum dapat dimuat">
          Penyimpanan konfigurasi belum dapat dibaca. Muat ulang untuk mencoba kembali; jangan menganggap perubahan tersimpan.
        </Notice>
      ) : null}

      <div id="daftar-aplikasi" className="scroll-mt-24" />
      <Card className="mt-5">
        <CardHeader title="Instance aplikasi bidang" subtitle="Data per organisasi · hanya ditampilkan setelah dibaca dari data organisasi" />
        {fields.length ? (
          <div className="divide-y divide-line">
            {fields.map((field) => (
              <article key={field.field_key} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[12.5px] font-semibold text-ink">{field.name}</h2>
                    <Badge tone={field.is_enabled ? "success" : "warning"}>{field.is_enabled ? "Aktif" : "Nonaktif"}</Badge>
                    <Badge tone="neutral">{field.field_key}</Badge>
                  </div>
                  <p className="mt-1 text-[10.5px] text-muted">{field.unit_name ?? field.short_name} · {field.route}</p>
                  {field.mandate ? <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-muted2">{excerptFromRichHtml(field.mandate)}</p> : null}
                </div>
                <ApplicationStatusForm key={field.version} field={field.field_key} enabled={field.is_enabled} version={field.version} unitActive={field.unit_active} />
                <Link href={field.route} className="shrink-0 text-[10.5px] font-semibold text-primary-700">Buka aplikasi <ArrowRight size={11} className="inline" /></Link>
              </article>
            ))}
          </div>
        ) : !unavailable ? (
          <div className="p-4"><EmptyState title="Belum ada aplikasi bidang" body="Instance bidang akan muncul setelah dicatat pada data organisasi." /></div>
        ) : null}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Pembuatan instance" subtitle="Rute dari rilis kode · unit penerima · diaudit" />
          <div className="p-4">
            <InstanceCreateForm codeFields={codeFields} units={unitsKosong} templates={templatesUntukBuat} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Template aplikasi" subtitle="Salinan konfigurasi instance · penggandaan · penerapan" />
          <div className="p-4">
            <ApplicationTemplatePanel templates={templates} instances={instances} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Susunan menu per instance" subtitle="Urutan seksi navigasi bidang · tersimpan dan diaudit" />
          <div className="p-4">
            <MenuLayoutEditor instances={instances} sections={sectionsPerField} layouts={layouts} />
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Riwayat perubahan Studio" subtitle="20 perubahan terbaru dari organisasi aktif · waktu ditampilkan dalam WIB" />
        {historyUnavailable ? <div className="p-4"><Notice tone="warning" title="Riwayat belum dapat dimuat">Status aplikasi bukan bukti bahwa pembacaan riwayat berhasil. Muat ulang untuk mencoba kembali.</Notice></div> : history.length ? <ol className="divide-y divide-line">
          {history.map(event => <li key={event.id} className="min-w-0 break-words p-4 text-xs">
            <div className="flex flex-wrap gap-2 font-semibold"><span>{event.entity_id}</span><span>{LABEL_AKSI[event.action] ?? event.action}</span><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</time></div>
            <p className="mt-1 text-muted">{event.after_state?.reason ?? "Alasan tidak tercatat"}</p>
          </li>)}
        </ol> : <p className="p-4 text-xs text-muted">Belum ada perubahan melalui Studio yang tercatat.</p>}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-[12.5px] font-semibold text-ink">Aplikasi inti</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Pengurus, Sekretariat, Keuangan, Portal Anggota, dan POS memiliki halaman operasional. Portal Eksternal tersedia berbasis grant dataset dengan masa berlaku.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              ["Pengurus", "/app/pengurus"],
              ["Sekretariat", "/app/sekretariat"],
              ["Keuangan", "/app/keuangan"],
              ["Anggota", "/app/anggota"],
              ["POS", "/app/pos"],
              ["Portal", "/portal"],
            ].map(([name, href]) => (
              <Link key={href} href={href} className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-semibold text-ink2 hover:border-primary-300">{name}</Link>
            ))}
          </div>
        </Card>
        <Notice tone="info" title="Batas rute aplikasi inti">
          Daftar rute aplikasi inti dikelola melalui rilis kode. Pembuatan instance hanya untuk rute yang sudah tersedia pada rilis kode; nama dan mandat instance diubah lewat Pengaturan Bidang. Template menyimpan salinan konfigurasi (susunan menu dan status modul turunan), dapat digandakan, dan penerapannya tercatat pada riwayat.
        </Notice>
      </div>

      <SummaryStrip
        title="Ringkasan aplikasi bidang"
        subtitle="Angka ringkas dengan arah tindak lanjut — kelola instance dari daftar di atas."
        items={[
          { label: "Aplikasi bidang terdaftar", value: unavailable ? "—" : fields.length, note: "Sumber field_applications", href: "#daftar-aplikasi", action: "Buka instance aplikasi" },
          { label: "Diaktifkan", value: unavailable ? "—" : enabled, note: "Status aplikasi pada data organisasi", href: "#daftar-aplikasi", action: "Tinjau aplikasi aktif" },
          { label: "Template tersimpan", value: editorUnavailable ? "—" : templates.length, note: "Sumber application_templates", href: "#daftar-aplikasi", action: "Kelola template dan menu" },
        ]}
      />
    </div>
  );
}
