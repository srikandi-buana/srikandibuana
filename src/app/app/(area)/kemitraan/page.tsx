import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, CardHeader, EmptyState, Notice, PageHeader } from "@/components/ui";
import { CoreShell } from "@/components/core-shell";
import { CORE_NAV, type AppKey } from "@/config/apps";
import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { updatePartnershipInquiry, convertPartnershipInquiryToProspect } from "@/app/actions/partnership-inquiries";

export const metadata: Metadata = { title: "Kemitraan Kelembagaan" };
export const dynamic = "force-dynamic";

type InquiryStatus =
  | "submitted" | "under_review" | "needs_information" | "qualified"
  | "proposal" | "negotiation" | "converted" | "declined" | "closed";

interface InquirySummary {
  submitted_count: number;
  review_count: number;
  needs_information_count: number;
  qualified_count: number;
  active_discussion_count: number;
  converted_count: number;
}

interface InquiryRow {
  id: string;
  reference_no: string;
  institution_name: string;
  institution_type: string;
  government_level: string | null;
  country: string;
  coverage_scope: string;
  coverage_description: string;
  contact_name: string;
  contact_role: string;
  email: string;
  email_verified_at: string | null;
  phone: string | null;
  website: string | null;
  cooperation_area: string;
  cooperation_title: string;
  cooperation_summary: string;
  contribution_offer: string | null;
  requested_support: string | null;
  expected_beneficiaries: string | null;
  assigned_unit: string;
  status: InquiryStatus;
  review_note: string | null;
  next_action: string | null;
  next_action_date: string | null;
  due_diligence_basis: string | null;
  due_diligence_verified_at: string | null;
  business_partner_id: string | null;
  created_at: string;
}

const UNIT_LABEL: Record<string, string> = {
  secretariat: "Sekretariat / Pengurus Pusat",
  organisasi: "Bidang Organisasi",
  pertanian: "Bidang Pertanian & Produksi",
  pelatihan: "Bidang Pemberdayaan & Pelatihan",
  usaha: "Bidang Usaha & Kemitraan",
};

const STATUS_LABEL: Record<InquiryStatus, string> = {
  submitted: "Pengajuan baru",
  under_review: "Sedang ditinjau",
  needs_information: "Memerlukan informasi",
  qualified: "Layak ditindaklanjuti",
  proposal: "Penyusunan proposal",
  negotiation: "Pembahasan / negosiasi",
  converted: "Masuk CRM prospek",
  declined: "Tidak dilanjutkan",
  closed: "Ditutup",
};

const STATUS_TONE: Record<InquiryStatus, "neutral" | "warning" | "info" | "success" | "danger"> = {
  submitted: "warning",
  under_review: "info",
  needs_information: "warning",
  qualified: "success",
  proposal: "info",
  negotiation: "info",
  converted: "success",
  declined: "danger",
  closed: "neutral",
};

const TRANSITIONS: Record<InquiryStatus, InquiryStatus[]> = {
  submitted: ["under_review", "needs_information", "declined", "closed"],
  under_review: ["needs_information", "qualified", "declined", "closed"],
  needs_information: ["under_review", "qualified", "declined", "closed"],
  qualified: ["proposal", "negotiation", "declined", "closed"],
  proposal: ["negotiation", "declined", "closed"],
  negotiation: ["proposal", "declined", "closed"],
  converted: [],
  declined: [],
  closed: [],
};

const TYPE_LABEL: Record<string, string> = {
  government: "Pemerintah",
  ngo_foundation: "NGO / Yayasan",
  company: "Perusahaan",
  buyer: "Pembeli / Importir",
  academic: "Perguruan tinggi / Riset",
  cooperative: "Koperasi",
  community: "Organisasi komunitas",
  individual: "Perwakilan independen",
  other: "Lainnya",
};

const AREA_LABEL: Record<string, string> = {
  program_support: "Program pemberdayaan",
  funding: "Pendanaan / hibah",
  technical_assistance: "Pendampingan teknis",
  market_access: "Akses pasar",
  product_purchase: "Pembelian hasil / offtake",
  training: "Pelatihan / kapasitas",
  research: "Riset / kajian",
  certification: "Sertifikasi / standar",
  policy_coordination: "Koordinasi kebijakan",
  other: "Lainnya",
};

const GOVERNMENT_LABEL: Record<string, string> = {
  national: "Pusat / kementerian",
  province: "Provinsi",
  regency_city: "Kabupaten / kota",
  district: "Kecamatan",
  village: "Desa / kelurahan",
};

const COVERAGE_LABEL: Record<string, string> = {
  international: "Internasional",
  national: "Nasional",
  province: "Provinsi",
  regency_city: "Kabupaten / kota",
  district: "Kecamatan",
  village: "Desa / kelurahan",
  multi_region: "Beberapa wilayah",
};

function dateLabel(value: string | null): string {
  if (!value) return "Belum ditentukan";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

function timeLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(date);
}

function resultMessage(result?: string): { tone: "success" | "warning" | "danger"; text: string } | null {
  const messages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
    updated: { tone: "success", text: "Catatan penjajakan berhasil diperbarui dan perubahan dicatat pada audit organisasi." },
    converted: { tone: "success", text: "Pengajuan yang sudah diverifikasi berhasil dimasukkan ke CRM sebagai prospek. Statusnya belum menjadi mitra aktif." },
    stale: { tone: "warning", text: "Catatan telah berubah atau tidak lagi tersedia. Muat ulang daftar sebelum melanjutkan." },
    invalid: { tone: "warning", text: "Data tindak lanjut tidak valid. Periksa kembali isian." },
    "transition-blocked": { tone: "warning", text: "Perubahan status tidak sesuai dengan tahapan penjajakan yang diizinkan." },
    "email-unverified": { tone: "warning", text: "Email kontak belum diverifikasi melalui tautan otomatis. Status Layak dan konversi CRM belum dapat dilakukan." },
    "verification-required": { tone: "warning", text: "Sebelum status dinyatakan layak, periksa identitas lembaga dan kewenangan kontak serta centang pernyataan verifikasi." },
    "verification-note-required": { tone: "warning", text: "Catatan peninjauan minimal 12 karakter wajib diisi saat menetapkan status layak." },
    "verification-basis-required": { tone: "warning", text: "Dasar pemeriksaan due diligence minimal 12 karakter wajib dicatat saat menetapkan status layak." },
    "conversion-blocked": { tone: "warning", text: "Prospek belum dapat dimasukkan ke CRM. Pastikan sudah layak, terverifikasi, ditugaskan ke Bidang Usaha, dan aplikasi Usaha aktif." },
  };
  return result ? messages[result] ?? null : null;
}

export default async function InstitutionalPartnershipWorkspace({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; result?: string }>;
}) {
  const identity = await requireIdentity();
  const isSecretariat = can(identity, "secretariat:read");
  const canManageSecretariat = can(identity, "secretariat:letters:write");
  const visibleUnits = ["organisasi", "pertanian", "pelatihan", "usaha"].filter((unit) =>
    can(identity, `field:${unit}:read`),
  );
  if (!isSecretariat && visibleUnits.length === 0) notFound();

  const activeField = visibleUnits[0] as AppKey | undefined;
  const activeApp: AppKey = isSecretariat ? "sekretariat" : activeField ?? "launcher";
  const nav = isSecretariat
    ? [
        { label: "Sekretariat", items: CORE_NAV.sekretariat },
        { label: "Lintas aplikasi", items: [
          { label: "Kemitraan Kelembagaan", href: "/app/kemitraan" },
          { label: "Pengurus Harian", href: "/app/pengurus" },
          { label: "Semua aplikasi", href: "/app" },
        ] },
      ]
    : [
        { label: "Kelembagaan", items: [{ label: "Kemitraan Kelembagaan", href: "/app/kemitraan" }] },
        { label: "Lintas aplikasi", items: [{ label: "Semua aplikasi", href: "/app" }] },
      ];

  const { q = "", status = "", result: resultKey } = await searchParams;
  const searchQuery = q.trim().slice(0, 100);
  const selectedStatus = Object.hasOwn(STATUS_LABEL, status) ? status : "";
  const sql = getV9Sql();
  const allowedUnits = isSecretariat ? ["secretariat", "organisasi", "pertanian", "pelatihan", "usaha"] : visibleUnits;

  const [summaryResult, inquiriesResult] = await Promise.all([
    sql`
      SELECT
        count(*) FILTER (WHERE status = 'submitted')::int AS submitted_count,
        count(*) FILTER (WHERE status = 'under_review')::int AS review_count,
        count(*) FILTER (WHERE status = 'needs_information')::int AS needs_information_count,
        count(*) FILTER (WHERE status = 'qualified')::int AS qualified_count,
        count(*) FILTER (WHERE status IN ('proposal','negotiation'))::int AS active_discussion_count,
        count(*) FILTER (WHERE status = 'converted')::int AS converted_count
      FROM v9.partnership_inquiries
      WHERE organization_id = ${identity.organizationId}
        AND (${isSecretariat} OR assigned_unit = ANY(${allowedUnits}::text[]))
    `,
    sql`
      SELECT
        id::text AS id,
        reference_no,
        institution_name,
        institution_type,
        government_level,
        country,
        coverage_scope,
        coverage_description,
        contact_name,
        contact_role,
        email,
        email_verified_at,
        phone,
        website,
        cooperation_area,
        cooperation_title,
        cooperation_summary,
        contribution_offer,
        requested_support,
        expected_beneficiaries,
        assigned_unit,
        status,
        review_note,
        next_action,
        next_action_date::text AS next_action_date,
        due_diligence_basis,
        due_diligence_verified_at,
        business_partner_id::text AS business_partner_id,
        created_at
      FROM v9.partnership_inquiries
      WHERE organization_id = ${identity.organizationId}
        AND (${isSecretariat} OR assigned_unit = ANY(${allowedUnits}::text[]))
        AND (
          ${selectedStatus} = ''
          OR status = ${selectedStatus}
        )
        AND (
          ${searchQuery} = ''
          OR reference_no ILIKE ${'%' + searchQuery + '%'}
          OR institution_name ILIKE ${'%' + searchQuery + '%'}
          OR COALESCE(email, '') ILIKE ${'%' + searchQuery + '%'}
          OR contact_name ILIKE ${'%' + searchQuery + '%'}
          OR coverage_description ILIKE ${'%' + searchQuery + '%'}
        )
      ORDER BY
        CASE status
          WHEN 'submitted' THEN 1
          WHEN 'under_review' THEN 2
          WHEN 'needs_information' THEN 3
          WHEN 'qualified' THEN 4
          WHEN 'proposal' THEN 5
          WHEN 'negotiation' THEN 6
          WHEN 'converted' THEN 7
          WHEN 'declined' THEN 8
          ELSE 9
        END,
        created_at DESC
      LIMIT 100
    `,
  ]);

  const summary = rowsFromResult<InquirySummary>(summaryResult)[0] ?? {
    submitted_count: 0, review_count: 0, needs_information_count: 0,
    qualified_count: 0, active_discussion_count: 0, converted_count: 0,
  };
  const inquiries = rowsFromResult<InquiryRow>(inquiriesResult);
  const notice = resultMessage(resultKey);
  const canUpdateAssignedUnit = canManageSecretariat;
  const canConvertToCrm = can(identity, "field:usaha:business:write");

  return (
    <CoreShell
      identity={identity}
      activeApp={activeApp}
      nav={nav}
    >
      <div className="pb-10">
        <PageHeader
          eyebrow="Penjajakan kelembagaan"
          title="Kemitraan & koordinasi eksternal"
          description={isSecretariat
            ? "Antrean pengajuan dari pemerintah, NGO, yayasan, perusahaan, pembeli, akademisi, dan jaringan masyarakat. Sekretariat memeriksa mandat, cakupan wilayah, lalu mengarahkan ke bidang yang berwenang."
            : "Daftar hanya menampilkan pengajuan yang ditugaskan ke bidang Anda. Tindak lanjuti sesuai mandat bidang dan catat langkah berikutnya."}
        />

        <WorkflowGuide
          title="Alur penanganan pengajuan kelembagaan"
          summary="Pengajuan publik masuk sebagai prospek awal. Pengesahan lembaga, pemeriksaan kontak, dan keputusan kerja sama tetap dilakukan oleh pihak organisasi yang berwenang."
          steps={[
            { title: "Terima dan triase", owner: "Sekretariat", detail: "Periksa identitas lembaga, jenis kewenangan, wilayah, bidang usulan, serta kanal kontak." },
            { title: "Tetapkan penanggung jawab bidang", owner: "Sekretariat / Pengurus", detail: "Rutekan pengajuan ke Sekretariat, Organisasi, Pertanian, Pelatihan, atau Usaha sesuai mandat dan cakupan kerja." },
            { title: "Verifikasi due diligence", owner: "Bidang penerima", detail: "Pastikan kontak berwenang dan identitas lembaga dapat dipertanggungjawabkan. Catat dasar pemeriksaan sebelum status Layak." },
            { title: "Proposal dan kesepakatan", owner: "Pengurus berwenang", detail: "Susun proposal, ruang lingkup, sumber daya, dan persetujuan. Pengajuan tidak otomatis menjadi mitra aktif." },
          ]}
          input="Formulir publik, mandat lembaga, tingkat kewenangan, wilayah cakupan, bidang kerja sama, dan kontak perwakilan."
          output="Nomor referensi, unit penanggung jawab, tahapan penjajakan, catatan verifikasi, serta tindak lanjut yang dapat diaudit."
          note="Akun portal eksternal dan akses data tidak dibuat dari pengajuan. Akses hanya dapat diberikan melalui proses terpisah setelah dasar dan lingkupnya disetujui."
        />

        {notice ? (
          <div className="mt-4"><Notice tone={notice.tone} title="Pembaruan penjajakan">{notice.text}</Notice></div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SummaryCard label="Pengajuan baru" value={summary.submitted_count} note="Perlu triase" />
          <SummaryCard label="Sedang ditinjau" value={summary.review_count} note="Dalam pemeriksaan" />
          <SummaryCard label="Memerlukan informasi" value={summary.needs_information_count} note="Menunggu kelengkapan" />
          <SummaryCard label="Layak ditindaklanjuti" value={summary.qualified_count} note="Due diligence tercatat" />
          <SummaryCard label="Proposal / negosiasi" value={summary.active_discussion_count} note="Pembahasan berjalan" />
          <SummaryCard label="Masuk CRM prospek" value={summary.converted_count} note="Belum otomatis mitra aktif" />
        </div>

        <form method="get" action="/app/kemitraan" className="mt-5 grid gap-2 rounded-[14px] border border-line bg-white p-3 sm:grid-cols-[minmax(180px,1fr)_190px_auto_auto] sm:items-end">
          <div>
            <label htmlFor="partnership-search" className="mb-1 block text-[10.5px] font-semibold text-ink2">Cari pengajuan</label>
            <input id="partnership-search" name="q" type="search" maxLength={100} defaultValue={searchQuery} className="sb-input min-h-10" placeholder="Lembaga, nomor, kontak, email, wilayah" />
          </div>
          <div>
            <label htmlFor="partnership-status" className="mb-1 block text-[10.5px] font-semibold text-ink2">Status</label>
            <select id="partnership-status" name="status" defaultValue={selectedStatus} className="sb-input min-h-10">
              <option value="">Semua status</option>
              {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <button type="submit" className="sb-btn sb-btn-primary min-h-10">Terapkan</button>
          <Link href="/app/kemitraan" className="sb-btn sb-btn-outline min-h-10">Reset</Link>
        </form>

        <div className="mt-4">
          <Card>
            <CardHeader
              title="Antrean pengajuan kelembagaan"
              subtitle={`${inquiries.length} catatan ditampilkan · maksimal 100 pengajuan terbaru`}
              action={<Badge tone="neutral">{isSecretariat ? "Lintas bidang" : "Sesuai penugasan bidang"}</Badge>}
            />
            {inquiries.length ? (
              <div className="divide-y divide-line">
                {inquiries.map((row) => {
                  const validTransitions = TRANSITIONS[row.status].filter((next) => next !== "qualified" || Boolean(row.email_verified_at));
                  const transitions = [
                    ...(canUpdateAssignedUnit && validTransitions.length ? [row.status] : []),
                    ...validTransitions,
                  ];
                  const canEditRow = canManageSecretariat || can(identity, `field:${row.assigned_unit}:*`);
                  const canPromote = canConvertToCrm && row.assigned_unit === "usaha" &&
                    ["qualified", "proposal", "negotiation"].includes(row.status) &&
                    Boolean(row.email_verified_at) && Boolean(row.due_diligence_verified_at) && !row.business_partner_id;
                  return (
                    <article key={row.id} className="px-4 py-4 sm:px-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] text-muted2">{row.reference_no} · {timeLabel(row.created_at)}</div>
                          <h2 className="mt-1 text-[14px] font-bold text-ink">{row.institution_name}</h2>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge tone="neutral">{TYPE_LABEL[row.institution_type] ?? row.institution_type}</Badge>
                            <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                            {row.email_verified_at ? <Badge tone="success">Email kontak terverifikasi</Badge> : <Badge tone="warning">Menunggu verifikasi email</Badge>}
                            {row.due_diligence_verified_at ? <Badge tone="success">Kontak & mandat diperiksa</Badge> : <Badge tone="warning">Belum due diligence</Badge>}
                          </div>
                        </div>
                        <div className="rounded-lg bg-paper px-3 py-2 text-[10.5px]">
                          <div className="text-muted2">Penanggung jawab awal</div>
                          <div className="mt-0.5 font-semibold text-ink">{UNIT_LABEL[row.assigned_unit]}</div>
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 lg:grid-cols-[1.1fr_1fr]">
                        <div className="space-y-2 text-[11px] leading-relaxed text-ink2">
                          <div><span className="font-semibold">Kewenangan / cakupan:</span> {row.government_level ? `${GOVERNMENT_LABEL[row.government_level] ?? row.government_level} · ` : ""}{COVERAGE_LABEL[row.coverage_scope] ?? row.coverage_scope} · {row.country}</div>
                          <p>{row.coverage_description}</p>
                          <div className="border-t border-line pt-2">
                            <div className="font-semibold text-ink">{row.contact_name} · {row.contact_role}</div>
                            <div><a href={`mailto:${row.email}`} className="text-primary-700 underline">{row.email}</a>{row.phone ? ` · ${row.phone}` : ""}</div>
                            {row.website ? <a href={row.website} target="_blank" rel="noreferrer" className="text-primary-700 underline">Situs lembaga</a> : null}
                          </div>
                        </div>
                        <div className="rounded-[12px] bg-[#f7f9f6] p-3 text-[11px] leading-relaxed text-ink2">
                          <div className="text-[9px] font-bold uppercase tracking-[0.13em] text-muted2">{AREA_LABEL[row.cooperation_area] ?? row.cooperation_area}</div>
                          <div className="mt-1 font-semibold text-ink">{row.cooperation_title}</div>
                          <p className="mt-1 whitespace-pre-wrap">{row.cooperation_summary}</p>
                          {row.contribution_offer ? <p className="mt-2"><strong>Kontribusi:</strong> {row.contribution_offer}</p> : null}
                          {row.requested_support ? <p className="mt-1"><strong>Dukungan diminta:</strong> {row.requested_support}</p> : null}
                          {row.expected_beneficiaries ? <p className="mt-1"><strong>Penerima manfaat:</strong> {row.expected_beneficiaries}</p> : null}
                        </div>
                      </div>

                      {row.review_note || row.next_action || row.next_action_date ? (
                        <div className="mt-3 rounded-[10px] border border-line p-3 text-[10.5px]">
                          {row.review_note ? <p><strong>Catatan peninjauan:</strong> {row.review_note}</p> : null}
                          {row.due_diligence_basis ? <p className="mt-1"><strong>Dasar due diligence:</strong> {row.due_diligence_basis}</p> : null}
                          {row.next_action ? <p className="mt-1"><strong>Tindak lanjut:</strong> {row.next_action}</p> : null}
                          {row.next_action_date ? <p className="mt-1 text-muted"><strong>Target:</strong> {dateLabel(row.next_action_date)}</p> : null}
                        </div>
                      ) : null}

                      {!row.email_verified_at && canEditRow ? (
                        <p className="mt-3 rounded-lg border border-[#eadfc7] bg-[#fbf8f0] px-3 py-2 text-[10.5px] leading-relaxed text-[#785b27]">Keputusan <strong>Layak ditindaklanjuti</strong> dikunci sampai kontak mengonfirmasi kepemilikan email melalui tautan verifikasi otomatis. Verifikasi email tidak menggantikan pemeriksaan mandat lembaga.</p>
                      ) : null}

                      {canEditRow && transitions.length ? (
                        <form action={updatePartnershipInquiry} className="mt-4 rounded-[12px] border border-line bg-white p-3">
                          <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted2">Tindak lanjut internal</div>
                          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-[10.5px] font-semibold text-ink2">Tahap berikutnya</label>
                              <select name="status" required defaultValue="" className="sb-input min-h-10 text-[11px]">
                                <option value="" disabled>Pilih tahap</option>
                                {transitions.map((next) => <option key={next} value={next}>{next === row.status ? `Tetap pada tahap: ${STATUS_LABEL[next]}` : STATUS_LABEL[next]}</option>)}
                              </select>
                            </div>
                            {canUpdateAssignedUnit ? (
                              <div>
                                <label className="mb-1 block text-[10.5px] font-semibold text-ink2">Arahkan ke unit</label>
                                <select name="assigned_unit" defaultValue={row.assigned_unit} className="sb-input min-h-10 text-[11px]">
                                  {Object.entries(UNIT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                              </div>
                            ) : <input type="hidden" name="assigned_unit" value={row.assigned_unit} />}
                            <div>
                              <label className="mb-1 block text-[10.5px] font-semibold text-ink2">Target tindak lanjut</label>
                              <input name="next_action_date" type="date" defaultValue={row.next_action_date ?? ""} className="sb-input min-h-10 text-[11px]" />
                            </div>
                            <div className="sm:col-span-2 xl:col-span-3">
                              <label className="mb-1 block text-[10.5px] font-semibold text-ink2">Catatan peninjauan</label>
                              <textarea name="review_note" rows={2} maxLength={3000} defaultValue={row.review_note ?? ""} className="sb-input text-[11px]" placeholder="Catat dasar pemeriksaan, kekurangan data, atau alasan keputusan." />
                            </div>
                            <div className="sm:col-span-2 xl:col-span-3">
                              <label className="mb-1 block text-[10.5px] font-semibold text-ink2">Tindak lanjut berikutnya</label>
                              <input name="next_action" maxLength={1000} defaultValue={row.next_action ?? ""} className="sb-input min-h-10 text-[11px]" placeholder="Contoh: hubungi kontak resmi, minta surat mandat, jadwalkan pembahasan." />
                            </div>
                          </div>
                          {!row.due_diligence_verified_at ? (
                            <div className="mt-3 space-y-2">
                            <div>
                              <label htmlFor={`due-basis-${row.id}`} className="mb-1 block text-[10.5px] font-semibold text-ink2">Dasar pemeriksaan mandat dan identitas (wajib untuk status Layak)</label>
                              <textarea id={`due-basis-${row.id}`} name="due_diligence_basis" rows={2} maxLength={3000} className="sb-input text-[11px]" placeholder="Catat dasar yang diperiksa, misalnya surat tugas/mandat, direktori resmi, situs lembaga, konfirmasi kontak, atau dokumen pendukung." />
                            </div>
                            <label className="flex items-start gap-2 rounded-lg border border-[#e4e8dc] bg-[#fafbf8] p-2.5 text-[10.5px] leading-relaxed text-ink2">
                              <input type="checkbox" name="confirm_due_diligence" value="yes" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sb-primary)]" />
                              <span>Saya telah memeriksa identitas lembaga dan kewenangan kontak berdasarkan catatan pemeriksaan di atas. Centang ini hanya berlaku bila tahap berikutnya adalah <strong>Layak ditindaklanjuti</strong>.</span>
                            </label>
                            </div>
                          ) : (
                            <p className="mt-3 text-[10.5px] text-[#24613a]">Pemeriksaan kontak dan mandat tercatat pada {timeLabel(row.due_diligence_verified_at)}.</p>
                          )}
                          <input type="hidden" name="inquiry_id" value={row.id} />
                          <div className="mt-3 flex justify-end">
                            <button type="submit" className="sb-btn sb-btn-primary min-h-9 px-4 text-[11px]">Simpan tindak lanjut</button>
                          </div>
                        </form>
                      ) : null}

                      {canPromote ? (
                        <form action={convertPartnershipInquiryToProspect} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#dce8dc] bg-[#f7faf6] p-3">
                          <div>
                            <div className="text-[11px] font-semibold text-ink">Siap dimasukkan ke CRM Bidang Usaha</div>
                            <p className="mt-0.5 text-[10px] text-muted">Email kontak dan dasar due diligence harus terverifikasi. Hasilnya prospek, bukan mitra aktif. Aplikasi Usaha harus aktif.</p>
                          </div>
                          <input type="hidden" name="inquiry_id" value={row.id} />
                          <button type="submit" className="sb-btn sb-btn-outline min-h-9 text-[10.5px]">Buat prospek CRM</button>
                        </form>
                      ) : null}

                      {row.business_partner_id ? (
                        <div className="mt-3 rounded-lg border border-[#dce8dc] bg-[#f7faf6] px-3 py-2 text-[10.5px] text-[#24583a]">
                          Catatan telah terhubung ke CRM Bidang Usaha sebagai prospek. Tidak ada status mitra aktif yang diberikan otomatis.
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="p-5">
                <EmptyState
                  title={searchQuery || selectedStatus ? "Tidak ada pengajuan yang cocok" : "Belum ada pengajuan kelembagaan"}
                  body={searchQuery || selectedStatus
                    ? "Ubah kata pencarian atau filter status. Daftar hanya memuat pengajuan yang berada dalam lingkup kewenangan Anda."
                    : "Pengajuan dari formulir publik akan muncul di sini setelah tersimpan. Tidak ada mitra contoh atau data demo."}
                />
              </div>
            )}
          </Card>
        </div>
      </div>
    </CoreShell>
  );
}


function WorkflowGuide({
  title,
  summary,
  steps,
  input,
  output,
  note,
}: {
  title: string;
  summary: string;
  steps: { title: string; owner: string; detail: string }[];
  input: string;
  output: string;
  note: string;
}) {
  return (
    <section className="mt-4 rounded-[14px] border border-line bg-white p-4 sm:p-5">
      <div className="max-w-3xl">
        <h2 className="text-[13px] font-bold text-ink">{title}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">{summary}</p>
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title} className="rounded-[11px] border border-line bg-[#fafbf9] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#edf4ed] text-[10px] font-bold text-[#24583a]">
                {index + 1}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted2">{step.owner}</span>
            </div>
            <h3 className="mt-2 text-[11.5px] font-bold text-ink">{step.title}</h3>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted">{step.detail}</p>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-[10px] bg-[#f4f7f3] p-3">
          <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#376247]">Input</div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-ink2">{input}</p>
        </div>
        <div className="rounded-[10px] bg-[#f4f7f3] p-3">
          <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#376247]">Output</div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-ink2">{output}</p>
        </div>
      </div>
      <p className="mt-3 border-t border-line pt-3 text-[10px] leading-relaxed text-muted2">{note}</p>
    </section>
  );
}

function SummaryCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-[12px] border border-line bg-white px-3.5 py-3">
      <div className="text-[10px] font-medium text-muted">{label}</div>
      <div className="mt-1 font-display text-[24px] font-extrabold leading-none tabular-nums text-ink">{value.toLocaleString("id-ID")}</div>
      <div className="mt-1 text-[9.5px] text-muted2">{note}</div>
    </div>
  );
}
