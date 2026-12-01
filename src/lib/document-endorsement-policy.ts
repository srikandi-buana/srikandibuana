// Kebijakan tanda tangan digital dokumen sekretariat (pesan 8).
// Setiap dokumen ditandatangani dua tahap oleh pejabat yang perannya diatur
// melalui Struktur organisasi → Peran akun:
//   tahap "penyusun"         → peran 'secretary' (Sekretaris),
//   tahap "penanggung_jawab" → peran 'chair' (Ketua).
// Izin administratif yang luas tidak pernah memberi wewenang menandatangani;
// hanya penugasan peran aktif pada akun yang berbicara.

export type DocumentSignerRole = "chair" | "secretary";
export type DocumentSignStage = "penyusun" | "penanggung_jawab";

export const ENDORSEMENT_ROLE_LABELS: Record<DocumentSignerRole, string> = {
  chair: "Ketua",
  secretary: "Sekretaris",
};

export const SIGN_STAGE_LABELS: Record<DocumentSignStage, string> = {
  penyusun: "Penyusun",
  penanggung_jawab: "Penanggung Jawab",
};

export const SIGN_STAGE_ROLE: Record<DocumentSignStage, DocumentSignerRole> = {
  penyusun: "secretary",
  penanggung_jawab: "chair",
};

export function stageForSignerRole(role: DocumentSignerRole): DocumentSignStage {
  return role === "chair" ? "penanggung_jawab" : "penyusun";
}

export function isDocumentSignStage(value: FormDataEntryValue | null): value is DocumentSignStage {
  return value === "penyusun" || value === "penanggung_jawab";
}

export function canSignDocument(stage: DocumentSignStage, activeRoleKeys: readonly string[]): boolean {
  return activeRoleKeys.includes(SIGN_STAGE_ROLE[stage]);
}
