import Link from "next/link";
import type { Metadata } from "next";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Badge, Card, CardHeader, Notice, PageHeader } from "@/components/ui";

import { getStudioConfigHistory } from "@/lib/studio-history";
import { ConfigHistory } from "@/components/studio/config-history";
import { ReleaseApprovalPanel, type ApprovalRow } from "@/components/studio/release-approval-panel";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireRoles } from "@/lib/session";

export const metadata: Metadata = { title: "Rilis & Riwayat" };

const releaseSystems = [
  {
    name: "GitHub Actions",
    purpose: "Pemeriksaan TypeScript, validasi build, dan workflow CI",
    href: "https://github.com/teknik-informer/Srikandi-Buana/actions",
    status: "Sumber CI",
  },
  {
    name: "Vercel Project",
    purpose: "Preview deployment, Production deployment, dan domain",
    href: "https://vercel.com/teknik-informer/admin-dashboard",
    status: "Sumber deployment",
  },
];

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

export default async function RilisStudio({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const identity = await requireRoles(["platform_admin", "organization_admin"]);
  const history = await getStudioConfigHistory(await searchParams);

  let approvals: ApprovalRow[] = [];
  let approvalsUnavailable = false;
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      reference_no: string;
      commit_ref: string;
      notes: string;
      status: ApprovalRow["status"];
      created_display: string;
      requested_by: string;
      requested_ref: string | null;
      decided_ref: string | null;
      decision_reason: string | null;
      decided_display: string | null;
    }>(await sql`
      SELECT
        reference_no, commit_ref, notes, status,
        to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI:SS') AS created_display,
        requested_by,
        right(requested_by::text, 8) AS requested_ref,
        right(decided_by::text, 8) AS decided_ref,
        decision_reason,
        CASE WHEN decided_at IS NULL THEN NULL
          ELSE to_char(decided_at AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI:SS') END AS decided_display
      FROM v9.release_approvals
      WHERE organization_id = ${identity.organizationId}
      ORDER BY created_at DESC
      LIMIT 20
    `);
    approvals = rows.map((row) => ({
      reference_no: row.reference_no,
      commit_ref: row.commit_ref,
      notes: row.notes,
      status: row.status,
      created_display: row.created_display,
      requested_ref: row.requested_ref,
      is_mine: row.requested_by === identity.userId,
      decided_ref: row.decided_ref,
      decision_reason: row.decision_reason,
      decided_display: row.decided_display,
    }));
  } catch (reason) {
    approvalsUnavailable = true;
    console.warn("[rilis-studio] Approvals unavailable", safeErrorType(reason));
  }

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Release Manager"
        title="Rilis, pratinjau & riwayat"
        description="Status build dan deployment diperiksa pada pipeline rilis. Persetujuan rilis dan pengembalian perubahan konfigurasi dikelola Studio dengan audit; halaman ini tidak menampilkan riwayat rilis contoh atau mengklaim publikasi yang belum dikonfirmasi."
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone="success">Integrasi CI/CD</Badge><Badge tone="accent">Persetujuan aktif</Badge><Badge tone="accent">Rollback aktif</Badge></div>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {releaseSystems.map((system) => (
          <Card key={system.name}>
            <CardHeader title={system.name} action={<Badge tone="info">{system.status}</Badge>} />
            <div className="px-4 pb-4">
              <p className="text-[11.5px] leading-relaxed text-muted">{system.purpose}</p>
              <Link href={system.href} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary-700">
                Buka sumber rilis <ArrowUpRight size={13} />
              </Link>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Gerbang rilis" action={<ShieldCheck size={16} className="text-muted2" />} />
          <ol className="space-y-3 px-4 py-4 text-[11.5px]">
            {[
              ["1", "Pemeriksaan kode", "TypeScript dan lint/build harus lulus pada commit yang akan dirilis."],
              ["2", "Preview", "Deployment Preview harus READY pada commit branch yang sama."],
              ["3", "Uji fungsional", "Login, RBAC, transaksi baca/tulis, dan alur kritis diuji pada Preview."],
              ["4", "Uji perangkat", "Layout diperiksa pada desktop, tablet, dan ponsel tanpa overflow."],
              ["5", "Persetujuan Production", "Backup, preflight database, dan persetujuan eksplisit sebelum deployment atau perpindahan domain."],
            ].map(([step, title, detail]) => (
              <li key={step} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-[10px] font-bold text-ink2">{step}</span>
                <span className="min-w-0">
                  <strong className="block text-ink">{title}</strong>
                  <span className="mt-0.5 block text-muted">{detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-4">
          <Notice tone="info" title="Persetujuan & pengembalian dikelola Studio">
            Pengajuan persetujuan rilis, keputusan oleh pihak lain selain pengaju, dan pengembalian perubahan konfigurasi
            tersimpan dengan audit. Riwayat commit dan deployment tetap diperiksa pada GitHub dan Vercel; catatan
            konfigurasi bukan bukti rilis.
          </Notice>
          <Notice tone="info" title="Rollback berbeda dari migrasi data">
            Pengembalian perubahan mengembalikan keadaan konfigurasi ke versi sebelumnya. Migrasi database dan data
            memerlukan backup, evaluasi kompatibilitas, dan prosedur pemulihan terpisah.
          </Notice>
        </div>
      </div>

      <div id="persetujuan-rilis" className="mt-5 scroll-mt-24">
        <h2 className="font-display text-[18px] font-semibold text-ink">Persetujuan rilis</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          Setiap pengajuan memuat referensi commit/tag dan daftar periksa gerbang rilis. Keputusan diambil administrator
          lain (pengaju ≠ penyetuju) dengan alasan; pembatalan hanya oleh pengaju saat masih menunggu.
        </p>
        {approvalsUnavailable ? (
          <div className="mt-3">
            <Notice tone="danger" title="Register persetujuan belum dapat dimuat">
              Data disembunyikan sampai koneksi database pulih. Status tidak diganti dengan contoh.
            </Notice>
          </div>
        ) : null}
        <div className="mt-3">
          <ReleaseApprovalPanel approvals={approvals} />
        </div>
      </div>

      <ConfigHistory result={history} />
    </div>
  );
}
