import { excerptFromRichHtml } from "@/lib/rich-text";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Network } from "lucide-react";
import {
  Badge, Card, CardHeader, EmptyState, Notice, PageHeader, SummaryStrip, ComingSoonBadge,
} from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireRoles } from "@/lib/session";

import { ApplicationStatusForm } from "@/components/studio/application-status-form";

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

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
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

  let history: { id: string; entity_id: string; occurred_at: string; after_state: { is_enabled?: boolean; reason?: string } }[] = [];
  let historyUnavailable = false;
  try {
    const sql = getV9Sql();
    history = rowsFromResult(await sql`
      SELECT id::text, entity_id, occurred_at::text, after_state
      FROM v9.audit_events
      WHERE organization_id = ${identity.organizationId}
        AND action = 'studio.application.status_changed'
        AND entity_type = 'field_application'
      ORDER BY occurred_at DESC, id DESC LIMIT 20
    `);
  } catch {
    historyUnavailable = true;
  }

  const enabled = fields.filter((field) => field.is_enabled).length;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Application Studio"
        title="Aplikasi bidang"
        description="Status aplikasi bidang dapat diaktifkan atau dinonaktifkan oleh administrator dengan alasan dan riwayat perubahan. Daftar rute aplikasi inti dikelola melalui rilis kode; pembuatan instance, penggandaan template, dan perubahan menu belum tersedia sebagai operasi tersimpan."
        actions={<div className="flex flex-wrap items-center gap-2"><ComingSoonBadge label="Template & Duplikasi" /><Link href="/studio/organisasi" className="sb-btn sb-btn-outline">Organization Studio <ArrowRight size={13} /></Link></div>}
      />

      {unavailable ? (
        <Notice tone="danger" title="Data aplikasi belum dapat dimuat">
          Data aplikasi hanya ditampilkan dari data organisasi yang tersimpan.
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

      <Card className="mt-4">
        <CardHeader title="Riwayat perubahan status" subtitle="20 perubahan terbaru dari organisasi aktif · waktu ditampilkan dalam WIB" />
        {historyUnavailable ? <div className="p-4"><Notice tone="warning" title="Riwayat belum dapat dimuat">Status aplikasi bukan bukti bahwa pembacaan riwayat berhasil. Muat ulang untuk mencoba kembali.</Notice></div> : history.length ? <ol className="divide-y divide-line">
          {history.map(event => <li key={event.id} className="min-w-0 break-words p-4 text-xs">
            <div className="flex flex-wrap gap-2 font-semibold"><span>{event.entity_id}</span><span>{event.after_state?.is_enabled ? "Diaktifkan" : "Dinonaktifkan"}</span><time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</time></div>
            <p className="mt-1 text-muted">{event.after_state?.reason ?? "Alasan tidak tercatat"}</p>
          </li>)}
        </ol> : <p className="p-4 text-xs text-muted">Belum ada perubahan status melalui Studio yang tercatat.</p>}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-[12.5px] font-semibold text-ink">Aplikasi inti</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Pengurus, Sekretariat, Keuangan, Portal Anggota, dan POS memiliki halaman operasional. Portal Eksternal tetap terkunci sampai izin berbagi data dan persetujuannya tersedia.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              ["Pengurus", "/app/pengurus"],
              ["Sekretariat", "/app/sekretariat"],
              ["Keuangan", "/app/keuangan"],
              ["Anggota", "/app/anggota"],
              ["POS", "/app/pos"],
              ["Portal", "/portal"],
            ].map(([name, href]) => name === "Portal" ? (
              <span key={href} className="inline-flex flex-wrap items-center gap-1 rounded-full border border-line bg-[var(--sb-surface-2)] px-2.5 py-1 text-[10.5px] font-semibold text-muted">
                {name}<ComingSoonBadge label="Data sharing" />
              </span>
            ) : (
              <Link key={href} href={href} className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-semibold text-ink2 hover:border-primary-300">{name}</Link>
            ))}
          </div>
        </Card>
        <Notice tone="warning" title={<span className="inline-flex flex-wrap items-center gap-2"><ComingSoonBadge label="Template & Duplikasi" /> Template dan pengaturan instance belum dapat diubah</span>}>
          Template aplikasi, cloning aplikasi, susunan menu per instance, serta status modul turunan belum memiliki penyimpanan konfigurasi dan riwayat perubahan pada platform. Studio tidak menampilkan tombol seolah-olah perubahan tersebut sudah tersimpan.
        </Notice>
      </div>

      <SummaryStrip
        title="Ringkasan aplikasi bidang"
        subtitle="Angka ringkas dengan arah tindak lanjut — kelola instance dari daftar di atas."
        items={[
          { label: "Aplikasi bidang terdaftar", value: unavailable ? "—" : fields.length, note: "Sumber field_applications", href: "#daftar-aplikasi", action: "Buka instance aplikasi" },
          { label: "Diaktifkan", value: unavailable ? "—" : enabled, note: "Status aplikasi pada data organisasi", href: "#daftar-aplikasi", action: "Tinjau aplikasi aktif" },
          { label: "Nonaktif", value: unavailable ? "—" : fields.length - enabled, note: "Tidak dihitung aktif secara teknis", href: "#daftar-aplikasi", action: "Periksa aplikasi nonaktif" },
        ]}
      />
    </div>
  );
}
