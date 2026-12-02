import { ServiceActionDirectory } from "@/components/service-action-directory";
import { getServiceActions } from "@/lib/service-actions";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader, Notice, InfoTip } from "@/components/ui";
import { BuatCepatPanel, type QuickCreateField, type QuickCreateOption } from "./buat-panel";
import { getIdentity, can } from "@/lib/session";
import { canAccessApp } from "@/lib/app-access";
import { getV9Sql, rowsFromResult } from "@/lib/db";

export const metadata: Metadata = { title: "Tambah & Kelola Layanan" };

interface FieldRow {
  field_key: string;
  name: string;
  short_name: string;
  is_enabled: boolean;
}

const FIELD_KEYS = ["organisasi", "pertanian", "pelatihan", "usaha"] as const;
type FieldKey = typeof FIELD_KEYS[number];

const LABELS: Record<FieldKey, string> = {
  organisasi: "Organisasi & Keanggotaan",
  pertanian: "Pertanian & Produksi",
  pelatihan: "Pemberdayaan & Pelatihan",
  usaha: "Usaha & Kemitraan",
};

export default async function CepatPage({
  searchParams,
}: {
  searchParams: Promise<{ buat?: string }>;
}) {
  const identity = await getIdentity();
  if (!identity) redirect("/masuk");

  const canReadOrganization = can(identity, "organization:read");
  const fieldScope = identity.field && can(identity, `field:${identity.field}:read`)
    ? identity.field
    : null;

  const canSellPos = can(identity, "pos:sell");
  let fieldRows: FieldRow[] = [];
  let inactiveFields: FieldRow[] = [];
  let registryUnavailable = false;
  if (canReadOrganization || fieldScope || canSellPos) {
    try {
      const sql = getV9Sql();
      const registryRows = rowsFromResult<FieldRow>(await sql`
        SELECT field_key, name, short_name, is_enabled = true AS is_enabled
        FROM v9.field_applications
        WHERE organization_id = ${identity.organizationId}
          AND (${canReadOrganization} = true OR field_key = ${fieldScope}
            OR (${canSellPos} = true AND field_key = 'usaha'))
        ORDER BY display_order, name
      `).filter((row) => FIELD_KEYS.includes(row.field_key as FieldKey));
      fieldRows = registryRows.filter(row => row.is_enabled);
      inactiveFields = registryRows.filter(row => !row.is_enabled && (
        canAccessApp(identity, row.field_key as FieldKey) || (row.field_key === 'usaha' && canSellPos)
      ));
    } catch (error) {
      registryUnavailable = true;
      console.warn(
        "[quick-create] Field registry unavailable",
        error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name) ? error.name : "UnknownError",
      );
    }
  }

  const fields: QuickCreateField[] = fieldRows
    .filter((field) => canAccessApp(identity, field.field_key as FieldKey))
    .map((field) => ({
      slug: field.field_key,
      label: field.short_name || field.name || LABELS[field.field_key as FieldKey],
      canActivity: can(identity, `field:${field.field_key}:activity:write`),
      canProgram: can(identity, `field:${field.field_key}:program:write`),
      canTask: can(identity, `field:${field.field_key}:task:write`),
    }));

  const options: QuickCreateOption[] = [];
  if (canReadOrganization || can(identity, "field:organisasi:review")) {
    options.push({
      kind: "anggota",
      label: "Pengajuan anggota",
      description: "Catat minat bergabung untuk ditinjau; bukan aktivasi anggota atau akun masuk.",
    });
  }
  if (
    fieldRows.some((field) => field.field_key === "pertanian") &&
    can(identity, "field:pertanian:manage") &&
    can(identity, "field:pertanian:data:write")
  ) {
    options.push({
      kind: "lahan",
      label: "Petak lahan",
      description: "Catat petak garapan, pemilik, komoditas, dan luas secara terstruktur.",
    });
  }
  if (fields.some((field) => field.canActivity)) {
    options.push({
      kind: "agenda",
      label: "Agenda kegiatan",
      description: "Jadwalkan kegiatan bidang; catatan masuk ke kalender dan data bidang.",
    });
  }
  if (can(identity, "secretariat:letters:write")) {
    options.push({
      kind: "surat",
      label: "Registrasi surat",
      description: "Catat surat masuk atau keluar; nomor registrasi internal dibuat sistem.",
    });
  }
  if (fields.some((field) => field.canProgram)) {
    options.push({
      kind: "program",
      label: "Program kerja",
      description: "Catat program, tujuan, periode, dan usulan anggaran pada bidang terkait.",
    });
  }
  if (fields.some((field) => field.canTask)) {
    options.push({
      kind: "tugas",
      label: "Tugas",
      description: "Tugaskan pekerjaan dengan penanggung jawab, tenggat, dan prioritas.",
    });
  }

  const serviceActions = getServiceActions(identity, fieldRows.map(field => field.field_key));
  const requested = (await searchParams).buat;
  const initialKind = options.some((option) => option.kind === requested)
    ? requested as QuickCreateOption["kind"]
    : undefined;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Workspace"
        title="Tambah & kelola layanan"
        actions={
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
            Data tersimpan pada database organisasi
            <InfoTip id="cepat-storage-tip" label="Tentang penyimpanan data">
              <div className="space-y-1">
                <div>
                  <span className="font-semibold text-ink2">Sumber data:</span> database organisasi (bidang, sekretariat, dan pengajuan anggota).
                </div>
                <div>
                  Pengajuan anggota tetap menunggu proses verifikasi dan tidak otomatis menjadi akun aktif.
                </div>
              </div>
            </InfoTip>
          </span>
        }
      />
      {registryUnavailable ? (
        <div className="mb-4">
          <Notice tone="warning" title="Registry bidang belum dapat dimuat">
            Formulir bidang disembunyikan sementara. Coba muat ulang setelah layanan data tersedia.
          </Notice>
        </div>
      ) : null}
      {inactiveFields.length ? <div className="mb-4"><Notice tone="warning" title="Layanan bidang nonaktif">
        {inactiveFields.map(field => field.short_name || field.name).join(', ')} belum diaktifkan pada registri organisasi.
        Pintasan penambahan untuk bidang tersebut tidak ditawarkan; hubungi pengurus untuk penetapan aktivasi.
      </Notice></div> : null}
      <BuatCepatPanel options={options} fields={fields} initialKind={initialKind} />
      <ServiceActionDirectory actions={serviceActions} />
      <details className="mt-5 rounded-xl border border-line bg-card px-4 py-3">
        <summary className="cursor-pointer text-[11.5px] font-semibold text-ink2">Batas layanan &amp; catatan penghapusan data</summary>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Pintasan bukan bukti seluruh layanan sudah aktif. Penyusun Formulir, rekonsiliasi bank, faktur, pengembalian dana/pembukuan otomatis POS,
          dan izin kumpulan data eksternal belum tersedia. Data berjejak audit tidak selalu dapat dihapus;
          gunakan arsip, pembatalan, atau pembalikan yang disediakan modul. Tidak ada tombol hapus massal lintas layanan.
        </p>
      </details>
    </div>
  );
}
