import 'server-only';
import QRCode from 'qrcode';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import {
  ENDORSEMENT_ROLE_LABELS,
  SIGN_STAGE_LABELS,
  stageForSignerRole,
  type DocumentSignerRole,
} from '@/lib/document-endorsement-policy';

export interface DocumentEndorsementChainEntry {
  id: string;
  signer_role: DocumentSignerRole;
  signer_role_label: string;
  stage_label: string;
  signer_name: string;
  signed_at: string;
  generation_id: string;
  revision_no: number;
  letter_kind: string;
  is_current: boolean;
}

export interface DocumentSignatories {
  compiler: string | null;
  approver: string | null;
}

export interface DocumentEndorsement {
  id: string; document_id: string; generation_id: string; revision_no: number;
  signer_name: string; signer_role: 'chair' | 'secretary'; signed_at: string;
  content_sha256: string; verification_token: string; organization_name: string;
  organization_address: string | null; reference_no: string; document_number: string | null;
  is_current: boolean;
  chain: DocumentEndorsementChainEntry[];
  chain_complete: boolean;
}

interface EndorsementRow {
  id: string; document_id: string; generation_id: string; revision_no: number;
  signer_name: string; signer_role: 'chair' | 'secretary'; signed_at: string;
  content_sha256: string; verification_token: string;
  organization_name: string; organization_address: string | null;
  reference_no: string; document_number: string | null;
  document_final: boolean; organization_active: boolean;
}

interface ChainRow {
  id: string; generation_id: string; revision_no: number;
  signer_user_id: string; signer_name: string; signer_role: 'chair' | 'secretary';
  signed_at: string; content_sha256: string; letter_kind: string;
  generation_content_sha256: string; snapshot_matches: boolean;
  finalized_by: string | null; finalized_at: string | null;
}

interface ChainResult {
  chain: DocumentEndorsementChainEntry[];
  latest_generation_id: string | null;
}

/** Bearer token is 256 random bits. No document body/title/recipient is returned publicly. */
export async function getDocumentEndorsement(token: string): Promise<DocumentEndorsement | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const sql = getV9Sql();
  const result = await sql`
    SELECT endorsement.id::text, endorsement.document_id::text, endorsement.generation_id::text,
      endorsement.revision_no, endorsement.signer_name, endorsement.signer_role,
      endorsement.signed_at::text, endorsement.content_sha256, endorsement.verification_token,
      organization.legal_name AS organization_name, organization.address AS organization_address,
      endorsement.document_snapshot->>'reference_no' AS reference_no,
      endorsement.document_snapshot->>'number' AS document_number,
      (document.status = 'final') AS document_final,
      (organization.status = 'active') AS organization_active
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_documents AS document
      ON document.id = endorsement.document_id AND document.organization_id = endorsement.organization_id
    INNER JOIN v9.organizations AS organization ON organization.id = endorsement.organization_id
    WHERE endorsement.verification_token = ${token} LIMIT 1
  `;
  const receipt = rowsFromResult<EndorsementRow>(result)[0] ?? null;
  if (!receipt) return null;

  const { chain } = await getDocumentEndorsementChain(receipt.document_id);
  const entry = chain.find((item) => item.id === receipt.id) ?? null;
  const chairEntry = chain.find((item) => item.signer_role === 'chair' && item.is_current);
  // Rantai lengkap = Penyusun (Sekretaris) + Penanggung Jawab (Ketua) pada revisi yang sama.
  const chainComplete = Boolean(
    chairEntry && chain.some((item) => item.signer_role === 'secretary' && item.generation_id === chairEntry.generation_id),
  );
  const isCurrent = Boolean(receipt.document_final && receipt.organization_active && entry?.is_current && chainComplete);

  return {
    id: receipt.id,
    document_id: receipt.document_id,
    generation_id: receipt.generation_id,
    revision_no: receipt.revision_no,
    signer_name: receipt.signer_name,
    signer_role: receipt.signer_role,
    signed_at: receipt.signed_at,
    content_sha256: receipt.content_sha256,
    verification_token: receipt.verification_token,
    organization_name: receipt.organization_name,
    organization_address: receipt.organization_address,
    reference_no: receipt.reference_no,
    document_number: receipt.document_number,
    is_current: isCurrent,
    chain,
    chain_complete: chainComplete,
  };
}

/** Rantai tanda tangan digital sebuah dokumen (Penyusun + Penanggung Jawab). */
export async function getDocumentEndorsementChain(documentId: string): Promise<ChainResult> {
  const sql = getV9Sql();
  const result = await sql`
    WITH latest_file AS MATERIALIZED (
      SELECT file.document_id, file.sha256
      FROM v9.secretariat_document_files AS file
      LEFT JOIN v9.file_assets AS asset ON asset.id = file.asset_id
      WHERE file.document_id = ${documentId}
        AND (file.asset_id IS NULL OR asset.status = 'active')
        AND file.revision_no = (SELECT max(latest.revision_no) FROM v9.secretariat_document_files AS latest WHERE latest.document_id = file.document_id)
    )
    SELECT endorsement.id::text, endorsement.generation_id::text, endorsement.revision_no,
      endorsement.signer_user_id::text, endorsement.signer_name, endorsement.signer_role,
      endorsement.signed_at::text, endorsement.content_sha256, endorsement.letter_kind,
      generation.content_sha256 AS generation_content_sha256,
      ((endorsement.document_snapshot - 'file_sha256') = jsonb_build_object('number', document.number, 'title', document.title,
        'document_date', document.document_date, 'visibility', document.visibility,
        'reference_no', document.reference_no)
        AND (NOT (endorsement.document_snapshot ? 'file_sha256') OR
          (latest_file.sha256 IS NOT NULL AND endorsement.document_snapshot->>'file_sha256' = btrim(latest_file.sha256)))) AS snapshot_matches,
      document.finalized_by::text AS finalized_by, document.finalized_at::text AS finalized_at
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_document_generations AS generation ON generation.id = endorsement.generation_id
    INNER JOIN v9.secretariat_documents AS document ON document.id = endorsement.document_id
    LEFT JOIN latest_file ON latest_file.document_id = document.id
    WHERE endorsement.document_id = ${documentId}
    ORDER BY endorsement.signed_at ASC
  `;
  const latestResult = await sql`
    SELECT id::text AS generation_id FROM v9.secretariat_document_generations
    WHERE document_id = ${documentId} ORDER BY revision_no DESC LIMIT 1
  `;
  const latestGenerationId = rowsFromResult<{ generation_id: string }>(latestResult)[0]?.generation_id ?? null;
  const chain = rowsFromResult<ChainRow>(result).map((row) => {
    const contentIntact =
      row.generation_id === latestGenerationId &&
      row.content_sha256 === row.generation_content_sha256 &&
      row.snapshot_matches;
    return {
      id: row.id,
      signer_role: row.signer_role,
      signer_role_label: ENDORSEMENT_ROLE_LABELS[row.signer_role],
      stage_label: SIGN_STAGE_LABELS[stageForSignerRole(row.signer_role)],
      signer_name: row.signer_name,
      signed_at: row.signed_at,
      generation_id: row.generation_id,
      revision_no: row.revision_no,
      letter_kind: row.letter_kind,
      is_current:
        contentIntact &&
        (row.signer_role !== 'chair' ||
          (row.finalized_by === row.signer_user_id && row.finalized_at === row.signed_at)),
    };
  });
  return { chain, latest_generation_id: latestGenerationId };
}

// Nama pejabat otomatis dari akun yang perannya diatur di Struktur organisasi → Peran akun.
export async function getDocumentSignatories(organizationId: string): Promise<DocumentSignatories> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT assignment.role_key, COALESCE(person.full_name, account.email) AS signer_name
    FROM v9.role_assignments AS assignment
    INNER JOIN v9.user_accounts AS account ON account.id = assignment.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE assignment.organization_id = ${organizationId}
      AND assignment.is_active = true
      AND assignment.valid_from <= now()
      AND (assignment.valid_until IS NULL OR assignment.valid_until > now())
      AND assignment.role_key IN ('chair', 'secretary')
    ORDER BY assignment.role_key, assignment.assigned_at ASC, account.email ASC
  `;
  const signatories: DocumentSignatories = { compiler: null, approver: null };
  for (const row of rowsFromResult<{ role_key: DocumentSignerRole; signer_name: string }>(result)) {
    if (row.role_key === 'secretary' && signatories.compiler === null) signatories.compiler = row.signer_name;
    if (row.role_key === 'chair' && signatories.approver === null) signatories.approver = row.signer_name;
  }
  return signatories;
}

// Peran penandatangan aktif yang dipegang sebuah akun (hanya 'chair'/'secretary').
export async function getActiveSigningRoles(organizationId: string, userId: string): Promise<string[]> {
  const sql = getV9Sql();
  const result = await sql`
    SELECT role_key FROM v9.role_assignments
    WHERE organization_id = ${organizationId} AND user_id = ${userId}
      AND is_active = true AND role_key IN ('chair', 'secretary')
      AND valid_from <= now() AND (valid_until IS NULL OR valid_until > now())
  `;
  return rowsFromResult<{ role_key: string }>(result).map((row) => row.role_key);
}

export function documentVerificationUrl(token: string): string {
  const origin = new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN || 'https://srikandibuana.vercel.app');
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('Verification origin must be trusted HTTPS');
  return `${origin.origin}/verifikasi-surat/${token}`;
}

export async function documentEndorsementQr(token: string) {
  return QRCode.toDataURL(documentVerificationUrl(token), { errorCorrectionLevel: 'M', width: 240, margin: 4 });
}
