import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { PengajuanOrganisasiConsole, type BarisPengajuanOrganisasi } from "@/components/studio/pengajuan-organisasi-console";

// Data pengajuan dimuat per permintaan; jangan diprarender statis.
export const dynamic = "force-dynamic";

export const metadata = { title: "Pengajuan Organisasi — Studio" };

export default async function StudioPengajuanOrganisasiPage() {
  const identity = await requireIdentity();
  const bolehLihat = identity.roleKey === "super_admin" || identity.roleKey === "platform_admin";
  if (!bolehLihat) redirect("/studio");

  const sql = getV9Sql();
  const rows = rowsFromResult<BarisPengajuanOrganisasi>(
    await sql`
      SELECT
        app.id::text AS id,
        app.reference_no AS "referenceNo",
        app.legal_name AS "legalName",
        app.short_name AS "shortName",
        app.requested_slug AS "requestedSlug",
        app.admin_full_name AS "adminFullName",
        app.admin_email AS "adminEmail",
        app.status,
        to_char(app.created_at, 'YYYY-MM-DD HH24:MI') AS "createdAt",
        to_char(app.reviewed_at, 'YYYY-MM-DD HH24:MI') AS "reviewedAt",
        app.review_note AS "reviewNote",
        reviewer_person.full_name AS "reviewedByName",
        org.slug AS "organizationSlug"
      FROM v9.organization_applications AS app
      LEFT JOIN v9.user_accounts AS reviewer ON reviewer.id = app.reviewed_by
      LEFT JOIN v9.people AS reviewer_person ON reviewer_person.id = reviewer.person_id
      LEFT JOIN v9.organizations AS org ON org.id = app.organization_id
      ORDER BY (app.status = 'menunggu') DESC, app.created_at DESC
      LIMIT 200
    `,
  );

  return <PengajuanOrganisasiConsole daftar={rows} bisaUbah={identity.roleKey === "super_admin"} />;
}
