import { Notice, PageHeader } from "@/components/ui";
import type { Metadata } from "next";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { SuratClient, type LetterDisposition, type SecretariatLetter } from "./surat-client";

export const metadata: Metadata = { title: "Surat Masuk & Keluar" };

export default async function SuratPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const identity = await requireIdentity("secretariat:read");
  const { result } = await searchParams;
  let rows: SecretariatLetter[];
  const dispositions: Record<string, LetterDisposition[]> = {};
  try {
  const sql = getV9Sql();
  const query = await sql`
    SELECT
      letter.id::text AS id,
      letter.reference_no,
      letter.updated_at::text AS version,
      letter.direction,
      letter.number,
      letter.subject,
      letter.counterpart,
      letter.letter_date::text AS date,
      letter.status,
      letter.assignee_label AS assignee,
      generated_document.id::text AS document_id
    FROM v9.secretariat_letters AS letter
    LEFT JOIN LATERAL (
      SELECT document.id
      FROM v9.secretariat_documents AS document
      WHERE document.organization_id = letter.organization_id
        AND document.source_letter_id = letter.id
        AND document.status <> 'arsip'
      ORDER BY document.created_at DESC
      LIMIT 1
    ) AS generated_document ON true
    WHERE letter.organization_id = ${identity.organizationId}
    ORDER BY letter.letter_date DESC, letter.created_at DESC
    LIMIT 500
  `;
  rows = rowsFromResult<SecretariatLetter>(query);
  const dispositionQuery = await sql`
    SELECT
      disposition.id::text AS id,
      disposition.letter_id::text AS letter_id,
      disposition.disposition_no,
      disposition.assigned_label,
      disposition.instruction,
      disposition.due_date::text AS due_date,
      disposition.status,
      disposition.notes,
      pembuat.email AS disposed_by_label,
      disposition.disposed_at::text AS disposed_at,
      penyelesai.email AS completed_by_label,
      disposition.completed_at::text AS completed_at
    FROM v9.secretariat_letter_dispositions AS disposition
    LEFT JOIN v9.user_accounts AS pembuat ON pembuat.id = disposition.disposed_by
    LEFT JOIN v9.user_accounts AS penyelesai ON penyelesai.id = disposition.completed_by
    WHERE disposition.organization_id = ${identity.organizationId}
    ORDER BY disposition.letter_id, disposition.disposition_no
  `;
  for (const item of rowsFromResult<LetterDisposition>(dispositionQuery)) {
    (dispositions[item.letter_id] ??= []).push(item);
  }
  } catch {
    console.warn("[secretariat-letter] Register unavailable");
    return <div className="pb-10"><PageHeader eyebrow="Sekretariat" title="Register surat tidak dapat dimuat" description="Tidak menampilkan data kosong seolah-olah belum ada surat." /><Notice tone="danger" title="Koneksi register gagal">Tidak ada perubahan yang disimpan. <a href="/app/sekretariat/surat" className="underline">Muat ulang register</a> sebelum melanjutkan.</Notice></div>;
  }

  return (
    <SuratClient
      initialRows={rows}
      dispositions={dispositions}
      actorName={identity.name}
      result={result}
      canWrite={can(identity, "secretariat:letters:write")}
      canGenerateDocuments={can(identity, "secretariat:documents:write")}
    />
  );
}
