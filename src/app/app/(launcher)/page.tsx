import Link from "next/link";
import {getLauncherLayout} from "@/lib/launcher-layout";
import {getDashboardLayouts} from "@/lib/dashboard-layouts";
import {LAUNCHER_WIDGET_IDS, resolveDashboardLayout} from "@/lib/dashboard-layout-schema";
import {CustomWidgetCard} from "@/components/custom-widget-card";
import {LauncherWidgetGrid} from "@/components/launcher-widget-grid";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { APPS } from "@/config/apps";
import { canAccessApp } from "@/lib/app-access";
import { FIELDS_BY_SLUG } from "@/config/fields";
import { AppIcon, FieldMark } from "@/components/brand";
import { AppBanner } from "@/components/dash-kit";
import { APP_IDENTITY } from "@/config/app-identity";
import { Badge, Card, CardHeader, StatusBadge, Notice, ComingSoonBadge, EmptyState } from "@/components/ui";
import { DashboardAudience } from "@/components/dashboard-audience";
import { dashboardFor, type WidgetSpec } from "@/lib/dashboard-spec";
import { fetchAudienceWidgets } from "@/lib/dashboard-data";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Beranda Aplikasi" };

interface CountRow {
  count: number;
}

interface TaskRow {
  id: string;
  reference_no: string;
  title: string;
  field_key: string;
  assignee_label: string | null;
  due_date: string | null;
  priority: "tinggi" | "sedang" | "rendah";
  status: "belum" | "proses" | "selesai" | "dibatalkan";
  is_overdue: boolean;
  total_open_count: number;
  overdue_count: number;
}

interface FieldApplicationRow {
  field_key: string;
  name: string;
  short_name: string;
  route: string;
  mandate: string | null;
  is_enabled: boolean;
  unit_name: string | null;
}

interface AgendaRow {
  id: string;
  kind: "rapat" | "kegiatan";
  title: string;
  event_date: string;
  time_label: string | null;
  detail: string | null;
}

interface ProgramCountRow {
  active_count: number;
  total_count: number;
}

interface ApprovalSource {
  key: string;
  label: string;
  href: string;
  count: number;
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function fieldHome(row: FieldApplicationRow): string {
  const configured = FIELDS_BY_SLUG[row.field_key];
  return row.route?.startsWith("/app/bidang/")
    ? row.route
    : configured?.appHref ?? "/app/bidang/" + row.field_key;
}

export default async function AppHome() {
  const identity = await getIdentity();
  if (!identity) redirect("/masuk");

  const canReadOrganization = can(identity, "organization:read");
  const fieldScope = identity.field && can(identity, "field:" + identity.field + ":read")
    ? identity.field
    : null;
  const memberScope = can(identity, "member:self");
  const taskScope = canReadOrganization ? "organization" : fieldScope ? "field" : memberScope ? "member" : null;
  const canReadPrograms = canReadOrganization || Boolean(fieldScope);
  const agendaScope = canReadOrganization ? "organization" : fieldScope ? "field" : memberScope ? "public" : null;

  const tasksPromise = (async (): Promise<{ rows: TaskRow[]; unavailable: boolean }> => {
    if (!taskScope) return { rows: [], unavailable: false };
    try {
      const sql = getV9Sql();
      const rows = rowsFromResult<TaskRow>(await sql`
        WITH scoped_tasks AS (
          SELECT
            task.id::text AS id,
            task.reference_no,
            task.title,
            task.field_key,
            task.assignee_label,
            to_char(task.due_date, 'YYYY-MM-DD') AS due_date,
            task.priority,
            task.status,
            (
              COALESCE(
                task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date
                AND task.status NOT IN ('selesai', 'dibatalkan'),
                false
              )
            ) AS is_overdue
          FROM v9.field_tasks AS task
          WHERE task.organization_id = ${identity.organizationId}
            AND task.status NOT IN ('selesai', 'dibatalkan')
            AND (
              ${taskScope} = 'organization'
              OR (${taskScope} = 'field' AND task.field_key = ${fieldScope})
              OR (${taskScope} = 'member' AND task.assigned_to_user_id = ${identity.userId})
            )
        )
        SELECT
          scoped_tasks.*,
          (count(*) OVER ())::int AS total_open_count,
          (count(*) FILTER (WHERE is_overdue) OVER ())::int AS overdue_count
        FROM scoped_tasks
        ORDER BY is_overdue DESC, due_date ASC NULLS LAST, title ASC
        LIMIT 8
      `);
      return { rows, unavailable: false };
    } catch (reason) {
      console.warn("[launcher-tasks] Source unavailable", safeErrorType(reason));
      return { rows: [], unavailable: true };
    }
  })();

  const canReadAnyField = canReadOrganization || Boolean(fieldScope);
  const fieldsPromise = (async (): Promise<{ rows: FieldApplicationRow[]; unavailable: boolean }> => {
    if (!canReadAnyField) return { rows: [], unavailable: false };
    try {
      const sql = getV9Sql();
      const rows = rowsFromResult<FieldApplicationRow>(await sql`
        SELECT
          application.field_key,
          application.name,
          application.short_name,
          application.route,
          application.mandate,
          application.is_enabled,
          unit.name AS unit_name
        FROM v9.field_applications AS application
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = application.unit_id
          AND unit.organization_id = application.organization_id
        WHERE application.organization_id = ${identity.organizationId}
          AND (${canReadOrganization} = true OR application.field_key = ${fieldScope})
        ORDER BY application.display_order, application.name
      `);
      return { rows, unavailable: false };
    } catch (reason) {
      console.warn("[launcher-fields] Registry unavailable", safeErrorType(reason));
      return { rows: [], unavailable: true };
    }
  })();

  const programsPromise = (async (): Promise<{ row: ProgramCountRow | null; unavailable: boolean }> => {
    if (!canReadPrograms) return { row: null, unavailable: false };
    try {
      const sql = getV9Sql();
      const row = rowsFromResult<ProgramCountRow>(await sql`
        SELECT
          count(*) FILTER (WHERE status = 'active')::int AS active_count,
          count(*)::int AS total_count
        FROM v9.field_programs
        WHERE organization_id = ${identity.organizationId}
          AND (${fieldScope}::text IS NULL OR field_key = ${fieldScope})
      `)[0] ?? { active_count: 0, total_count: 0 };
      return { row, unavailable: false };
    } catch (reason) {
      console.warn("[launcher-programs] Source unavailable", safeErrorType(reason));
      return { row: null, unavailable: true };
    }
  })();

  const agendaPromise = (async (): Promise<{ rows: AgendaRow[]; unavailable: boolean }> => {
    if (!agendaScope) return { rows: [], unavailable: false };
    try {
      const sql = getV9Sql();
      const rows = rowsFromResult<AgendaRow>(await sql`
        SELECT *
        FROM (
          SELECT
            meeting.id::text AS id,
            'rapat'::text AS kind,
            meeting.title,
            meeting.meeting_date::text AS event_date,
            meeting.time_label,
            meeting.location AS detail
          FROM v9.secretariat_meetings AS meeting
          WHERE meeting.organization_id = ${identity.organizationId}
            AND meeting.status = 'scheduled'
            AND meeting.meeting_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (
              ${agendaScope} = 'organization'
              OR (${agendaScope} = 'public' AND meeting.meeting_type = 'anggota' AND meeting.open_to_public = true)
            )
          UNION ALL
          SELECT
            activity.id::text AS id,
            'kegiatan'::text AS kind,
            activity.title,
            activity.activity_date::text AS event_date,
            to_char(activity.start_time, 'HH24:MI') AS time_label,
            activity.location AS detail
          FROM v9.field_activities AS activity
          WHERE activity.organization_id = ${identity.organizationId}
            AND activity.status IN ('scheduled', 'in_progress')
            AND activity.activity_date >= (now() AT TIME ZONE 'Asia/Jakarta')::date
            AND (
              ${agendaScope} = 'organization'
              OR (${agendaScope} = 'field' AND activity.field_key = ${fieldScope})
              OR (${agendaScope} = 'public' AND activity.open_to_public = true)
            )
        ) AS upcoming
        ORDER BY event_date ASC, time_label ASC NULLS LAST
        LIMIT 8
      `);
      return { rows, unavailable: false };
    } catch (reason) {
      console.warn("[launcher-agenda] Source unavailable", safeErrorType(reason));
      return { rows: [], unavailable: true };
    }
  })();

  const canReadFinanceApprovals = can(identity, "approval:read") || can(identity, "finance:journal:approve");
  const canReadMembershipApprovals = can(identity, "field:organisasi:review");
  const canReadWorkplanApprovals = can(identity, "approval:read") || can(identity, "organization:team:approve");
  const canReadAnyApprovals = canReadFinanceApprovals || canReadMembershipApprovals || canReadWorkplanApprovals;
  const approvalsPromise = (async (): Promise<{ sources: ApprovalSource[]; unavailable: boolean }> => {
    const sources: ApprovalSource[] = [];
    if (!canReadAnyApprovals) return { sources, unavailable: false };
    try {
      const sql = getV9Sql();
      const jobs: { key: string; label: string; href: string; query: Promise<unknown> }[] = [];
      if (canReadFinanceApprovals) {
        jobs.push({
          key: "finance",
          label: "Jurnal keuangan",
          href: "/app/keuangan/jurnal",
          query: sql`SELECT count(*)::int AS count FROM v9.finance_journals WHERE organization_id = ${identity.organizationId} AND status = 'submitted'`,
        });
      }
      if (canReadMembershipApprovals) {
        jobs.push({
          key: "membership",
          label: "Pengajuan keanggotaan",
          href: "/app/pengurus/persetujuan",
          query: sql`SELECT count(*)::int AS count FROM v9.membership_interests WHERE organization_id = ${identity.organizationId} AND status IN ('submitted', 'under_review')`,
        });
      }
      if (canReadWorkplanApprovals) {
        jobs.push({
          key: "workplans",
          label: "Rencana kerja bidang",
          href: "/app/pengurus/persetujuan",
          query: sql`SELECT count(*)::int AS count FROM v9.field_workplans WHERE organization_id = ${identity.organizationId} AND status = 'submitted'`,
        });
      }
      const results = await Promise.all(jobs.map((job) => job.query));
      for (let index = 0; index < jobs.length; index += 1) {
        const count = rowsFromResult<CountRow>(results[index])[0]?.count ?? 0;
        sources.push({ key: jobs[index].key, label: jobs[index].label, href: jobs[index].href, count: Number(count) });
      }
      return { sources, unavailable: false };
    } catch (reason) {
      console.warn("[launcher-approvals] Queues unavailable", safeErrorType(reason));
      return { sources: [], unavailable: true };
    }
  })();

  // All section queries depend only on identity and the scope values above,
  // so they run together: one wait instead of one database round trip each.
  const [tasksResult, fieldsResult, programsResult, agendaResult, approvalsResult, launcherLayout, dashboardsLayout] = await Promise.all([
    tasksPromise,
    fieldsPromise,
    programsPromise,
    agendaPromise,
    approvalsPromise,
    getLauncherLayout(identity.organizationId),
    getDashboardLayouts(identity.organizationId),
  ]);
  const tasks = tasksResult.rows;
  const tasksUnavailable = tasksResult.unavailable;
  const fields = fieldsResult.rows;
  const fieldsUnavailable = fieldsResult.unavailable;
  const programs = programsResult.row;
  const programsUnavailable = programsResult.unavailable;
  const agenda = agendaResult.rows;
  const agendaUnavailable = agendaResult.unavailable;
  const approvalSources = approvalsResult.sources;
  const approvalsUnavailable = approvalsResult.unavailable;
  const accessibleFields = fields.filter((row) =>
    row.is_enabled && APPS.some((app) => app.key === row.field_key && canAccessApp(identity, app.key)),
  );

  const accessibleApps = APPS.filter((app) =>
    app.group !== "bidang" && app.key !== "launcher" && canAccessApp(identity, app.key),
  );
  const accessibleAppCount = accessibleApps.filter((app) => !app.comingSoon).length;
  const activeTaskCount = tasks[0]?.total_open_count ?? 0;
  const overdueTaskCount = tasks[0]?.overdue_count ?? 0;
  const pendingApprovalCount = approvalSources.reduce((total, source) => total + source.count, 0);
  const taskHref = memberScope
    ? "/app/anggota/tugas"
    : fieldScope
      ? "/app/bidang/" + fieldScope + "/tugas"
      : "/app/pengurus/tugas";
  const agendaHref = memberScope
    ? "/app/agenda"
    : can(identity, "secretariat:read")
      ? "/app/sekretariat/agenda"
      : fieldScope
        ? "/app/bidang/" + fieldScope + "/program"
        : "/app/pengurus/rapat";
  const programHref = fieldScope
    ? "/app/bidang/" + fieldScope + "/program"
    : "/app/pengurus/program";

  // Dashboard 9.12: angka ringkas TANPA metadata dekoratif dihapus; ringkasan
  // angka kini tampil pada DashboardAudience dengan sumber/definisi/izin.
  const dashSpec = dashboardFor(identity.roleKey);
  // Tata letak per dashboard domain & per peran (Dashboard Builder): urutan dan
  // visibilitas widget mengikuti baris tersimpan (per peran → bawaan domain →
  // susunan dasar organisasi → bawaan sistem). Layout hanya mengatur tampilan.
  const canvas = resolveDashboardLayout(dashboardsLayout.rows, dashSpec.audience, identity.roleKey, launcherLayout.settings);
  const widgetSpecs = new Map<string, WidgetSpec>(dashSpec.widgets.map((widget) => [widget.key, widget] as [string, WidgetSpec]));
  const orderedWidgets = canvas.settings.order
    .map((key) => widgetSpecs.get(key))
    .filter((widget): widget is WidgetSpec => Boolean(widget));
  const audienceWidgets = await fetchAudienceWidgets(identity, { ...dashSpec, widgets: orderedWidgets });
  const customById = new Map<string, (typeof canvas.settings.customWidgets)[number]>(canvas.settings.customWidgets.map((widget) => [widget.id, widget] as [string, (typeof canvas.settings.customWidgets)[number]]));
  const berandaOrder = canvas.settings.order.filter((key) => LAUNCHER_WIDGET_IDS.includes(key) || customById.has(key));
  const customWidgetNodes = Object.fromEntries(
    canvas.settings.customWidgets
      .filter((widget) => berandaOrder.includes(widget.id))
      .map((widget) => [widget.id, <CustomWidgetCard key={widget.id} widget={widget} />]),
  );
  const facts = [
    (accessibleAppCount + accessibleFields.length) + " aplikasi dapat diakses",
  ];

  return (
    <div className="pb-12">
      <AppBanner
        {...APP_IDENTITY.launcher}
        eyebrow={"Beranda Aplikasi · Selamat datang, " + identity.name.split(" ")[0]}
        title="Apa yang perlu Anda kerjakan hari ini?"
        lead={"Konteks aktif: " + identity.scope + ". " + identity.note}
        badge={
          <span className="rounded-full bg-[var(--sb-accent-300)]/18 px-2.5 py-1 text-[10px] font-bold text-[var(--sb-accent-200)] ring-1 ring-inset ring-[var(--sb-accent-300)]/30">
            {identity.role + " · " + identity.scope}
          </span>
        }
        facts={facts}
        actions={[
          { href: "/app/cepat", label: "Buat cepat", primary: true },
          ...(canAccessApp(identity, "studio") ? [{ href: "/studio", label: "Studio Pengelola" }] : []),
        ]}
      />

      {!launcherLayout.available || !dashboardsLayout.available ? <div className="mb-4"><Notice tone="warning" title="Susunan bawaan dipakai sementara">Pengaturan tata letak belum dapat dimuat. Ini tidak mengubah hak akses; sumber data tiap widget tetap diperiksa secara terpisah.</Notice></div> : null}

      <DashboardAudience spec={{ ...dashSpec, widgets: orderedWidgets }} widgets={audienceWidgets} scopeNote={dashSpec.scopeNote} />

      <LauncherWidgetGrid settings={{ columns: canvas.settings.columns, order: berandaOrder }} widgets={{
        directory: (<Card>
            <CardHeader
              title="Pilih aplikasi"
              subtitle="Aplikasi ditampilkan sesuai kewenangan akun"
              action={<Link href="/app/bidang" className="text-[12px] font-semibold text-primary-700">Peta bidang →</Link>}
            />
            <div className="grid gap-2.5 p-4 sm:grid-cols-2">
              {accessibleApps.length ? accessibleApps.map((app) => app.comingSoon ? (
                <div
                  key={app.key}
                  aria-disabled="true"
                  className="flex cursor-not-allowed items-start gap-3 rounded-sb-sm border border-dashed border-line bg-[var(--sb-surface-2)] p-3 opacity-80"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--sb-border)] text-muted2">
                    <AppIcon name={app.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-muted">
                      {app.name}
                      {app.badge ? <Badge tone="neutral">{app.badge}</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted2">{app.description}</span>
                    <span className="mt-2 inline-flex"><ComingSoonBadge /></span>
                  </span>
                </div>
              ) : (
                <Link key={app.key} href={app.href} className="group flex items-start gap-3 rounded-sb-sm border border-line bg-white p-3 transition hover:border-primary-300 hover:bg-primary-50/40">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-100 text-primary-800">
                    <AppIcon name={app.icon} size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-ink group-hover:text-primary-800">
                      {app.name}
                      {app.badge ? <Badge tone="accent">{app.badge}</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{app.description}</span>
                  </span>
                </Link>
              )) : (
                <div className="sm:col-span-2">
                  <EmptyState
                    title="Belum ada aplikasi tambahan"
                    body="Aplikasi lain akan muncul di sini saat organisasi memberikannya kepada akun Anda."
                  />
                </div>
              )}
            </div>
          </Card>),
        fields: (canReadAnyField ? (
            <Card>
              <CardHeader title="Aplikasi bidang" subtitle="Daftar bidang dan status aktif dibaca dari organisasi" />
              {fieldsUnavailable ? (
                <div className="p-4"><Notice tone="danger" title="Bidang belum termuat">Status aplikasi bidang akan tampil setelah berhasil dibaca dari server. Coba lagi beberapa saat lagi.</Notice></div>
              ) : accessibleFields.length ? (
                <div className="grid gap-2 p-3 sm:grid-cols-2">
                  {accessibleFields.map((field) => {
                    const visual = FIELDS_BY_SLUG[field.field_key];
                    return (
                      <Link key={field.field_key} href={fieldHome(field)} className="flex items-start gap-3 rounded-sb-sm border border-line bg-white p-3 transition hover:border-primary-300">
                        <FieldMark icon={visual?.icon ?? "users"} accent={visual?.accent ?? "#5d8432"} />
                        <span className="min-w-0">
                          <span className="block text-[12.5px] font-semibold text-ink">{field.short_name || field.name}</span>
                          <span className="mt-0.5 block text-[11px] text-muted">{field.unit_name ?? "Unit organisasi"}</span>
                          <span className="mt-1 inline-block"><Badge tone="success">Aktif</Badge></span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4">
                  <EmptyState
                    title="Belum ada bidang yang aktif"
                    body="Aplikasi bidang akan muncul setelah diaktifkan organisasi dan diberikan kepada akun Anda."
                  />
                </div>
              )}
            </Card>
          ) : null),
        tasks: (<Card>
            <CardHeader title="Tugas yang dapat Anda lihat" subtitle="Data tugas tersimpan pada layanan organisasi" />
            {tasksUnavailable ? (
              <div className="p-4"><Notice tone="danger" title="Tugas belum termuat">Kami menahan daftar ini sampai data berhasil dibaca, agar Anda tidak melihat informasi yang keliru. Coba lagi beberapa saat lagi.</Notice></div>
            ) : tasks.length ? (
              <ul className="divide-y divide-line">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-start gap-2.5 px-5 py-3">
                    <span className={"mt-1.5 h-2 w-2 shrink-0 rounded-full " + (task.is_overdue ? "bg-[var(--sb-danger)]" : task.priority === "tinggi" ? "bg-accent" : "bg-primary-400")} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium leading-snug text-ink">{task.title}</div>
                      <div className="mt-0.5 text-[10.5px] text-muted2">
                        {(FIELDS_BY_SLUG[task.field_key]?.shortName ?? task.field_key) + " · " + (task.due_date ? formatDateID(task.due_date, "short") : "Tanpa tenggat")}
                        {task.assignee_label ? " · " + task.assignee_label : ""}
                      </div>
                    </div>
                    <StatusBadge status={task.is_overdue ? "Terlambat" : task.status === "proses" ? "Proses" : "Belum"} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4">
                <EmptyState
                  title="Belum ada tugas terbuka"
                  body="Semua tugas di lingkup akun ini sudah selesai atau belum ada yang ditugaskan kepada Anda."
                  action={taskScope ? { href: taskHref, label: "Buka daftar tugas" } : { href: "/app/cepat", label: "Buat tugas" }}
                />
              </div>
            )}
            {taskScope ? <div className="border-t border-line px-5 py-3"><Link href={taskHref} className="text-[11.5px] font-semibold text-primary-700">Buka daftar tugas →</Link></div> : null}
          </Card>),
        agenda: (<Card>
            <CardHeader title="Agenda terdekat" action={agendaScope ? <Link href={agendaHref} className="text-[11.5px] font-semibold text-primary-700">Kalender</Link> : undefined} />
            {agendaUnavailable ? (
              <div className="p-4"><Notice tone="danger" title="Agenda belum termuat">Agenda akan tampil setelah berhasil dibaca dari server. Coba lagi beberapa saat lagi.</Notice></div>
            ) : agenda.length ? (
              <ul className="divide-y divide-line">
                {agenda.map((item) => (
                  <li key={item.kind + item.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-medium text-ink">{item.title}</div>
                      <span className="shrink-0 text-[10.5px] font-semibold text-accent-700">{formatDateID(item.event_date, "short")}</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-muted2">
                      {(item.kind === "rapat" ? "Rapat" : "Kegiatan") + (item.time_label ? " · " + item.time_label : "") + (item.detail ? " · " + item.detail : "")}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4">
                <EmptyState
                  title="Belum ada agenda mendatang"
                  body="Rapat dan kegiatan yang akan datang akan muncul di sini."
                  action={agendaScope ? { href: agendaHref, label: "Buka kalender" } : { href: "/app", label: "Kembali ke beranda" }}
                />
              </div>
            )}
          </Card>),
        approvals: (canReadAnyApprovals ? (
            <Card>
              <CardHeader title="Persetujuan" subtitle="Antrean domain yang memang dapat Anda tinjau" />
              {approvalsUnavailable ? (
                <div className="p-4"><Notice tone="danger" title="Antrean belum termuat">Kami menahan angka ini sampai berhasil dibaca, agar Anda tidak mengambil keputusan dari data yang keliru.</Notice></div>
              ) : approvalSources.length ? (
                <ul className="divide-y divide-line">
                  {approvalSources.map((source) => (
                    <li key={source.key} className="flex items-center justify-between gap-3 px-5 py-3">
                      <Link href={source.href} className="text-[12px] font-medium text-ink hover:text-primary-700">{source.label}</Link>
                      <Badge tone={source.count > 0 ? "warning" : "neutral"}>{source.count}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-4">
                  <EmptyState
                    title="Tidak ada yang menunggu"
                    body="Semua pengajuan yang menjadi kewenangan Anda sudah diputuskan."
                    action={{ href: "/app/pengurus/persetujuan", label: "Buka kotak persetujuan" }}
                  />
                </div>
              )}
              <div className="border-t border-line px-5 py-3"><Link href="/app/pengurus/persetujuan" className="text-[11.5px] font-semibold text-primary-700">Buka kotak persetujuan →</Link></div>
            </Card>
          ) : null),
        notifications: (<Notice tone="info" title="Notifikasi tugas">
            <Link href="/app/notifikasi" className="font-semibold underline">Buka pusat notifikasi</Link> untuk melihat penugasan aktif kepada Anda dan menyimpan status baca di server.
          </Notice>),
        ...customWidgetNodes,
      }} />
    </div>
  );
}
