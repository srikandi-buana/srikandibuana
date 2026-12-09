import type { GeneratedDocumentContent } from "./secretariat-templates";

/** Older revisions stored database snake_case keys; normalize without rewriting history. */
export function documentOrganization(value: unknown): GeneratedDocumentContent['organization'] {
  const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const text = (key: string, legacy: string) => typeof row[key] === 'string' ? row[key] as string : typeof row[legacy] === 'string' ? row[legacy] as string : '';
  return { legalName: text('legalName', 'legal_name'), shortName: text('shortName', 'short_name'), address: typeof row.address === 'string' ? row.address : null };
}

export function parseDocumentDistribution(form: FormData) {
  const recipients = String(form.get('distribution_recipients') ?? '').trim();
  const channel = String(form.get('distribution_channel') ?? 'internal_review');
  const note = String(form.get('distribution_note') ?? '').trim();
  if (recipients.length < 3 || recipients.length > 1500 || note.length > 1500 || !['internal_review', 'manual'].includes(channel)) return null;
  return { recipients, channel: channel as 'internal_review' | 'manual', note };
}

export function documentFields(content: GeneratedDocumentContent): Map<string, string> {
  return new Map(content.groups.flatMap(group => group.fields.map(field => [field.key, field.value] as const)));
}
