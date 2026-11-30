export function canEndorseDocument(role: string, template: string, kind: string): boolean {
  if (!['routine', 'strategic'].includes(kind)) return false;
  if (kind === 'routine' && !['TPL-UND', 'TPL-KEL'].includes(template)) return false;
  if (role === 'chair') return ['TPL-SK','TPL-UND','TPL-KEL','TPL-NOT','TPL-LAP','TPL-SPR'].includes(template);
  return role === 'secretary' && kind === 'routine' && ['TPL-UND', 'TPL-KEL'].includes(template);
}

export const ENDORSEMENT_ROLE_LABELS: Record<string, string> = { chair: 'Ketua', secretary: 'Sekretaris' };
