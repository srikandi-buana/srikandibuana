import "server-only";

import { can, type AppIdentity } from "@/lib/identity";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import type { DashboardSpec, WidgetSpec } from "@/lib/dashboard-spec";

export interface WidgetRow {
  label: string;
  meta?: string;
  href?: string;
}

export interface WidgetData {
  key: string;
  value: string;
  detail?: string;
  rows?: WidgetRow[];
  unavailable: boolean;
  /** Seri 6 bulan terakhir untuk sparkline — HANYA dari data nyata dengan
      definisi yang sama dengan nilai widget (bukan angka dekoratif). */
  trend?: number[];
  trendLabel?: string;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

/** Gerbang izin widget; `field:read` juga berlaku untuk izin bidang konteks aktif. */
export function widgetAllowed(identity: AppIdentity, permission: string): boolean {
  if (can(identity, permission)) return true;
  if (permission === "field:read") {
    return Boolean(identity.field && can(identity, `field:${identity.field}:read`));
  }
  return false;
}

const countValue = (row: { c?: number | string } | undefined): string =>
  String(Number(row?.c ?? 0));

const trendFromRows = (rows: { m: string; c: number | string }[]): number[] =>
  rows.map((row) => Number(row.c ?? 0));

async function fetchWidget(identity: AppIdentity, spec: WidgetSpec): Promise<WidgetData> {
  const sql = getV9Sql();
  const org = identity.organizationId;
  const field = identity.field ?? null;
  const base = { key: spec.key, unavailable: false };

  switch (spec.key) {
    case "pengajuan-menunggu": {
      const row = rowsFromResult<{
        finance: number;
        minat: number;
        rencana: number;
      }>(
        await sql`
          SELECT
            (SELECT count(*) FROM v9.finance_journals WHERE organization_id = ${org} AND status = 'submitted')::int AS finance,
            (SELECT count(*) FROM v9.membership_interests WHERE organization_id = ${org} AND status IN ('submitted','under_review'))::int AS minat,
            (SELECT count(*) FROM v9.field_workplans WHERE organization_id = ${org} AND status = 'submitted')::int AS rencana
        `,
      )[0];
      const total = (row?.finance ?? 0) + (row?.minat ?? 0) + (row?.rencana ?? 0);
      const trendRows = rowsFromResult<{ m: string; c: number | string }>(
        await sql`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.finance_journals WHERE organization_id = ${org} GROUP BY 1
            UNION ALL
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.membership_interests WHERE organization_id = ${org} GROUP BY 1
            UNION ALL
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.field_workplans WHERE organization_id = ${org} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `,
      );
      return {
        ...base,
        value: String(total),
        detail: `Keuangan ${row?.finance ?? 0} · Keanggotaan ${row?.minat ?? 0} · Rencana kerja ${row?.rencana ?? 0}`,
        trend: trendFromRows(trendRows),
        trendLabel: "Enam bulan terakhir · pengajuan yang masuk per bulan (keuangan, keanggotaan, rencana kerja)",
      };
    }
    case "program-berjalan":
    case "program-terbuka": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.field_programs WHERE organization_id = ${org} AND status IN ('planned','active')`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "status-bidang": {
      const rows = rowsFromResult<{
        field_key: string;
        name: string;
        rencana_aktif: number;
        tugas_buka: number;
      }>(
        await sql`
          SELECT
            application.field_key,
            application.name,
            (SELECT count(*) FROM v9.field_workplans AS w
              WHERE w.organization_id = ${org} AND w.field_key = application.field_key
                AND w.status IN ('submitted','approved','active'))::int AS rencana_aktif,
            (SELECT count(*) FROM v9.field_tasks AS t
              WHERE t.organization_id = ${org} AND t.field_key = application.field_key
                AND t.status NOT IN ('selesai','dibatalkan'))::int AS tugas_buka
          FROM v9.field_applications AS application
          WHERE application.organization_id = ${org} AND application.is_enabled = true
          ORDER BY application.display_order
        `,
      );
      return {
        ...base,
        value: `${rows.length} bidang`,
        rows: rows.map((row) => ({
          label: row.name,
          meta: `${row.rencana_aktif} rencana aktif · ${row.tugas_buka} tugas terbuka`,
          href: `/app/bidang/${row.field_key}`,
        })),
      };
    }
    case "laporan-tertunda": {
      const row = rowsFromResult<{ rencana: number; notulen: number }>(
        await sql`
          SELECT
            (SELECT count(*) FROM v9.field_workplans
              WHERE organization_id = ${org} AND status IN ('draft','submitted','rejected'))::int AS rencana,
            (SELECT count(*) FROM v9.secretariat_minutes AS m
              INNER JOIN v9.secretariat_meetings AS mt ON mt.id = m.meeting_id
              WHERE mt.organization_id = ${org} AND mt.status = 'completed' AND m.status = 'draft')::int AS notulen
        `,
      )[0];
      const total = (row?.rencana ?? 0) + (row?.notulen ?? 0);
      return {
        ...base,
        value: String(total),
        detail: `Rencana kerja belum tuntas ${row?.rencana ?? 0} · Notulen draf ${row?.notulen ?? 0}`,
      };
    }
    case "ringkasan-keuangan":
    case "arus-bulan-ini": {
      const row = rowsFromResult<{ nilai: string | null; c: number }>(
        await sql`
          SELECT COALESCE(sum(total_debit), 0)::text AS nilai, count(*)::int AS c
          FROM v9.finance_journals
          WHERE organization_id = ${org}
            AND status = 'posted'
            AND journal_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `,
      )[0];
      const trendRows = rowsFromResult<{ m: string; c: number | string }>(
        await sql`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(journal_date, 'YYYY-MM') AS k, sum(total_debit) AS c
            FROM v9.finance_journals
            WHERE organization_id = ${org} AND status = 'posted'
            GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `,
      );
      return {
        ...base,
        value: `Rp ${Number(row?.nilai ?? 0).toLocaleString("id-ID")}`,
        detail: `${row?.c ?? 0} jurnal terposting bulan berjalan`,
        trend: trendFromRows(trendRows),
        trendLabel: "Enam bulan terakhir · nilai jurnal terposting per bulan",
      };
    }
    case "agenda-terdekat": {
      const rows = rowsFromResult<{ title: string; event_date: string; detail: string | null }>(
        await sql`
          SELECT * FROM (
            SELECT meeting.title, meeting.meeting_date::text AS event_date, meeting.location AS detail
            FROM v9.secretariat_meetings AS meeting
            WHERE meeting.organization_id = ${org}
              AND meeting.status = 'scheduled'
              AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (${field}::text IS NULL OR ${identity.roleKey} IN ('chair','organization_admin','secretary','treasurer'))
            UNION ALL
            SELECT activity.title, activity.activity_date::text AS event_date, activity.location AS detail
            FROM v9.field_activities AS activity
            WHERE activity.organization_id = ${org}
              AND activity.status IN ('scheduled','in_progress')
              AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (${field}::text IS NULL OR activity.field_key = ${field})
          ) AS upcoming
          ORDER BY event_date ASC
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} agenda`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.event_date}${row.detail ? ` · ${row.detail}` : ""}` })),
      };
    }
    case "dokumen-bulan-ini": {
      const row = rowsFromResult<{ c: number; draf: number }>(
        await sql`
          SELECT count(*)::int AS c,
            (count(*) FILTER (WHERE status = 'draft'))::int AS draf
          FROM v9.secretariat_documents
          WHERE organization_id = ${org}
            AND created_at >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `,
      )[0];
      const trendRows = rowsFromResult<{ m: string; c: number | string }>(
        await sql`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.secretariat_documents WHERE organization_id = ${org} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `,
      );
      return {
        ...base,
        value: countValue(row),
        detail: `${row?.draf ?? 0} masih draf`,
        trend: trendFromRows(trendRows),
        trendLabel: "Enam bulan terakhir · dokumen masuk per bulan",
      };
    }
    case "rapat-mendatang": {
      const rows = rowsFromResult<{ title: string; meeting_date: string; location: string | null }>(
        await sql`
          SELECT title, meeting_date::text AS meeting_date, location
          FROM v9.secretariat_meetings
          WHERE organization_id = ${org}
            AND status = 'scheduled'
            AND meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
          ORDER BY meeting_date ASC
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} rapat`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.meeting_date}${row.location ? ` · ${row.location}` : ""}` })),
      };
    }
    case "notulen-tertunda": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c
          FROM v9.secretariat_meetings AS meeting
          WHERE meeting.organization_id = ${org}
            AND meeting.status = 'completed'
            AND NOT EXISTS (
              SELECT 1 FROM v9.secretariat_minutes AS minutes
              WHERE minutes.meeting_id = meeting.id AND minutes.status = 'final'
            )
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "verifikasi-anggota": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.membership_interests WHERE organization_id = ${org} AND status IN ('submitted','under_review')`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "dokumen-final": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.secretariat_documents
          WHERE organization_id = ${org}
            AND status = 'final'
            AND finalized_at >= (date_trunc('year', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "laporan-program": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.secretariat_documents
          WHERE organization_id = ${org}
            AND status = 'final'
            AND finalized_at >= (date_trunc('year', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "jurnal-draf": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${org} AND status = 'draft'`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "jurnal-menunggu": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${org} AND status = 'submitted'`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "pengajuan-biaya": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.finance_journals WHERE organization_id = ${org} AND status = 'submitted'`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "anggaran-berjalan": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.finance_budgets
          WHERE organization_id = ${org}
            AND fiscal_year = (now() AT TIME ZONE 'Asia/Jakarta')::date_part('year')::int
            AND status = 'approved'
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "tugas-terbuka": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.field_tasks
          WHERE organization_id = ${org}
            AND status NOT IN ('selesai','dibatalkan')
            AND (${field}::text IS NULL OR field_key = ${field})
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "tugas-terlambat":
    case "tugas-terlambat-saya": {
      const mine = spec.key === "tugas-terlambat-saya";
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.field_tasks
          WHERE organization_id = ${org}
            AND status NOT IN ('selesai','dibatalkan')
            AND due_date IS NOT NULL
            AND due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (${field}::text IS NULL OR field_key = ${field})
            AND (${mine ? 1 : 0} = 0 OR assigned_to_user_id = ${identity.userId})
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "tugas-saya": {
      const rows = rowsFromResult<{ title: string; due_date: string | null; status: string }>(
        await sql`
          SELECT title, to_char(due_date, 'YYYY-MM-DD') AS due_date, status
          FROM v9.field_tasks
          WHERE organization_id = ${org}
            AND assigned_to_user_id = ${identity.userId}
            AND status NOT IN ('selesai','dibatalkan')
          ORDER BY due_date ASC NULLS LAST
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} tugas`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.status}${row.due_date ? ` · tenggat ${row.due_date}` : ""}` })),
      };
    }
    case "kegiatan-bulan-ini": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.field_activities
          WHERE organization_id = ${org}
            AND status IN ('scheduled','in_progress')
            AND activity_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
            AND (${field}::text IS NULL OR field_key = ${field})
        `,
      )[0];
      const trendRows = rowsFromResult<{ m: string; c: number | string }>(
        await sql`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(activity_date, 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.field_activities
            WHERE organization_id = ${org}
              AND status IN ('scheduled','in_progress')
              AND (${field}::text IS NULL OR field_key = ${field})
            GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `,
      );
      return { ...base, value: countValue(row), trend: trendFromRows(trendRows), trendLabel: "Enam bulan terakhir · kegiatan terjadwal per bulan" };
    }
    case "rencana-kerja": {
      const rows = rowsFromResult<{ title: string; status: string; period_start: string | null }>(
        await sql`
          SELECT title, status, to_char(period_start, 'YYYY-MM-DD') AS period_start
          FROM v9.field_workplans
          WHERE organization_id = ${org}
            AND (${field}::text IS NULL OR field_key = ${field})
          ORDER BY created_at DESC
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} rencana`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.status}${row.period_start ? ` · mulai ${row.period_start}` : ""}` })),
      };
    }
    case "tim-aktif": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.field_team_assignments
          WHERE organization_id = ${org}
            AND status = 'active'
            AND (${field}::text IS NULL OR field_key = ${field})
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "status-keanggotaan": {
      const row = rowsFromResult<{ status: string; member_number: string | null; position_title: string | null }>(
        await sql`
          SELECT membership.status, membership.member_number, membership.position_title
          FROM v9.memberships AS membership
          INNER JOIN v9.people AS person ON person.id = membership.person_id
          INNER JOIN v9.user_accounts AS account ON account.person_id = person.id
          WHERE account.id = ${identity.userId}
            AND membership.organization_id = ${org}
            AND membership.status = 'active'
          ORDER BY membership.created_at DESC
          LIMIT 1
        `,
      )[0];
      return {
        ...base,
        value: row ? "Aktif" : "Belum tercatat",
        detail: row
          ? `${row.member_number ?? "Tanpa nomor"}${row.position_title ? ` · ${row.position_title}` : ""}`
          : "Hubungi sekretariat bila data Anda belum tercatat.",
      };
    }
    case "agenda-terbuka": {
      const rows = rowsFromResult<{ title: string; event_date: string; detail: string | null }>(
        await sql`
          SELECT * FROM (
            SELECT meeting.title, meeting.meeting_date::text AS event_date, meeting.location AS detail
            FROM v9.secretariat_meetings AS meeting
            WHERE meeting.organization_id = ${org}
              AND meeting.status = 'scheduled'
              AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND (meeting.open_to_public = true OR meeting.meeting_type = 'anggota')
            UNION ALL
            SELECT activity.title, activity.activity_date::text AS event_date, activity.location AS detail
            FROM v9.field_activities AS activity
            WHERE activity.organization_id = ${org}
              AND activity.status IN ('scheduled','in_progress')
              AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
              AND activity.open_to_public = true
          ) AS upcoming
          ORDER BY event_date ASC
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} agenda`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.event_date}${row.detail ? ` · ${row.detail}` : ""}` })),
      };
    }
    case "pelatihan-terbuka": {
      const rows = rowsFromResult<{ title: string; session_date: string | null; location: string | null }>(
        await sql`
          SELECT title, to_char(session_date, 'YYYY-MM-DD') AS session_date, location
          FROM v9.training_sessions
          WHERE organization_id = ${org}
            AND status IN ('planned','registration_open')
            AND (session_date IS NULL OR session_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY session_date ASC NULLS LAST
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} sesi`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.session_date ?? "tanggal menyusul"}${row.location ? ` · ${row.location}` : ""}` })),
      };
    }
    case "kegiatan-publik": {
      const rows = rowsFromResult<{ title: string; activity_date: string; location: string | null }>(
        await sql`
          SELECT title, activity_date::text AS activity_date, location
          FROM v9.field_activities
          WHERE organization_id = ${org}
            AND status IN ('scheduled','in_progress')
            AND open_to_public = true
            AND activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
          ORDER BY activity_date ASC
          LIMIT 5
        `,
      );
      return {
        ...base,
        value: `${rows.length} kegiatan`,
        rows: rows.map((row) => ({ label: row.title, meta: `${row.activity_date}${row.location ? ` · ${row.location}` : ""}` })),
      };
    }
    case "profil-kelompok": {
      const row = rowsFromResult<{ legal_name: string; unit_count: number }>(
        await sql`
          SELECT organization.legal_name,
            (SELECT count(*) FROM v9.organization_units AS unit
              WHERE unit.organization_id = organization.id AND unit.is_active = true)::int AS unit_count
          FROM v9.organizations AS organization
          WHERE organization.id = ${org}
        `,
      )[0];
      return {
        ...base,
        value: row?.legal_name ?? "Organisasi",
        detail: `${row?.unit_count ?? 0} unit/bidang aktif`,
      };
    }
    case "produk-terbit": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.business_products
          WHERE organization_id = ${org} AND status = 'active' AND publication_status = 'published'
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "produk-aktif": {
      const row = rowsFromResult<{ c: number }>(
        await sql`SELECT count(*)::int AS c FROM v9.business_products WHERE organization_id = ${org} AND status = 'active'`,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "pesanan-berjalan":
    case "pesanan-terbuka": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${org} AND status IN ('draft','confirmed','processing','ready')
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    case "pesanan-bulan-ini": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${org}
            AND order_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date
        `,
      )[0];
      const trendRows = rowsFromResult<{ m: string; c: number | string }>(
        await sql`
          SELECT to_char(bucket, 'YYYY-MM') AS m, COALESCE(sum(counts.c), 0)::text AS c
          FROM generate_series(
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date - interval '5 months',
            (date_trunc('month', now() AT TIME ZONE 'Asia/Jakarta'))::date,
            interval '1 month'
          ) AS bucket
          LEFT JOIN (
            SELECT to_char(order_date, 'YYYY-MM') AS k, count(*)::int AS c
            FROM v9.business_orders WHERE organization_id = ${org} GROUP BY 1
          ) AS counts ON counts.k = to_char(bucket, 'YYYY-MM')
          GROUP BY bucket ORDER BY bucket
        `,
      );
      return { ...base, value: countValue(row), trend: trendFromRows(trendRows), trendLabel: "Enam bulan terakhir · pesanan per bulan" };
    }
    case "pesanan-hari-ini": {
      const row = rowsFromResult<{ c: number }>(
        await sql`
          SELECT count(*)::int AS c FROM v9.business_orders
          WHERE organization_id = ${org} AND order_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
        `,
      )[0];
      return { ...base, value: countValue(row) };
    }
    default:
      return { ...base, value: "—", unavailable: true };
  }
}

/** Ambil data untuk seluruh widget audience; tiap widget dibatasi izinnya sendiri. */
export async function fetchAudienceWidgets(
  identity: AppIdentity,
  spec: DashboardSpec,
): Promise<WidgetData[]> {
  return Promise.all(
    spec.widgets.map(async (widget): Promise<WidgetData> => {
      if (!widgetAllowed(identity, widget.permission)) {
        return { key: widget.key, value: "Tidak berwenang", unavailable: false };
      }
      try {
        return await fetchWidget(identity, widget);
      } catch (reason) {
        console.warn(`[dashboard-widget:${widget.key}] Source unavailable`, safeErrorType(reason));
        return { key: widget.key, value: "Sumber tidak tersedia", unavailable: true };
      }
    }),
  );
}
