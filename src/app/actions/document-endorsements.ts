'use server';

import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { requireIdentity } from '@/lib/session';
import { getActiveSigningRoles, documentVerificationUrl } from '@/lib/document-endorsements';
import {
  canSignDocument,
  isDocumentSignStage,
  SIGN_STAGE_LABELS,
  SIGN_STAGE_ROLE,
  type DocumentSignStage,
} from '@/lib/document-endorsement-policy';

/**
 * Tanda tangan digital dua tahap (pesan 8):
 *   tahap "penyusun"         → Sekretaris (peran 'secretary') menandatangani draf;
 *   tahap "penanggung_jawab" → Ketua (peran 'chair') mengesahkan, menutup rantai,
 *                              dan menerbitkan QR verifikasi.
 * Nama pejabat pada dokumen diisi otomatis dari akun yang perannya diatur di
 * Struktur organisasi → Peran akun. Izin administratif yang luas tidak pernah
 * memberi wewenang menandatangani sebagai pejabat.
 */
export async function endorseSecretariatDocument(form: FormData): Promise<void> {
  const identity = await requireIdentity('secretariat:documents:write');
  const id = String(form.get('document_id') ?? '');
  const generationId = String(form.get('generation_id') ?? '');
  const version = String(form.get('version') ?? '');
  const kind = String(form.get('letter_kind') ?? 'strategic');
  const stageEntry = form.get('stage');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(id) || !uuid.test(generationId) || !['routine', 'strategic'].includes(kind) ||
      !version || version.length > 64 || !Number.isFinite(Date.parse(version)) || form.get('confirm') !== 'yes' ||
      !isDocumentSignStage(stageEntry)) {
    redirect('/app/sekretariat/dokumen?result=invalid');
  }
  const stage: DocumentSignStage = stageEntry;
  const signerRole = SIGN_STAGE_ROLE[stage];

  // Wewenang menandatangani hanya dari penugasan peran aktif pada akun
  // (Struktur organisasi → Peran akun), bukan dari izin administratif.
  const activeRoles = await getActiveSigningRoles(identity.organizationId, identity.userId);
  if (!canSignDocument(stage, activeRoles)) redirect('/app/sekretariat/dokumen?result=signing-denied');

  const token = randomBytes(32).toString('hex');
  let signed = false;
  try {
    documentVerificationUrl(token); // Fail before persisting if the verification origin is misconfigured.
    const sql = getV9Sql();
    const result = stage === 'penyusun' ? await sql`
      WITH locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        WHERE document.id = ${id}::uuid AND document.organization_id = ${identity.organizationId}
          AND document.updated_at = ${version}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik'
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${identity.userId} AND role_key = 'secretary' AND is_active
            AND valid_from <= now() AND (valid_until IS NULL OR valid_until > now()))
        FOR UPDATE
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no, generation.content_sha256
        FROM locked
        JOIN LATERAL (
          SELECT id, template_code, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1
        ) AS generation ON true
        WHERE generation.id = ${generationId}::uuid
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
            WHERE prior.document_id = locked.id AND prior.generation_id = generation.id
              AND prior.signer_role = 'secretary')
      ), receipt AS (
        INSERT INTO v9.secretariat_document_endorsements
          (organization_id, document_id, generation_id, revision_no, content_sha256, verification_token,
            signer_user_id, signer_name, signer_role, letter_kind, signed_at, document_snapshot)
        SELECT locked.organization_id, locked.id, eligible.generation_id, eligible.revision_no,
          eligible.content_sha256, ${token}, ${identity.userId}, ${identity.name}, 'secretary', ${kind},
          clock_timestamp(),
          jsonb_build_object('number', locked.number, 'title', locked.title, 'document_date', locked.document_date,
            'visibility', locked.visibility, 'reference_no', locked.reference_no)
        FROM eligible JOIN locked ON locked.id = eligible.id
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${identity.userId}, 'secretariat_document.compiled', 'secretariat_document', document_id::text,
          jsonb_build_object('endorsement_id', id, 'revision_no', revision_no, 'content_sha256', content_sha256,
            'signer_role', signer_role, 'letter_kind', letter_kind, 'stage', 'penyusun')
        FROM receipt RETURNING id
      ) SELECT receipt.id FROM receipt INNER JOIN audit ON true
    ` : await sql`
      WITH locked AS MATERIALIZED (
        SELECT document.* FROM v9.secretariat_documents AS document
        WHERE document.id = ${id}::uuid AND document.organization_id = ${identity.organizationId}
          AND document.updated_at = ${version}::timestamptz AND document.status = 'draft'
          AND document.visibility <> 'publik'
          AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = document.organization_id AND status = 'active')
          AND NULLIF(btrim(document.number), '') IS NOT NULL
          AND EXISTS (SELECT 1 FROM v9.role_assignments WHERE organization_id = document.organization_id
            AND user_id = ${identity.userId} AND role_key = 'chair' AND is_active
            AND valid_from <= now() AND (valid_until IS NULL OR valid_until > now()))
        FOR UPDATE
      ), eligible AS MATERIALIZED (
        SELECT locked.id, generation.id AS generation_id, generation.revision_no, generation.content_sha256
        FROM locked
        JOIN LATERAL (
          SELECT id, template_code, revision_no, content_sha256 FROM v9.secretariat_document_generations
          WHERE document_id = locked.id ORDER BY revision_no DESC LIMIT 1
        ) AS generation ON true
        WHERE generation.id = ${generationId}::uuid
          AND EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS compiler
            WHERE compiler.document_id = locked.id AND compiler.generation_id = generation.id
              AND compiler.signer_role = 'secretary')
          AND NOT EXISTS (SELECT 1 FROM v9.secretariat_document_endorsements AS prior
            WHERE prior.document_id = locked.id AND prior.generation_id = generation.id
              AND prior.signer_role = 'chair')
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
          eligible.content_sha256, ${token}, ${identity.userId}, ${identity.name}, 'chair', ${kind}, approved.finalized_at,
          jsonb_build_object('number', approved.number, 'title', approved.title, 'document_date', approved.document_date,
            'visibility', approved.visibility, 'reference_no', approved.reference_no)
        FROM approved JOIN eligible ON eligible.id = approved.id
        RETURNING *
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT organization_id, ${identity.userId}, 'secretariat_document.endorsed', 'secretariat_document', document_id::text,
          jsonb_build_object('endorsement_id', id, 'revision_no', revision_no, 'content_sha256', content_sha256,
            'signer_role', signer_role, 'letter_kind', letter_kind, 'stage', 'penanggung_jawab')
        FROM receipt RETURNING id
      ) SELECT receipt.id FROM receipt INNER JOIN audit ON true
    `;
    signed = rowsFromResult(result).length === 1;
  } catch {
    console.error(`[document-endorsements] ${SIGN_STAGE_LABELS[stage]} signing failed`);
    redirect('/app/sekretariat/dokumen?result=signing-error');
  }
  if (!signed) redirect('/app/sekretariat/dokumen?result=signing-blocked');
  revalidatePath('/app/sekretariat/dokumen');
  revalidatePath(`/app/sekretariat/dokumen/${id}/cetak`);
  revalidatePath('/dokumen');
  redirect(`/app/sekretariat/dokumen/${id}/cetak?result=${stage === 'penyusun' ? 'signed-compiler' : 'endorsed'}`);
}
