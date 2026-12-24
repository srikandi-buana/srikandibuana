import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { Building2, Handshake, History, Users } from "lucide-react";
import { Card, CardHeader, Notice, Badge } from "@/components/ui";
import { PortalGrantAdmin, PortalSharedData } from "@/components/portal-sharing";
import { APP_IDENTITY } from "@/config/app-identity";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireRoles } from "@/lib/session";

export const metadata: Metadata = { title: "Portal Eksternal", robots: { index: false } };

// Halaman portal memuat data per permintaan; jangan diprarender statis.
export const dynamic = "force-dynamic";

interface OrganizationLabel {
  legal_name: string;
  short_name: string;
}

export default async function PortalEksternal({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const params = await searchParams;
  const identity = await requireRoles([
    "platform_admin",
    "organization_admin",
    "chair",
    "government_viewer",
    "ngo_viewer",
    "partner_viewer",
  ]);
  const siteSettings = await getPublicSiteSettings();
  if (!siteSettings.features.externalPortal) notFound();
  const RESULT_NOTICE: Record<string, string> = {
    created: "Izin berbagi dataset tercatat. Penerima kini dapat melihat data sesuai masa berlakunya.",
    revoked: "Izin berbagi dicabut. Penerima tidak lagi melihat dataset tersebut.",
    stale: "Data sudah berubah atau tidak ditemukan. Muat ulang halaman.",
    invalid: "Data tidak valid. Periksa kembali formulir.",
    forbidden: "Anda tidak memiliki kewenangan mengelola berbagi data eksternal.",
  };
  const KHALAYAK_PENONTON = ["government_viewer", "ngo_viewer", "partner_viewer"];
  const penonton = KHALAYAK_PENONTON.includes(identity.roleKey) ? identity.roleKey : null;
  const pengelola = identity.roleKey === "super_admin"
    || ["organization_admin", "chair"].includes(identity.roleKey)
    || identity.permissions.includes("*");
  const audience = identity.roleKey === "government_viewer"
    ? { label: "Pemerintah & Dinas", title: "Ruang koordinasi pemerintahan", description: "Akses terbatas untuk pemantauan kelembagaan, data program, dan pelaporan yang telah mendapat persetujuan." }
    : identity.roleKey === "ngo_viewer"
      ? { label: "NGO & Lembaga Pendamping", title: "Ruang kolaborasi program", description: "Ruang kerja bagi lembaga pendamping untuk meninjau capaian, dokumen, serta pelaksanaan program sesuai mandat akses." }
      : { label: "Mitra & Mitra Usaha", title: "Ruang kemitraan organisasi", description: "Akses terukur bagi mitra yang bekerja sama dengan organisasi melalui lingkup data dan masa akses yang disetujui." };

  let organization: OrganizationLabel | null = null;
  let organizationUnavailable = false;
  try {
    const sql = getV9Sql();
    organization = rowsFromResult<OrganizationLabel>(await sql`
      SELECT legal_name, short_name
      FROM v9.organizations
      WHERE id = ${identity.organizationId}
        AND status = 'active'
      LIMIT 1
    `)[0] ?? null;
  } catch (reason) {
    organizationUnavailable = true;
    console.warn("[external-portal-organization] Source unavailable", reason instanceof Error ? reason.name : "UnknownError");
  }

  return (
    <div className="sb-shell py-10">
      <section className="relative isolate mb-5 overflow-hidden rounded-[22px] bg-[var(--sb-primary-950)] shadow-[0_18px_45px_-30px_rgba(8,35,18,.55)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={APP_IDENTITY.portal.image} alt={APP_IDENTITY.portal.imageAlt} className="absolute inset-0 h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(7,31,17,.97)_0%,rgba(10,43,24,.90)_48%,rgba(11,45,26,.52)_100%)]" aria-hidden />
        <div className="relative grid gap-7 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-[700px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/12 px-3 py-1 text-[9.5px] font-bold uppercase tracking-[.16em] text-[var(--sb-primary-100)] ring-1 ring-inset ring-white/15">{audience.label}</span>
              <Badge tone="neutral">Akses terbatas</Badge>
              <Badge tone="success">Berbagi berbasis izin</Badge>
            </div>
            <h1 className="mt-4 font-display text-[28px] font-extrabold leading-tight tracking-[-.03em] text-white sm:text-[36px]">{audience.title}</h1>
            <p className="mt-3 max-w-[62ch] text-[12.5px] leading-relaxed text-[var(--sb-primary-100)] sm:text-[13.5px]">{audience.description}</p>
          </div>
          <div className="grid min-w-[220px] gap-2 rounded-[14px] border border-white/15 bg-[var(--sb-primary-950)]/45 p-3 text-[10.5px] text-[var(--sb-primary-100)] backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3"><span>Instansi / organisasi</span><strong className="text-right">{organization?.short_name ?? "Belum tersedia"}</strong></div>
            <div className="h-px bg-white/15" />
            <div className="flex items-center justify-between gap-3"><span>Jenis akses</span><strong>{identity.role}</strong></div>
            <div className="h-px bg-white/15" />
            <div className="flex items-center justify-between gap-3"><span>Status keamanan</span><strong>Berbasis persetujuan</strong></div>
          </div>
        </div>
        <div className="relative flex flex-wrap gap-x-5 gap-y-2 border-t border-white/15 px-5 py-3 text-[10.5px] font-semibold text-[var(--sb-primary-100)] sm:px-8">
          <span>Data sesuai izin</span><span>Lingkup akses tercatat</span><span>Privasi organisasi dijaga</span>
        </div>
      </section>

      {params?.result && RESULT_NOTICE[params.result] ? (
        <div role="status" className="mt-5 rounded-[10px] border border-line bg-paper px-4 py-3 text-[12.5px] text-ink2">
          {RESULT_NOTICE[params.result]}
        </div>
      ) : null}

      {organizationUnavailable ? (
        <Notice tone="danger" title="Data organisasi belum dapat dimuat">
          Identitas organisasi tidak dapat diverifikasi. Tidak ada dataset yang ditampilkan.
        </Notice>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
          {penonton ? (
            <PortalSharedData organizationId={identity.organizationId} audience={penonton} />
          ) : pengelola ? (
            <PortalGrantAdmin organizationId={identity.organizationId} />
          ) : (
            <Card>
              <CardHeader
                title="Ruang kerja portal eksternal"
                subtitle="Anda melihat portal dari sisi platform — data bisnis organisasi tidak dibuka di sini"
              />
              <div className="px-5 pb-6 pt-1">
                <div className="text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><Handshake size={28} /></div>
                  <h3 className="mt-4 text-[15px] font-bold text-ink">Portal aktif — pengelolaan di tingkat organisasi</h3>
                  <p className="mx-auto mt-1.5 max-w-lg text-[12px] leading-relaxed text-muted">
                    Portal Eksternal berjalan berbasis <strong>registry izin berbagi</strong>: Administrator Organisasi
                    atau Ketua menentukan dataset mana yang boleh dilihat pemerintah, NGO, atau mitra —
                    lengkap dengan tujuan dan masa berlaku. Sesuai prinsip pemisahan kewenangan, akun platform
                    tidak membuka isi data bisnis organisasi.
                  </p>
                </div>
                <ol className="mx-auto mt-5 grid max-w-2xl gap-2.5 sm:grid-cols-3">
                  <li className="rounded-[13px] border border-line bg-paper p-3.5">
                    <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-white text-[var(--sb-primary)]"><Users size={16} /></span>
                    <p className="mt-2 text-[11.5px] font-bold text-ink">1 · Organisasi memberi izin</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">Admin Organisasi/Ketua mendaftarkan grant: dataset, khalayak, tujuan, masa berlaku.</p>
                  </li>
                  <li className="rounded-[13px] border border-line bg-paper p-3.5">
                    <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-white text-[var(--sb-primary)]"><Handshake size={16} /></span>
                    <p className="mt-2 text-[11.5px] font-bold text-ink">2 · Penerima menjelajah</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">Pemerintah, NGO, atau mitra hanya melihat dataset yang diizinkan untuknya.</p>
                  </li>
                  <li className="rounded-[13px] border border-line bg-paper p-3.5">
                    <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-white text-[var(--sb-primary)]"><History size={16} /></span>
                    <p className="mt-2 text-[11.5px] font-bold text-ink">3 · Semua tercatat</p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">Pemberian dan pencabutan izin masuk audit log; pencabutan berlaku seketika.</p>
                  </li>
                </ol>
                <div className="mx-auto mt-4 max-w-2xl">
                  <Notice tone="info" title="Langkah berikutnya">
                    Untuk mengelola atau meninjau izin berbagi, gunakan akun Administrator Organisasi atau Ketua.
                    Status fitur portal ini sendiri diatur melalui Website Studio → setelan fitur.
                  </Notice>
                </div>
              </div>
            </Card>
          )}

          <div className="space-y-4">
            <Card>
              <CardHeader
                title="Identitas penerima"
                subtitle="Akses mengikuti role yang telah ditetapkan untuk akun"
                action={<Building2 size={17} className="text-muted2" />}
              />
              <div className="space-y-2 px-4 py-3">
                <div>
                  <div className="sb-label mb-1">Organisasi</div>
                  <div className="text-[13px] font-semibold text-ink">
                    {organization?.legal_name ?? "Belum tersedia"}
                  </div>
                </div>
                <div>
                  <div className="sb-label mb-1">Jenis akun</div>
                  <div className="text-[12px] text-ink2">{identity.role}</div>
                </div>
              </div>
            </Card>
            <Notice tone="warning" title="Batas akses dan privasi">
              Akses sebagai tamu bukan berarti data dibagikan. Portal tidak membuka kas, jurnal, data pribadi anggota, dokumen internal, atau data program sebelum ada izin berbagi yang sah.
            </Notice>
          </div>
        </div>
      )}
    </div>
  );
}
