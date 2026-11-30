export const STUDIO_ADMIN_ROLES = ['platform_admin', 'organization_admin'] as const;
export function isStudioAdministrator(role: string): boolean {
  return STUDIO_ADMIN_ROLES.some(allowed => allowed === role);
}

export function parseApplicationStatusChange(form: FormData) {
  const field = String(form.get('field_key') ?? '');
  const state = String(form.get('state') ?? '');
  const version = String(form.get('version') ?? '');
  const confirmation = String(form.get('confirmation') ?? '').trim();
  const reason = String(form.get('reason') ?? '').trim();
  if (!['organisasi', 'pertanian', 'pelatihan', 'usaha'].includes(field) ||
      !['enabled', 'disabled'].includes(state) || confirmation !== field ||
      reason.length < 10 || reason.length > 1000 || !version || version.length > 64 || !Number.isFinite(Date.parse(version))) return null;
  return { field, enabled: state === 'enabled', version, reason };
}
