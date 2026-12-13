import { ClipboardList, FilePlus2, Send } from "lucide-react";
import { Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";
import type { FieldDef } from "@/config/fields";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  buatFormulirBidang, kirimJawabanFormulir, simpanSkemaFormulir,
  terbitkanVersiFormulir, ubahStatusFormulir,
} from "@/app/actions/field-forms";
import { FieldFormBuilder, type SkemaItem } from "@/components/field-form-builder";

interface FormRow {
  id: string;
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
  schema_fields: SkemaItem[];
  published_at: string | null;
}

interface SubmissionRow {
  form_id: string;
  version_id: string;
  answers: Record<string, unknown>;
  respondent_name: string | null;
  created_at: string;
}

const STATUS_FORM: Record<string, string> = {
  draft: "Draf",
  active: "Aktif",
  closed: "Ditutup",
};

function labelIsian(item: SkemaItem, nilai: unknown): string {
  if (item.type === "centang") return nilai ? "Ya" : "Tidak";
  return String(nilai ?? "—");
}

/**
 * Seksi "Formulir & Pendataan" — Pembuat Formulir generik + versi skema.
 *
 * Formulir dimiliki bidang dengan skema ber-Versi: perubahan skema dicatat
 * sebagai versi baru, versi terbit tidak dapat diubah, dan setiap jawaban
 * responden dirujuk ke versi skema yang berlaku saat diisi.
 */
export async function FieldFormsSection({ field, result }: { field: FieldDef; result?: string }) {
  const identity = await requireIdentity("field:" + field.slug + ":read");
  const canManage = can(identity, `field:${field.slug}:forms:write`);
  const sql = getV9Sql();

  const notices: Record<string, string> = {
    created: "Formulir dibuat sebagai draf. Susun skemanya lalu terbitkan versi pertama.",
    "schema-saved": "Skema formulir tersimpan.",
    published: "Versi skema diterbitkan. Versi ini sudah terkunci dan tidak dapat diubah.",
    "status-changed": "Status formulir diperbarui.",
    submitted: "Jawaban Anda tercatat pada formulir ini.",
    forbidden: "Anda tidak memiliki izin mengelola formulir bidang ini.",
    invalid: "Data tidak valid. Periksa kembali formulir.",
    "not-found": "Formulir atau versi terbitnya tidak ditemukan.",
    stale: "Data sudah berubah atau belum siap. Muat ulang halaman.",
  };

  const formRows = rowsFromResult<FormRow>(await sql`
    SELECT id, title, description, status, to_char(created_at, 'YYYY-MM-DD') AS created_at
    FROM v9.field_forms
    WHERE organization_id = ${identity.organizationId} AND field_key = ${field.slug}
    ORDER BY created_at DESC, id
  `);
  const versionRows = rowsFromResult<VersionRow>(await sql`
    SELECT versions.id, versions.form_id, versions.version_no, versions.status,
      versions.schema_fields, to_char(versions.published_at, 'YYYY-MM-DD') AS published_at
    FROM v9.field_form_versions AS versions
    INNER JOIN v9.field_forms AS forms
      ON forms.id = versions.form_id
      AND forms.organization_id = versions.organization_id
      AND forms.field_key = ${field.slug}
    ORDER BY versions.form_id, versions.version_no
  `);
  const submissionRows = rowsFromResult<SubmissionRow>(await sql`
    SELECT subs.form_id, subs.version_id, subs.answers, subs.respondent_name,
      to_char(subs.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
    FROM v9.field_form_submissions AS subs
    INNER JOIN v9.field_forms AS forms
      ON forms.id = subs.form_id
      AND forms.organization_id = subs.organization_id
      AND forms.field_key = ${field.slug}
    ORDER BY subs.created_at DESC
    LIMIT 60
  `);

  const versiPerForm = new Map<string, VersionRow[]>();
  for (const versi of versionRows) {
    const daftar = versiPerForm.get(versi.form_id) ?? [];
    daftar.push(versi);
    versiPerForm.set(versi.form_id, daftar);
  }
  const jawabanPerForm = new Map<string, SubmissionRow[]>();
  for (const jawaban of submissionRows) {
    const daftar = jawabanPerForm.get(jawaban.form_id) ?? [];
    daftar.push(jawaban);
    jawabanPerForm.set(jawaban.form_id, daftar);
  }

  return (
    <div>
      {result && notices[result] ? (
        <div role="status" className="mb-4 rounded-[10px] border border-line bg-paper px-4 py-3 text-[12.5px] text-ink2">
          {notices[result]}
        </div>
      ) : null}

      {formRows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList size={20} />}
            title="Belum ada formulir"
            body={canManage
              ? "Buat formulir pendataan untuk bidang ini, susun skemanya, lalu terbitkan untuk diisi anggota."
              : "Belum ada formulir pendataan yang dibuat untuk bidang ini."}
          />
          {canManage ? (
            <form action={buatFormulirBidang} className="mt-3 space-y-2 rounded-xl border border-line bg-paper p-3">
              <input type="hidden" name="field_key" value={field.slug} />
              <input
                name="title"
                required
                minLength={3}
                maxLength={160}
                placeholder="Nama formulir (mis. Pendataan anggota aktif)"
                className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
              />
              <textarea
                name="description"
                rows={2}
                maxLength={1000}
                placeholder="Keterangan singkat formulir"
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3"
              />
              <button type="submit" className="sb-btn sb-btn-primary">
                <FilePlus2 size={14} /> Buat formulir
              </button>
            </form>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-4">
          {formRows.map((form) => {
            const versiDaftar = versiPerForm.get(form.id) ?? [];
            const versiTerbit = [...versiDaftar].reverse().find((v) => v.status === "published") ?? null;
            const versiDraf = [...versiDaftar].reverse().find((v) => v.status === "draft") ?? null;
            const versiTerbaru = versiDaftar[versiDaftar.length - 1] ?? null;
            const skemaAktif = versiTerbit?.schema_fields ?? [];
            const jawabanDaftar = jawabanPerForm.get(form.id) ?? [];
            return (
              <Card key={form.id}>
                <CardHeader
                  title={form.title}
                  subtitle={form.description || `Dibuat ${form.created_at}`}
                  action={<StatusBadge status={STATUS_FORM[form.status] ?? form.status} />}
                />
                <div className="flex flex-wrap gap-2">
                  {versiDaftar.map((versi) => (
                    <span
                      key={versi.id}
                      className="rounded-full border border-line bg-paper2 px-3 py-1 text-[11.5px] text-ink2"
                    >
                      Versi {versi.version_no} · {versi.status === "published" ? `Terbit ${versi.published_at}` : "Draf"} · {versi.schema_fields.length} isian
                    </span>
                  ))}
                </div>

                {canManage ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {form.status !== "active" && versiDaftar.some((v) => v.status === "published") ? (
                      <form action={ubahStatusFormulir}>
                        <input type="hidden" name="field_key" value={field.slug} />
                        <input type="hidden" name="form_id" value={form.id} />
                        <input type="hidden" name="status" value="active" />
                        <button type="submit" className="sb-btn h-9 px-3 text-[12px]">Aktifkan</button>
                      </form>
                    ) : null}
                    {form.status === "active" ? (
                      <form action={ubahStatusFormulir}>
                        <input type="hidden" name="field_key" value={field.slug} />
                        <input type="hidden" name="form_id" value={form.id} />
                        <input type="hidden" name="status" value="closed" />
                        <button type="submit" className="sb-btn h-9 px-3 text-[12px]">Tutup</button>
                      </form>
                    ) : null}
                    {versiDraf === null && versiTerbit ? (
                      <form action={simpanSkemaFormulir}>
                        <input type="hidden" name="field_key" value={field.slug} />
                        <input type="hidden" name="form_id" value={form.id} />
                        <input type="hidden" name="skema" value={JSON.stringify(versiTerbit.schema_fields)} />
                        <button type="submit" className="sb-btn h-9 px-3 text-[12px]">
                          Buat versi baru dari skema ini
                        </button>
                      </form>
                    ) : null}
                    {versiDraf ? (
                      <form action={terbitkanVersiFormulir}>
                        <input type="hidden" name="field_key" value={field.slug} />
                        <input type="hidden" name="form_id" value={form.id} />
                        <button type="submit" className="sb-btn sb-btn-primary h-9 px-3 text-[12px]">
                          Terbitkan Versi {versiDraf.version_no}
                        </button>
                      </form>
                    ) : null}
                  </div>
                ) : null}

                {canManage && versiDraf ? (
                  <FieldFormBuilder
                    fieldKey={field.slug}
                    formId={form.id}
                    initialSchema={versiDraf.schema_fields}
                    draftVersionNo={versiDraf.version_no}
                  />
                ) : null}

                {form.status === "active" && versiTerbit ? (
                  <form
                    action={kirimJawabanFormulir}
                    className="mt-4 rounded-xl border border-line bg-paper2 p-3"
                  >
                    <input type="hidden" name="field_key" value={field.slug} />
                    <input type="hidden" name="form_id" value={form.id} />
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-ink1">
                      <Send size={14} /> Isi formulir (skema Versi {versiTerbit.version_no})
                    </p>
                    <div className="mt-3 space-y-3">
                      {skemaAktif.map((item) => (
                        <div key={item.key}>
                          <label className="mb-1 block text-[12px] text-ink2">
                            {item.label}
                            {item.required ? <span className="text-red-600"> *</span> : null}
                          </label>
                          {item.type === "textarea" ? (
                            <textarea
                              name={`jawaban_${item.key}`}
                              required={item.required}
                              rows={3}
                              className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3"
                            />
                          ) : item.type === "pilihan" ? (
                            <select
                              name={`jawaban_${item.key}`}
                              required={item.required}
                              className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
                            >
                              <option value="">— Pilih —</option>
                              {item.options.map((pilihan) => (
                                <option key={pilihan} value={pilihan}>{pilihan}</option>
                              ))}
                            </select>
                          ) : item.type === "centang" ? (
                            <label className="flex h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1">
                              <input type="checkbox" name={`jawaban_${item.key}`} value="ya" required={item.required} />
                              Ya
                            </label>
                          ) : (
                            <input
                              name={`jawaban_${item.key}`}
                              required={item.required}
                              type={item.type === "number" ? "text" : item.type}
                              inputMode={item.type === "number" ? "decimal" : undefined}
                              placeholder={item.type === "number" ? "Angka" : item.type === "date" ? "" : undefined}
                              className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3">
                      <button type="submit" className="sb-btn sb-btn-primary">
                        <Send size={14} /> Kirim jawaban
                      </button>
                    </div>
                  </form>
                ) : null}

                <div className="mt-4">
                  <CardHeader
                    title="Riwayat jawaban"
                    subtitle={jawabanDaftar.length
                      ? `${jawabanDaftar.length} jawaban terakhir tercatat dengan label versi skemanya`
                      : "Setiap jawaban dilabeli versi skema yang berlaku saat diisi"}
                  />
                  {jawabanDaftar.length ? (
                    <div className="space-y-2">
                      {jawabanDaftar.map((jawaban, index) => {
                        const versiJawaban = versiDaftar.find((v) => v.id === jawaban.version_id);
                        const skemaJawaban = versiJawaban?.schema_fields ?? [];
                        return (
                          <div key={index} className="rounded-lg border border-line bg-paper2 p-3">
                            <p className="text-[12px] text-ink3">
                              {jawaban.respondent_name ?? "Responden tercatat"} · Versi {versiJawaban?.version_no ?? "?"} · {jawaban.created_at}
                            </p>
                            <div className="mt-1 space-y-0.5">
                              {skemaJawaban.map((item) => (
                                item.key in jawaban.answers ? (
                                  <p key={item.key} className="text-[12.5px] text-ink2">
                                    <span className="text-ink3">{item.label}: </span>
                                    {labelIsian(item, jawaban.answers[item.key])}
                                  </p>
                                ) : null
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<ClipboardList size={20} />}
                      title="Belum ada jawaban"
                      body="Jawaban responden akan tampil di sini beserta label versi skemanya."
                    />
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {canManage && formRows.length ? (
        <Card className="mt-4">
          <CardHeader title="Buat formulir baru" subtitle="Formulir lain untuk bidang ini" />
          <form action={buatFormulirBidang} className="space-y-2">
            <input type="hidden" name="field_key" value={field.slug} />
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
      ) : null}

    </div>
  );
}
