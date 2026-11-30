"use server";

import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { requireIdentity } from '@/lib/session';
import { documentVerificationUrl } from '@/lib/document-endorsements';

export async function endorseSecretariatDocument(form: FormData): Promise<void> {
  const identity = await requireIdentity('secretariat:documents:write');
  const id = String(form.get('document_id') ?? '');
  const generationId = String(form.get('generation_id') ?? '');
  const version = String(form.get('version') ?? '');
  const kind = String(form.get('letter_kind') ?? 'strategic');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(id) || !uuid.test(generationId) || !['routine', 'strategic'].includes(kind) ||
      !version || version.length > 64 || !Number.isFinite(Date.parse(version)) || form.get('confirm') !== 'yes') {
    redirect('/app/sekretariat/dokumen?result=invalid');
  }
  // Broad administrator permissions never confer the authority to sign as an officer.
  if (!['chair', 'secretary'].includes(identity.roleKey)) redirect('/app/sekretariat/dokumen?result=signing-denied');
  const token = randomBytes(32).toString('hex');
  let signed = false;
  try {
    documentVerificationUrl(token); // Fail before persisting if the verification origin is misconfigured.
    const sql = getV9Sql();
    const result = await sql`
      WITH locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        WHERE document.id = ${id}::uuid AND document.organization_id = ${identity.organizationId}
          AND document.updated_at = ${version}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik'
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND NULLIF(btrim(document.number), '') IS NOT NULL
        FOR UPDATE
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no, generation.content_sha256
        FROM locked
        JOIN LATERAL (
          SELECT id, template_code, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1
        ) AS generation ON true
        WHERE generation.id = ${generationId}::uuid
          AND (${kind} = 'strategic' OR generation.template_code IN ('TPL-UND','TPL-KEL'))
          AND (${identity.roleKey} = 'chair' OR (
            ${identity.roleKey} = 'secretary' AND ${kind} = 'routine' AND generation.template_code IN ('TPL-UND','TPL-KEL')
          ))
      ), approved AS (
        UPDATE v9.secretariat_documents AS document
        SET status = 'final', finalized_by = ${identity.userId}, finalized_at = clock_timestamp(),
          updated_by = ${identity.userId}, updated_at = clock_timestamp()
        FROM eligible
        WHERE document.id = eligible.id
        RETURNING document.*
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT approved.organization_id, approved.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${token}, ${identity.userId}, ${identity.name}, ${identity.roleKey}, ${kind}, approved.finalized_at,
          jsonb_build_object('number', approved.number, 'title', approved.title, 'document_date', approved.document_date,
            'visibility', approved.visibility, 'reference_no', approved.reference_no)
        FROM approved JOIN eligible ON eligible.id = approved.id
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${identity.userId}, 'secretariat_document.endorsed', 'secretariat_document', document_id::text,
          jsonb_build_object('endorsement_id', id, 'revision_no', revision_no, 'content_sha256', content_sha256,
            'signer_role', signer_role, 'letter_kind', letter_kind)
        FROM receipt RETURNING id
      ) SELECT receipt.id FROM receipt INNER JOIN audit ON true
    `;
    signed = rowsFromResult(result).length === 1;
  } catch {
    console.error('[document-endorsements] Endorsement failed');
    redirect('/app/sekretariat/dokumen?result=signing-error');
  }
  if (!signed) redirect('/app/sekretariat/dokumen?result=signing-blocked');
  revalidatePath('/app/sekretariat/dokumen');
  revalidatePath(`/app/sekretariat/dokumen/${id}/cetak`);
  revalidatePath('/dokumen');
  redirect(`/app/sekretariat/dokumen/${id}/cetak?result=endorsed`);
}
