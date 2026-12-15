import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Network } from "lucide-react";
import {
  Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireRoles } from "@/lib/session";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { fieldVisibleSections } from "@/config/field-nav";
import { daftarToggleModul } from "@/lib/field-modules";
import { ModuleToggleForm } from "@/components/studio/module-toggle-form";

export const metadata: Metadata = { title: "Modul & Ekstensi" };

interface FieldApplicationRow {
  field_key: string;
  name: string;
  short_name: string;
  route: string;
  is_enabled: boolean;
  unit_active: boolean | null;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

export default async function ModulStudio() {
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
        application.is_enabled,
        unit.is_active AS unit_active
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
    console.warn("[module-studio] Registry unavailable", safeErrorType(reason));
  }

  const enabled = fields.filter((field) => field.is_enabled).length;
  const inactiveUnits = fields.filter((field) => field.unit_active === false).length;

  const togglePerField = new Map<string, { section_key: string; enabled: boolean }[]>();
  try {
    const sql = getV9Sql();
    const toggleRows = rowsFromResult<{ field_key: string; section_key: string; enabled: boolean }>(await sql`
      SELECT field_key, section_key, enabled
      FROM v9.field_module_toggles
      WHERE organization_id = ${identity.organizationId}
    `);
    for (const row of toggleRows) {
      const daftar = togglePerField.get(row.field_key) ?? [];
      daftar.push({ section_key: row.section_key, enabled: row.enabled });
      togglePerField.set(row.field_key, daftar);
    }
  } catch (reason) {
    console.warn("[module-studio] Toggle registry unavailable", safeErrorType(reason));
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Module & Extension Manager"
        title="Status aplikasi bidang"
        description="Status aplikasi bidang dan unit organisasi, beserta sakelar submodul per bidang yang tersimpan dan diaudit."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone="success">Toggle submodul aktif</Badge><Link href="/studio/aplikasi" className="sb-btn sb-btn-outline">Application Studio <ArrowRight size={13} /></Link></div>}
      />

      {unavailable ? (
        <Notice tone="danger" title="Data modul belum dapat dimuat">
          Status aplikasi tidak diganti dengan sakelar atau daftar modul contoh.
        </Notice>
      ) : null}

      <div id="status-modul" className="scroll-mt-24" />
      <Card className="mt-5">
        <CardHeader title="Status modul tingkat aplikasi" subtitle="Aplikasi dan unit ditampilkan secara terpisah" />
        {fields.length ? (
          <div className="divide-y divide-line">
            {fields.map((field) => (
              <article key={field.field_key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-ink">{field.name}</div>
                  <div className="mt-0.5 text-[10px] text-muted2">{field.field_key} · {field.short_name}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={field.unit_active ? "success" : "warning"}>{field.unit_active ? "Unit aktif" : "Unit nonaktif"}</Badge>
                  <Badge tone={field.is_enabled ? "success" : "warning"}>{field.is_enabled ? "Aplikasi aktif" : "Aplikasi nonaktif"}</Badge>
                  <Link href={field.route} className="ml-1 text-[10.5px] font-semibold text-primary-700">Buka <ArrowRight size={11} className="inline" /></Link>
                </div>
              </article>
            ))}
          </div>
        ) : !unavailable ? (
          <div className="p-4"><EmptyState title="Belum ada aplikasi terdaftar" body="Status modul akan tampil setelah data bidang dibuat." /></div>
        ) : null}
      </Card>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Notice tone="info" title="Nonaktifkan aplikasi tidak menghapus data">
          Status unit organisasi dan status aplikasi teknis adalah dua hal berbeda. Catatan historis tetap disimpan pada modul domain sesuai kebijakan retensi.
        </Notice>
        <Notice tone="info" title="Sakelar submodul tersimpan">
          Dashboard, Rencana, Program, Tugas, Dokumen, Anggaran, dan modul turunan dapat diaktifkan
          atau dinonaktifkan per bidang. Perubahan tersimpan, diaudit, dan langsung memengaruhi
          navigasi serta ketersediaan rute submodul.
        </Notice>
      </div>

      <div id="toggle-submodul" className="mt-4 space-y-4">
        {fields.map((application) => {
          const def = FIELDS_BY_SLUG[application.field_key];
          const toggleRows = togglePerField.get(application.field_key) ?? [];
          const stateBySection = new Map(toggleRows.map((row) => [row.section_key, row.enabled]));
          if (!def) return null;
          return (
            <Card key={application.field_key}>
              <CardHeader
                title={application.name}
                subtitle={`Sakelar submodul ${application.short_name} · tanpa baris = modul aktif`}
                action={<Badge tone={application.is_enabled ? "success" : "neutral"}>{application.is_enabled ? "Aplikasi aktif" : "Aplikasi nonaktif"}</Badge>}
              />
              <div className="divide-y divide-line">
                {fieldVisibleSections(def).map((section) => (
                  <ModuleToggleForm
                    key={section.key}
                    field={application.field_key}
                    section={section.key}
                    label={section.label}
                    enabled={stateBySection.get(section.key) ?? true}
                  />
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <SummaryStrip
        title="Ringkasan modul aplikasi"
        subtitle="Angka ringkas dengan arah tindak lanjut — kelola status dari daftar di atas."
        items={[
          { label: "Aplikasi bidang", value: fields.length, note: "Baris data", href: "#status-modul", action: "Buka daftar modul" },
          { label: "Aplikasi aktif", value: enabled, note: "field_applications.is_enabled", href: "#status-modul", action: "Tinjau aplikasi aktif" },
          { label: "Unit nonaktif", value: inactiveUnits, note: "organization_units.is_active = false", href: "#status-modul", action: "Periksa unit nonaktif" },
        ]}
      />
    </div>
  );
}
