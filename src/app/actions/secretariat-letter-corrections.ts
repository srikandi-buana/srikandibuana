"use server";

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getV9Sql, rowsFromResult } from '@/lib/db';
import { requireIdentity } from '@/lib/session';
import { parseLetterCorrection } from '@/lib/secretariat-letter-input';

export async function correctSecretariatLetter(form: FormData): Promise<void> {
  const identity = await requireIdentity('secretariat:letters:write');
  const input = parseLetterCorrection(form);
  if (!input) redirect('/app/sekretariat/surat?result=invalid');
  const { id, version, subject, counterpart, number, assignee, date, reason } = input;
  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT * FROM v9.secretariat_letters
        WHERE organization_id = ${identity.organizationId} AND id = ${id}::uuid
          AND updated_at = ${version}::timestamptz AND status IN ('baru', 'diproses')
        FOR UPDATE
      ), changed AS (
        UPDATE v9.secretariat_letters AS letter
        SET subject = ${subject}, counterpart = ${counterpart}, number = NULLIF(${number}, ''),
          assignee_label = ${assignee}, letter_date = ${date}::date,
          updated_by = ${identity.userId}, updated_at = clock_timestamp()
        FROM before_row
        WHERE letter.id = before_row.id AND letter.organization_id = before_row.organization_id
          AND letter.updated_at = before_row.updated_at
          AND (letter.subject, letter.counterpart, letter.number, letter.assignee_label, letter.letter_date)
            IS DISTINCT FROM (${subject}, ${counterpart}, NULLIF(${number}, ''), ${assignee}, ${date}::date)
        RETURNING letter.*
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
        SELECT changed.organization_id, ${identity.userId}, 'secretariat_letter.corrected', 'secretariat_letter', changed.id::text,
          jsonb_build_object('number', before_row.number, 'subject', before_row.subject, 'counterpart', before_row.counterpart,
            'assignee', before_row.assignee_label, 'letter_date', before_row.letter_date),
          jsonb_build_object('number', changed.number, 'subject', changed.subject, 'counterpart', changed.counterpart,
            'assignee', changed.assignee_label, 'letter_date', changed.letter_date, 'reason', ${reason}::text)
        FROM changed JOIN before_row ON before_row.id = changed.id
        RETURNING id
      ) SELECT id::text FROM audit
    `;
    changed = rowsFromResult(result).length > 0;
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : '';
    if (code === '23505') redirect('/app/sekretariat/surat?result=duplicate');
    console.error('[secretariat-letter] Correction failed');
    redirect('/app/sekretariat/surat?result=error');
  }
  if (!changed) redirect('/app/sekretariat/surat?result=correction-blocked');
  for (const path of ['/app/sekretariat', '/app/sekretariat/surat', '/app/sekretariat/ekspedisi', '/app/sekretariat/laporan']) revalidatePath(path);
  redirect('/app/sekretariat/surat?result=corrected');
}
