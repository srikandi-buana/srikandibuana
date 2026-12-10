import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface KontakProfil {
  email: string;
  telepon: string;
}

/**
 * Kontak pemilik profil (email & telepon) — HANYA dimuat untuk pemilik profil
 * dan Sekretariat (kebijakan privasi V9.2). Sengaja dipisah dari
 * member-profile-view agar lapisan tampilan publik tidak pernah menyentuh
 * data kontak.
 */
export async function loadKontakProfil(personId: string): Promise<KontakProfil | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(personId)) {
    return null;
  }
  const sql = getV9Sql();
  const rows = rowsFromResult<{ surel: string | null; telepon: string | null }>(await sql`
    SELECT account.email AS surel, person.phone AS telepon
    FROM v9.people AS person
    LEFT JOIN v9.user_accounts AS account ON account.person_id = person.id
    WHERE person.id = ${personId}::uuid AND person.status = 'active'
    LIMIT 1
  `);
  const row = rows[0];
  if (!row) return null;
  return { email: row.surel ?? "", telepon: row.telepon ?? "" };
}
