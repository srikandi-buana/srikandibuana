import Link from "next/link";
import { Download, FilePlus2, FolderOpen } from "lucide-react";
import { Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";
import { FIELDS, FIELDS_BY_SLUG } from "@/config/fields";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { buatFormulirBidang } from "@/app/actions/field-forms";

interface FormRow {
  id: string;
  field_key: string;
  title: string;
  description: string | null;
  status: "draft" | "active" | "closed";
  created_at: string;
}

interface VersionRow {
  id: string;
  form_id: string;
  version_no: number;
  status: "draft" | "published";
  schema_fields: { key: string; label: string; type: string; required: boolean; options: string[] }[];
  published_at: string | null;
}

interface StatRow {
  form_id: string;
  total: number;
  terakhir: string | null;
}

const STATUS_FORM: Record<string, string> = {
  draft: "Draf",
  active: "Aktif",
  closed: "Ditutup",
};

const JENIS_ISIAN: Record<string, string> = {
  text: "Teks",
  textarea: "Teks panjang",
  number: "Angka",
  date: "Tanggal",
  pilihan: "Pilihan",
  centang: "Centang",
};

function ringkasSkema(versi: VersionRow | undefined): string {
  if (!versi || !versi.schema_fields.length) return "Skema masih kosong.";
  return versi.schema_fields
    .map((item) => {
      const keterangan = [JENIS_ISIAN[item.type] ?? item.type, item.required ? "wajib" : "opsional"];
      if (item.type === "pilihan" && item.options.length) keterangan.push(`pilihan: ${item.options.join(" / ")}`);
      return `${item.label} (${keterangan.join(", ")})`;
    })
    .join(" · ");
}

/**
 * Registry Pembuat Formulir tingkat Studio — daftar formulir seluruh bidang
 * dalam satu organisasi: versi skema, aturan validasi konfiguratif, jumlah
 * jawaban, dan ekspor dinamis CSV. Pembuatan dan pengelolaan skema memakai
 * mesin yang sama dengan seksi "Formulir & Pendataan" per bidang.
 */
export async function StudioFormRegistry() {
  const identity = await requireIdentity();
  const sql = getV9Sql();

  const formRows = rowsFromResult<FormRow>(await sql`
    SELECT id, field_key, title, description, status, to_char(created_at, 'YYYY-MM-DD') AS created_at
    FROM v9.field_forms
    WHERE organization_id = ${identity.organizationId}
    ORDER BY field_key, created_at, id
  `);
  const versionRows = rowsFromResult<VersionRow>(await sql`
    SELECT versions.id, versions.form_id, versions.version_no, versions.status,
      versions.schema_fields, to_char(versions.published_at, 'YYYY-MM-DD') AS published_at
    FROM v9.field_form_versions AS versions
    WHERE versions.organization_id = ${identity.organizationId}
    ORDER BY versions.form_id, versions.version_no
  `);
  const statRows = rowsFromResult<StatRow>(await sql`
    SELECT form_id, count(*)::int AS total, to_char(max(created_at), 'YYYY-MM-DD') AS terakhir
    FROM v9.field_form_submissions
    WHERE organization_id = ${identity.organizationId}
    GROUP BY form_id
  `);

  const versiPerForm = new Map<string, VersionRow[]>();
  for (const versi of versionRows) {
    const daftar = versiPerForm.get(versi.form_id) ?? [];
    daftar.push(versi);
    versiPerForm.set(versi.form_id, daftar);
  }
  const statPerForm = new Map(statRows.map((row) => [row.form_id, row]));
  const fieldBolehBuat = FIELDS.filter((field) => can(identity, `field:${field.slug}:forms:write`));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Pembuat Formulir"
          subtitle="Daftar formulir, versi skema, aturan validasi, dan ekspor jawaban tersimpan per organisasi"
          action={<FilePlus2 size={16} className="text-muted2" />}
        />
        {formRows.length === 0 ? (
          <EmptyState
            icon={<FilePlus2 size={20} />}
            title="Belum ada formulir tercatat"
            body="Formulir yang dibuat dari seksi Formulir & Pendataan tiap bidang akan tampil di sini."
          />
        ) : (
          <div className="divide-y divide-line">
            {formRows.map((form) => {
              const versiDaftar = versiPerForm.get(form.id) ?? [];
              const versiTerbit = [...versiDaftar].reverse().find((v) => v.status === "published") ?? null;
              const stat = statPerForm.get(form.id);
              const field = FIELDS_BY_SLUG[form.field_key];
              return (
                <div key={form.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink1">{form.title}</p>
                      <p className="mt-0.5 text-[11.5px] text-ink3">
                        {field ? field.name : form.field_key} · Dibuat {form.created_at}
                        {stat ? ` · ${stat.total} jawaban${stat.terakhir ? ` (terakhir ${stat.terakhir})` : ""}` : " · belum ada jawaban"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={STATUS_FORM[form.status] ?? form.status} />
                      <Link
                        href={`/studio/data/ekspor/${form.id}`}
                        className="sb-btn h-8 px-2.5 text-[11.5px]"
                        title="Ekspor jawaban (CSV)"
                      >
                        <Download size={12} /> Ekspor
                      </Link>
                      <Link href={`/app/bidang/${form.field_key}/formulir`} className="sb-btn h-8 px-2.5 text-[11.5px]">
                        <FolderOpen size={12} /> Kelola
                      </Link>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {versiDaftar.map((versi) => (
                      <span
                        key={versi.id}
                        className="rounded-full border border-line bg-paper2 px-2.5 py-0.5 text-[11px] text-ink2"
                      >
                        Versi {versi.version_no} · {versi.status === "published" ? `Terbit ${versi.published_at}` : "Draf"} · {versi.schema_fields.length} isian
                      </span>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink3">
                    {ringkasSkema(versiTerbit ?? versiDaftar[versiDaftar.length - 1])}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {fieldBolehBuat.length ? (
        <Card>
          <CardHeader
            title="Buat formulir baru"
            subtitle={`Untuk bidang yang Anda kelola (${fieldBolehBuat.length} bidang)`}
          />
          <form action={buatFormulirBidang} className="space-y-2">
            <select
              name="field_key"
              required
              className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
            >
              {fieldBolehBuat.map((field) => (
                <option key={field.slug} value={field.slug}>{field.name}</option>
              ))}
            </select>
            <input
              name="title"
              required
              minLength={3}
              maxLength={160}
              placeholder="Nama formulir"
              className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
            />
            <textarea
              name="description"
              rows={2}
              maxLength={1000}
              placeholder="Keterangan singkat"
              className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3"
            />
            <button type="submit" className="sb-btn sb-btn-primary">
              <FilePlus2 size={14} /> Buat formulir
            </button>
          </form>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Pengelolaan skema" subtitle="Akses pembuatan dan perubahan skema" />
          <p className="px-4 pb-4 text-[12px] text-ink3">
            Pembuatan formulir dan perubahan skema dilakukan oleh koordinator bidang pada seksi
            Formulir &amp; Pendataan masing-masing bidang.
          </p>
        </Card>
      )}
    </div>
  );
}
