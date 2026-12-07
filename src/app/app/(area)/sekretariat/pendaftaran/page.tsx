import type { Metadata } from "next";
import { requireIdentity } from "@/lib/session";

export const metadata: Metadata = { title: "Pendaftaran Masuk" };
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  reference_no: string;
  label: string;
  detail: string;
  status: string;
  created_at: string;
  email_verified?: boolean | null;
}

const statusTone = (status: string) =>
  status === "ditindaklanjuti" ? "success" : status === "arsip" ? "neutral" : "warning";

const statusLabel = (status: string) =>
  status === "ditindaklanjuti" ? "Ditindaklanjuti" : status === "arsip" ? "Diarsipkan" : "Baru";

export default async function PendaftaranSekretariatPage() {
  const identity = await requireIdentity("secretariat:read");
  const sql = getV9Sql();

  const [membershipRows, communityRows, stakeholderRows] = await Promise.all([
    sql`
      SELECT id::text AS id, reference_no, applicant_name AS label,
        coalesce(interest_area, '-') AS detail, status, created_at::text AS created_at
      FROM v9.membership_interests
      WHERE organization_id = ${identity.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `,
    sql`
      SELECT id::text AS id, reference_no, full_name AS label,
        participation_area AS detail, status, created_at::text AS created_at,
        (email_verified_at IS NOT NULL) AS email_verified
      FROM v9.community_interests
      WHERE organization_id = ${identity.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `,
    sql`
      SELECT id::text AS id, reference_no, institution_name AS label,
        institution_type || ' · ' || working_area AS detail, status, created_at::text AS created_at
      FROM v9.stakeholder_interests
      WHERE organization_id = ${identity.organizationId}
      ORDER BY created_at DESC LIMIT 20
    `,
  ]);

  const lanes: Array<{ key: string; title: string; subtitle: string; rows: Row[]; empty: string; emptyBody: string }> = [
    {
      key: "keanggotaan",
      title: "Keanggotaan Resmi",
      subtitle: "Pengajuan formal — verifikasi, peninjauan, dan pengesahan mengikuti proses organisasi.",
      rows: rowsFromResult<Row>(membershipRows),
      empty: "Belum ada pengajuan keanggotaan",
      emptyBody: "Pengajuan keanggotaan resmi akan tercatat di sini beserta status peninjauannya.",
    },
    {
      key: "komunitas",
      title: "Kontributor & Partisipasi",
      subtitle: "Formulir berjenjang langkah 1 — otomatis tercatat setelah verifikasi email; bukan keanggotaan resmi.",
      rows: rowsFromResult<Row>(communityRows),
      empty: "Belum ada minat partisipasi",
      emptyBody: "Minat partisipasi Kontributor akan tercatat di sini untuk diundang ke kegiatan.",
    },
    {
      key: "mitra",
      title: "Mitra & Pemangku Kepentingan",
      subtitle: "Rekam kelembagaan terpisah — bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen.",
      rows: rowsFromResult<Row>(stakeholderRows),
      empty: "Belum ada pengajuan mitra",
      emptyBody: "Pengajuan keterlibatan lembaga akan tercatat di sini untuk ditinjau tim kemitraan.",
    },
  ];

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Pendaftaran"
        description="Tiga bentuk keterlibatan yang dicatat terpisah: keanggotaan resmi, kontributor & partisipasi, serta mitra & pemangku kepentingan."
      />
      <div className="mt-5 grid gap-4">
        {lanes.map((lane) => (
          <Card key={lane.key}>
            <CardHeader title={lane.title} subtitle={lane.subtitle} />
            {lane.rows.length ? (
              <div className="divide-y divide-line">
                {lane.rows.map((row) => (
                  <article key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
                    <span className="font-mono text-[10px] text-muted2">{row.reference_no}</span>
                    <span className="text-[12.5px] font-semibold text-ink">{row.label}</span>
                    <span className="text-[10.5px] text-muted">{row.detail}</span>
                    <Badge tone={statusTone(row.status)}>{statusLabel(row.status)}</Badge>
                    {typeof row.email_verified === "boolean" ? (
                      <Badge tone={row.email_verified ? "success" : "warning"}>
                        {row.email_verified ? "Email terverifikasi" : "Menunggu verifikasi email"}
                      </Badge>
                    ) : null}
                    <span className="ml-auto text-[10px] text-muted2">{row.created_at}</span>
                  </article>
                ))}
              </div>
            ) : (
              <div className="px-5 py-8">
                <EmptyState title={lane.empty} body={lane.emptyBody} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
