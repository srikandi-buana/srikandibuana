/**
 * Governance vocabularies shared by server actions and UI.
 * (Kept out of "use server" files, which may only export async functions.)
 */

/** Registry role keys assignable through the role-assignment flow (12 official roles). */
export const ASSIGNMENT_ROLE_KEYS = [
  "chair", "secretary", "treasurer", "field_coordinator", "field_staff",
  "cashier", "member", "government_viewer", "ngo_viewer", "partner_viewer",
  "organization_admin", "platform_admin",
] as const;

/** Approval powers that may be delegated (Blueprint 7.4 — recorded, reasoned, time-bounded). */
export const DELEGATABLE_POWERS = [
  "organization:team:approve",
  "finance:journal:approve",
  "finance:accounts:approve",
  "finance:budget:approve",
] as const;
