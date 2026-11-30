import 'server-only';
import QRCode from 'qrcode';
import { getV9Sql, rowsFromResult } from '@/lib/db';

export interface DocumentEndorsement {
  id: string; document_id: string; generation_id: string; revision_no: number;
  signer_name: string; signer_role: 'chair' | 'secretary'; signed_at: string;
  content_sha256: string; verification_token: string; organization_name: string; reference_no: string;
  is_current: boolean;
}

/** Bearer token is 256 random bits. No document body/title/recipient is returned publicly. */
export async function getDocumentEndorsement(token: string): Promise<DocumentEndorsement | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const sql = getV9Sql();
  const result = await sql`
    SELECT endorsement.id::text, endorsement.document_id::text, endorsement.generation_id::text,
      endorsement.revision_no, endorsement.signer_name, endorsement.signer_role,
      endorsement.signed_at::text, endorsement.content_sha256, endorsement.verification_token,
      organization.legal_name AS organization_name, endorsement.document_snapshot->>'reference_no' AS reference_no,
      (document.status = 'final' AND organization.status = 'active'
        AND document.finalized_by = endorsement.signer_user_id AND document.finalized_at = endorsement.signed_at
        AND endorsement.generation_id = (SELECT id FROM v9.secretariat_document_generations
          WHERE document_id = document.id ORDER BY revision_no DESC LIMIT 1)
        AND endorsement.content_sha256 = (SELECT content_sha256 FROM v9.secretariat_document_generations WHERE id = endorsement.generation_id)
        AND endorsement.document_snapshot = jsonb_build_object('number', document.number, 'title', document.title,
          'document_date', document.document_date, 'visibility', document.visibility, 'reference_no', document.reference_no)
      ) AS is_current
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_documents AS document
      ON document.id = endorsement.document_id AND document.organization_id = endorsement.organization_id
    INNER JOIN v9.organizations AS organization ON organization.id = endorsement.organization_id
    WHERE endorsement.verification_token = ${token} LIMIT 1
  `;
  return rowsFromResult<DocumentEndorsement>(result)[0] ?? null;
}

export function documentVerificationUrl(token: string): string {
  const origin = new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN || 'https://srikandibuana.vercel.app');
  if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('Verification origin must be trusted HTTPS');
  return `${origin.origin}/verifikasi-surat/${token}`;
}

export async function documentEndorsementQr(token: string) {
  return QRCode.toDataURL(documentVerificationUrl(token), { errorCorrectionLevel: 'M', width: 240, margin: 4 });
}
