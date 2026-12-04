// Validasi isian produk usaha untuk kolom ketertelusuran Horizon 1.
// Aturan batas mengikuti migrasi 0060_product_story_traceability.sql.

export interface PartnerLabelsResult {
  ok: boolean;
  labels: string[];
}

export function parsePartnerLabels(raw: string): PartnerLabelsResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, labels: [] };
  const parts = trimmed
    .split(/[,\n]/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const labels: string[] = [];
  for (const part of parts) {
    if (part.length < 2 || part.length > 80) return { ok: false, labels: [] };
    if (!labels.some((existing) => existing.toLowerCase() === part.toLowerCase())) labels.push(part);
    if (labels.length > 10) return { ok: false, labels: [] };
  }
  return { ok: true, labels };
}

export function isValidOriginLabel(value: string): boolean {
  return value.length === 0 || (value.length >= 2 && value.length <= 160);
}

export function isValidFarmerStory(value: string): boolean {
  return value.length === 0 || (value.length >= 10 && value.length <= 4000);
}

export function partnerLabelsToFormValue(labels: string[] | null | undefined): string {
  return (labels ?? []).join(", ");
}
