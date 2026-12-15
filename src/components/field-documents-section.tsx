import Link from "next/link";
import { ArrowRight, FileText, Link2, Unlink } from "lucide-react";
import { Card, CardHeader, EmptyState, Notice } from "@/components/ui";
import type { FieldDef } from "@/config/fields";
import { formatDateID } from "@/lib/format";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { lepasTautanDokumenBidang, tautkanDokumenBidang } from "@/app/actions/field-documents";

interface DokumenRingkas {
  id: string;
  number: string | null;
  title: string;
  category: string;
  document_date: string | null;
  status: string;
  visibility: string;
  ada_cetak?: boolean;
}

interface TautanDokumenRow extends DokumenRingkas {
  link_id: string;
  note: string;
  linked_by: string | null;
  created_at: string | null;
}

interface SumberDokumenRow extends DokumenRingkas {
  sumber: string;
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Draf",
  final: "Final",
  arsip: "Diarsipkan",
};

function statusTone(status: string): string {
  if (status === "final") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "revision") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-line bg-paper text-muted";
}

function BarisDokumen({ dokumen, sumber }: { dokumen: DokumenRingkas; sumber?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
      <div className="min-w-0">
        <div className="text-[12.5px] font-semibold text-ink">{dokumen.title}</div>
        <div className="mt-0.5 text-[11px] text-muted">
          {dokumen.number ? `Nomor ${dokumen.number} · ` : ""}
          {dokumen.category}
          {dokumen.document_date ? ` · ${formatDateID(dokumen.document_date)}` : ""}
          {sumber ? ` · ${sumber}` : ""}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusTone(dokumen.status)}`}>
          {STATUS_LABEL[dokumen.status] ?? dokumen.status}
        </span>
        {dokumen.ada_cetak ? (
          <Link
            href={`/app/sekretariat/dokumen/${dokumen.id}/cetak`}
            className="text-[11px] font-semibold text-primary-700 hover:underline"
          >
            Buka
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Seksi "Dokumen & Bukti" — relasi dokumen bidang.
 *
 * Dua daftar terstruktur: dokumen yang bersumber dari program/kegiatan bidang
 * (source_field_*), dan tautan eksplisit v9.field_document_links. Tidak ada
 * daftar global atau penyaringan teks pemilik — kontrak "Pemisahan akses".
 */
export async function FieldDocumentsSection({ field, result }: { field: FieldDef; result?: string }) {
  const identity = await requireIdentity("field:" + field.slug + ":read");
  const canReadSecretariat = can(identity, "secretariat:read");
  const canLink =
    can(identity, `field:${field.slug}:documents:write`) || can(identity, "documents:link");
  const sql = getV9Sql();

  const notices: Record<string, string> = {
    linked: "Dokumen ditautkan ke bidang ini melalui relasi izin eksplisit.",
    unlinked: "Tautan dokumen dilepas. Dokumen tidak lagi dibagikan ke bidang ini.",
    duplicate: "Dokumen tersebut sudah ditautkan ke bidang ini.",
    stale: "Tautan sudah berubah atau tidak ditemukan. Muat ulang daftar.",
    invalid: "Data tautan tidak valid. Periksa kembali formulir.",
    "doc-not-found": "Dokumen tidak ditemukan, sudah diarsipkan, atau bukan milik organisasi ini.",
  };

  let sumberRows: SumberDokumenRow[] = [];
  let linkRows: TautanDokumenRow[] = [];
  let kandidat: DokumenRingkas[] = [];
  let dataTersedia = true;
  try {
    const [sumberResult, linkResult, kandidatResult] = await Promise.all([
      sql`
        SELECT document.id::text AS id, document.number, document.title, document.category,
          to_char(document.document_date, 'YYYY-MM-DD') AS document_date,
          document.status, document.visibility,
          EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS gen WHERE gen.document_id = document.id) AS ada_cetak,
          CASE
            WHEN document.source_field_activity_id IS NOT NULL THEN activity.title
            WHEN document.source_field_program_id IS NOT NULL THEN program.title
            ELSE 'Bidang ini'
          END AS sumber
        FROM v9.secretariat_documents AS document
        LEFT JOIN v9.field_activities AS activity
          ON activity.id = document.source_field_activity_id
        LEFT JOIN v9.field_programs AS program
          ON program.id = document.source_field_program_id
        WHERE document.organization_id = ${identity.organizationId}
          AND document.status <> 'arsip'
          AND (
            document.source_field_key = ${field.slug}
            OR activity.field_key = ${field.slug}
            OR program.field_key = ${field.slug}
          )
        ORDER BY document.document_date DESC NULLS LAST, document.created_at DESC
        LIMIT 50
      `,
      sql`
        SELECT link.id::text AS link_id, link.note,
          to_char(link.created_at, 'YYYY-MM-DD') AS created_at,
          COALESCE(kepribadian.full_name, pembuat.email) AS linked_by,
          document.id::text AS id, document.number, document.title, document.category,
          to_char(document.document_date, 'YYYY-MM-DD') AS document_date,
          document.status, document.visibility,
          EXISTS (SELECT 1 FROM v9.secretariat_document_generations AS gen WHERE gen.document_id = document.id) AS ada_cetak
        FROM v9.field_document_links AS link
        INNER JOIN v9.secretariat_documents AS document ON document.id = link.document_id
        LEFT JOIN v9.user_accounts AS pembuat ON pembuat.id = link.created_by
        LEFT JOIN v9.people AS kepribadian ON kepribadian.id = pembuat.person_id
        WHERE link.organization_id = ${identity.organizationId}
          AND link.field_key = ${field.slug}
          AND document.status <> 'arsip'
        ORDER BY link.created_at DESC
        LIMIT 50
      `,
      canLink
        ? sql`
            SELECT document.id::text AS id, document.number, document.title, document.category,
              to_char(document.document_date, 'YYYY-MM-DD') AS document_date,
              document.status, document.visibility
            FROM v9.secretariat_documents AS document
            WHERE document.organization_id = ${identity.organizationId}
              AND document.status <> 'arsip'
              AND NOT EXISTS (
                SELECT 1 FROM v9.field_document_links AS link
                WHERE link.document_id = document.id AND link.field_key = ${field.slug}
              )
            ORDER BY document.updated_at DESC
            LIMIT 30
          `
        : Promise.resolve(null),
    ]);
    sumberRows = rowsFromResult<SumberDokumenRow>(sumberResult);
    linkRows = rowsFromResult<TautanDokumenRow>(linkResult);
    if (kandidatResult) kandidat = rowsFromResult<DokumenRingkas>(kandidatResult);
  } catch {
    dataTersedia = false;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {result && notices[result] ? (
        <div role="status" className="rounded-[10px] border border-line bg-paper px-4 py-3 text-[12.5px] text-ink2 lg:col-span-2">
          {notices[result]}
        </div>
      ) : null}

      {!dataTersedia ? (
        <div className="lg:col-span-2">
          <Notice tone="warning" title="Relasi dokumen belum tersedia">
            Data relasi dokumen belum dapat dibaca saat ini. Periksa kembali setelah basis data
            organisasi selesai dipasang.
          </Notice>
        </div>
      ) : (
        <>
          <Card>
            <CardHeader title="Dokumen dari kegiatan bidang ini" action={<FileText size={16} className="text-muted2" />} />
            {sumberRows.length ? (
              <div className="divide-y divide-line">
                {sumberRows.map((row) => (
                  <BarisDokumen key={row.id} dokumen={row} sumber={`Sumber: ${row.sumber}`} />
                ))}
              </div>
            ) : (
              <div className="px-4 py-6">
                <EmptyState
                  title="Belum ada dokumen dari kegiatan ini"
                  body="Laporan atau dokumen yang dibuat dari program dan kegiatan bidang akan tercatat otomatis di sini."
                />
              </div>
            )}
            {canReadSecretariat ? (
              <div className="border-t border-line px-4 py-3">
                <Link href="/app/sekretariat/dokumen" className="flex items-center justify-between text-[11.5px] font-semibold text-primary-700">
                  Buka arsip Sekretariat <ArrowRight size={13} />
                </Link>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Dokumen yang ditautkan" action={<Link2 size={16} className="text-muted2" />} />
            {linkRows.length ? (
              <div className="divide-y divide-line">
                {linkRows.map((row) => (
                  <div key={row.link_id}>
                    <BarisDokumen dokumen={row} />
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3">
                      <div className="text-[10.5px] text-muted">
                        Ditautkan {row.created_at ? formatDateID(row.created_at) : ""}
                        {row.linked_by ? ` oleh ${row.linked_by}` : ""}
                        {row.note ? ` · ${row.note}` : ""}
                      </div>
                      {canLink ? (
                        <form action={lepasTautanDokumenBidang}>
                          <input type="hidden" name="field_slug" value={field.slug} />
                          <input type="hidden" name="link_id" value={row.link_id} />
                          <button type="submit" className="flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline">
                            <Unlink size={12} /> Hapus tautan
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-4 py-6">
                <EmptyState
                  title="Belum ada dokumen yang ditautkan"
                  body="Tautkan SK, perjanjian, sertifikat, atau dokumen pendukung agar anggota bidang dapat membukanya dari halaman ini."
                />
              </div>
            )}
            <div className="border-t border-line px-4 py-3 text-[10.5px] leading-relaxed text-muted">
              Dokumen terbatas hanya dibagikan melalui relasi izin yang eksplisit. Setiap tautan dan
              hapus tautan tercatat dalam riwayat audit.
            </div>
          </Card>

          {canLink ? (
            <Card>
              <CardHeader title="Tautkan dokumen ke bidang ini" subtitle="Pilih dokumen organisasi yang menjadi dasar atau bukti kerja bidang." />
              {kandidat.length ? (
                <form action={tautkanDokumenBidang}>
                  <input type="hidden" name="field_slug" value={field.slug} />
                  <div className="divide-y divide-line">
                    {kandidat.map((row) => (
                      <label key={row.id} className="flex cursor-pointer items-start gap-3 px-4 py-2.5 hover:bg-paper">
                        <input type="radio" name="document_id" value={row.id} required className="mt-1 accent-[var(--sb-primary)]" />
                        <span className="min-w-0">
                          <span className="block text-[12px] font-semibold text-ink">{row.title}</span>
                          <span className="mt-0.5 block text-[10.5px] text-muted">
                            {row.number ? `Nomor ${row.number} · ` : ""}
                            {row.category}
                            {row.document_date ? ` · ${formatDateID(row.document_date)}` : ""}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="border-t border-line px-4 py-3">
                    <label className="block text-[10.5px] font-semibold uppercase tracking-wide text-muted" htmlFor="field-doc-note">
                      Catatan tautan (opsional)
                    </label>
                    <input
                      id="field-doc-note"
                      name="note"
                      maxLength={500}
                      placeholder="Misalnya: dasar pelaksanaan kegiatan 2026"
                      className="mt-1 w-full rounded-[10px] border border-line bg-white px-3 py-2 text-[12.5px] text-ink"
                    />
                    <button type="submit" className="mt-3 flex w-full items-center justify-center gap-2 rounded-[10px] bg-ink px-4 py-2.5 text-[12.5px] font-semibold text-white hover:opacity-90">
                      <Link2 size={14} /> Tautkan dokumen
                    </button>
                  </div>
                </form>
              ) : (
                <div className="px-4 py-6">
                  <EmptyState
                    title="Semua dokumen sudah ditautkan"
                    body="Tidak ada dokumen aktif lain yang dapat ditautkan ke bidang ini."
                  />
                </div>
              )}
            </Card>
          ) : (
            <Notice tone="info" title="Pemisahan akses">
              Menautkan dokumen hanya dapat dilakukan oleh koordinator bidang atau pengurus yang
              memegang kewenangan dokumen. Ajukan kebutuhan dokumen kepada pengurus bidang Anda.
            </Notice>
          )}
        </>
      )}
    </div>
  );
}
