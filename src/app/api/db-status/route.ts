import { NextResponse } from "next/server";

// TEMPORARY diagnostics — DELETE after use.
export const dynamic = "force-dynamic";

export async function GET() {
  const lines: string[] = [];
  try {
    const { getV9Sql, rowsFromResult } = await import("@/lib/db");
    const sql = getV9Sql();

    // 1) sanity
    const t1 = Date.now();
    const r1 = rowsFromResult(await sql`select 1 as ok`);
    lines.push(`sanity ok ${Date.now() - t1}ms ${JSON.stringify(r1)}`);

    // 2) EXACT saveEmailControls CTE shape with default settings — INSERT path
    const settings = { enabled: true, assigned: true, status: true, agenda: true, reminder: true, day_before: true, day_of: true, reminder_hour: 8, sender_name: "Srikandi Buana", tagline: "Perempuan tani. Penggerak kemandirian.", cta_label: "Buka portal Srikandi Buana", footer: "Sekretariat Srikandi Buana", primary_color: "#143d2b", accent_color: "#c9a34e" };
    const orgId = (rowsFromResult<{ id: string }>(await sql`select id::text as id from v9.organizations where slug='srikandi-buana'`))[0]?.id ?? "";
    const userId = "e9bdf031-515b-41ce-b3e2-570bdfe4291e";
    try {
      const t2 = Date.now();
      const saved = rowsFromResult(await sql`WITH changed AS (
        INSERT INTO v9.activity_email_settings(organization_id,settings,updated_by)
        SELECT ${orgId},${JSON.stringify(settings)}::jsonb,${userId} WHERE ${0}::int=0
        ON CONFLICT(organization_id) DO NOTHING RETURNING organization_id,settings
      ), updated AS (
        UPDATE v9.activity_email_settings SET settings=${JSON.stringify(settings)}::jsonb,revision=revision+1,updated_by=${userId},updated_at=now()
        WHERE organization_id=${orgId} AND revision=${0}::int AND ${0}::int>0 RETURNING organization_id,settings
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${userId},'email.settings.updated','system_setting','activity_email',settings FROM (SELECT * FROM changed UNION ALL SELECT * FROM updated) saved
        RETURNING id
      ) SELECT id FROM audit`);
      lines.push(`save-insert-path ok ${Date.now() - t2}ms saved=${saved.length}`);
    } catch (e) {
      lines.push(`save-insert-path FAIL name=${(e as Error)?.name} message=${String((e as Error)?.message).slice(0, 400)}`);
    }

    // 2b) UPDATE path with the CURRENT revision (what the next real save does)
    try {
      const rev = rowsFromResult<{ revision: number }>(await sql`select revision from v9.activity_email_settings where organization_id=${orgId}`)[0]?.revision ?? 0;
      const t2b = Date.now();
      const saved = rowsFromResult(await sql`WITH changed AS (
        INSERT INTO v9.activity_email_settings(organization_id,settings,updated_by)
        SELECT ${orgId},${JSON.stringify(settings)}::jsonb,${userId} WHERE ${rev}::int=0
        ON CONFLICT(organization_id) DO NOTHING RETURNING organization_id,settings
      ), updated AS (
        UPDATE v9.activity_email_settings SET settings=${JSON.stringify(settings)}::jsonb,revision=revision+1,updated_by=${userId},updated_at=now()
        WHERE organization_id=${orgId} AND revision=${rev}::int AND ${rev}::int>0 RETURNING organization_id,settings
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${userId},'email.settings.updated','system_setting','activity_email',settings FROM (SELECT * FROM changed UNION ALL SELECT * FROM updated) saved
        RETURNING id
      ) SELECT id FROM audit`);
      lines.push(`save-update-path rev=${rev} ok ${Date.now() - t2b}ms saved=${saved.length}`);
    } catch (e) {
      lines.push(`save-update-path FAIL name=${(e as Error)?.name} message=${String((e as Error)?.message).slice(0, 400)}`);
    }

    // 3) verify persisted row
    const r3 = rowsFromResult<{ revision: number; n: number }>(await sql`select coalesce(max(revision),0)::int as revision, count(*)::int as n from v9.activity_email_settings`);
    lines.push(`verify ${JSON.stringify(r3)}`);
  } catch (e) {
    lines.push(`FATAL name=${(e as Error)?.name} message=${String((e as Error)?.message).slice(0, 400)}`);
  }
  return new NextResponse(lines.join("\n"), { status: 200, headers: { "content-type": "text/plain" } });
}
