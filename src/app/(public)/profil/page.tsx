import { RichTextContent } from "@/components/rich-text-content";
import { KEBIJAKAN_IURAN } from "@/config/kebijakan-bab28";
import { excerptFromRichHtml } from "@/lib/rich-text";
import Link from "next/link";
import type { Metadata } from "next";
import { Building2, Network, ArrowUpRight, Sprout } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadPublicData } from "@/lib/public-data";
import { PublicDataUnavailable } from "@/components/public-data-unavailable";
import { getPublicSiteSettings } from "@/lib/public-site-settings";
import { getPublicWebsitePage } from "@/lib/public-website-pages";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Profil Organisasi",
  description: "Kenali Srikandi Buana — profil, arah, dan bidang kerja kami.",
};

interface PublicOrganization {
  legal_name: string;
  short_name: string;
  status: string;
  legal_status: string;
  address: string | null;
}
interface PublicField {
  field_key: string;
  name: string;
  short_name: string;
  mandate: string | null;
  unit_name: string | null;
}
interface PublicUnit {
  unit_key: string;
  name: string;
}
interface PublicOfficer {
  full_name: string;
  position_title: string | null;
  unit_name: string | null;
}

function formatTanggalPanjang(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export default async function ProfilPage() {
  const siteSettings = await getPublicSiteSettings();
  const sejarahPage = await getPublicWebsitePage("sejarah");
  const profileContent = siteSettings.profileContent;
  const safeMapUrl = /^https:\/\//i.test(profileContent.mapUrl) ? profileContent.mapUrl : "";
  const loaded = await loadPublicData(
    "public-organization-profile",
    async () => {
      const sql = getV9Sql();
      const [organizationResult, fieldResult, unitResult, officerResult] = await Promise.all([
        sql`
          SELECT legal_name, short_name, status, legal_status, address
          FROM v9.organizations
          WHERE slug = 'srikandi-buana'
            AND status = 'active'
          LIMIT 1
        `,
        sql`
          SELECT
            application.field_key,
            application.name,
            application.short_name,
            application.mandate,
            unit.name AS unit_name
          FROM v9.field_applications AS application
          INNER JOIN v9.organizations AS organization
            ON organization.id = application.organization_id
          LEFT JOIN v9.organization_units AS unit
            ON unit.id = application.unit_id
            AND unit.organization_id = application.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND application.is_enabled = true
          ORDER BY application.display_order, application.name
        `,
        sql`
          SELECT unit.unit_key, unit.name
          FROM v9.organization_units AS unit
          INNER JOIN v9.organizations AS organization
            ON organization.id = unit.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND unit.is_active = true
          ORDER BY unit.sort_order, unit.name
        `,
        sql`
          SELECT person.full_name, membership.position_title, unit.name AS unit_name
          FROM v9.memberships AS membership
          INNER JOIN v9.organizations AS organization
            ON organization.id = membership.organization_id
          INNER JOIN v9.people AS person
            ON person.id = membership.person_id
            AND person.status = 'active'
          LEFT JOIN v9.organization_units AS unit
            ON unit.id = membership.unit_id
            AND unit.organization_id = membership.organization_id
          WHERE organization.slug = 'srikandi-buana'
            AND organization.status = 'active'
            AND membership.status = 'active'
            AND membership.position_public = true
            AND membership.position_title IS NOT NULL
            AND (membership.valid_from IS NULL OR membership.valid_from <= (now() AT TIME ZONE 'Asia/Jakarta')::date)
            AND (membership.valid_until IS NULL OR membership.valid_until >= (now() AT TIME ZONE 'Asia/Jakarta')::date)
          ORDER BY unit.sort_order NULLS LAST, membership.position_title NULLS LAST, person.full_name
        `,
      ]);
      return {
        organization: rowsFromResult<PublicOrganization>(organizationResult)[0] ?? null,
        fields: rowsFromResult<PublicField>(fieldResult),
        units: rowsFromResult<PublicUnit>(unitResult),
        officers: rowsFromResult<PublicOfficer>(officerResult),
      };
    },
    { organization: null as PublicOrganization | null, fields: [] as PublicField[], units: [] as PublicUnit[], officers: [] as PublicOfficer[] },
  );

  const { organization, fields, units, officers } = loaded.data;

  return (
    <div className="sb-shell py-12">
      <section className="relative overflow-hidden rounded-[28px] bg-[var(--sb-primary-900)] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-96 w-96 rounded-full border-[56px] border-white/5" />
        <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.45fr_1fr] lg:p-12">
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.22em] text-[var(--sb-accent-300)]">Kenali organisasi kami</p><h1 className="mt-5 break-words font-display text-4xl font-semibold leading-tight sm:text-5xl">{organization?.short_name || siteSettings.identity.siteName}</h1><p className="mt-3 text-lg text-white/85">{siteSettings.identity.tagline}</p><p className="mt-5 max-w-xl text-sm leading-7 text-white/70">{profileContent.intro || "Kenali lebih dekat Srikandi Buana: siapa kami, apa yang kami perjuangkan, dan bidang kerja yang kami geluti bersama."}</p>
            <div className="mt-7 flex flex-wrap gap-3">{siteSettings.features.membershipInterest ? <Link href="/gabung" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--sb-accent-300)] px-5 text-sm font-semibold text-[var(--sb-primary-900)]">Tumbuh bersama kami <ArrowUpRight size={17} /></Link> : null}<Link href="/kontak" className="inline-flex min-h-12 items-center rounded-xl border border-white/30 px-5 text-sm font-semibold">Hubungi organisasi</Link></div>
          </div>
          <div className="relative flex flex-col justify-end rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-6">
            <Sprout size={42} strokeWidth={1.3} className="mb-6 text-[var(--sb-accent-300)]" aria-hidden="true" /><p className="font-display text-2xl leading-snug">Kenal lebih dekat.<br />Bergerak bersama.</p>
            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-5"><div><p className="font-display text-3xl">{loaded.unavailable ? "—" : fields.length}</p><p className="mt-1 text-xs text-white/65">Bidang yang kami geluti</p></div><div><Building2 size={24} className="mb-2 text-[var(--sb-accent-300)]" /><p className="text-xs leading-relaxed text-white/65">Catatan resmi organisasi kami</p></div></div>
          </div>
        </div>
      </section>
      {loaded.unavailable ? <div className="mt-6"><PublicDataUnavailable resource="Profil organisasi" retryHref="/profil" /></div> : null}
      {organization ? <nav aria-label="Jelajahi profil organisasi" className="mt-5 flex flex-wrap gap-2">{[["identitas", "Identitas"], ["arah-gerak", "Visi & misi"], ["bidang", "Bidang kegiatan"], ["sejarah", "Sejarah"], ["struktur", "Struktur"], ["keanggotaan", "Keanggotaan"]].filter(([id]) => id !== "arah-gerak" || profileContent.vision || profileContent.missions.some(m=>m.trim())).map(([id,label])=><a key={id} href={`#${id}`} className="sb-btn sb-btn-outline min-h-11">{label}</a>)}</nav> : null}

      {organization ? (
        <>
          <section id="identitas" className="scroll-mt-24"><Card className="mt-6">
            <CardHeader title="Identitas organisasi" action={<Badge tone={organization.status === "active" ? "success" : "warning"}>{organization.status === "active" ? "Aktif" : organization.status}</Badge>} />
            <dl className="divide-y divide-line">
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <dt className="text-[11.5px] text-muted">Nama resmi</dt>
                <dd className="text-right text-[12.5px] font-semibold text-ink">{organization.legal_name}</dd>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <dt className="text-[11.5px] text-muted">Status hukum</dt>
                <dd className="text-right text-[12px] text-ink2">{organization.legal_status || "Belum tercatat"}</dd>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <dt className="text-[11.5px] text-muted">Alamat organisasi</dt>
                <dd className="max-w-[70%] text-right text-[12px] text-ink2">{organization.address ?? "Belum dicatat"}</dd>
              </div>
            </dl>
          </Card></section>

          {profileContent.vision || profileContent.missions.some((mission) => mission.trim()) ? (
            <section id="arah-gerak" className="mt-8 grid scroll-mt-24 gap-4 lg:grid-cols-2">
              {profileContent.vision.trim() ? <Card className="border-primary-200 bg-[var(--sb-primary-50)] p-6 sm:p-8">
                <p className="sb-label mb-3">Arah yang kami tuju</p><h2 className="font-display text-[21px] font-semibold text-ink">Visi organisasi</h2>
                <p className="mt-3 text-[12.5px] leading-relaxed text-ink2">{profileContent.vision}</p>
              </Card> : null}
              {profileContent.missions.some((mission) => mission.trim()) ? <Card className="p-5">
                <h2 className="font-display text-[21px] font-semibold text-ink">Misi organisasi</h2>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-[12px] leading-relaxed text-ink2">
                  {profileContent.missions.filter((mission) => mission.trim()).map((mission, index) => <li key={index}>{mission}</li>)}
                </ol>
              </Card> : null}
            </section>
          ) : null}
          {safeMapUrl ? <div className="mt-4"><a href={safeMapUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-[11.5px] font-semibold text-primary-700 hover:bg-paper"><Building2 size={14} /> Lihat lokasi di peta</a></div> : null}

          <section id="bidang" className="mt-8 scroll-mt-24">
            <div className="flex items-center gap-2">
              <Network size={17} className="text-muted2" />
              <h2 className="font-display text-[22px] font-semibold text-ink">Bidang kerja kami</h2>
            </div>
            <p className="mt-1 text-[12px] text-muted">Kenali nama dan peran setiap bidang dalam kegiatan kami.</p>
            {fields.length ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {fields.map((field) => (
                  <Card key={field.field_key} className="border-t-4 border-t-primary-600 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[13px] font-semibold text-ink">{field.name}</h3>
                      <Badge tone="success">Terdaftar aktif</Badge>
                    </div>
                    <p className="mt-1 text-[10.5px] text-muted">{field.unit_name ?? field.short_name}</p>
                    {field.mandate ? <p className="mt-3 text-[12px] leading-relaxed text-ink2">{excerptFromRichHtml(field.mandate)}</p> : null}
                  </Card>
                ))}
              </div>
            ) : (
              <div className="mt-4"><EmptyState title="Belum ada bidang yang ditampilkan" body="Belum ada bidang yang bisa ditampilkan saat ini." /></div>
            )}
          </section>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div id="sejarah" className="scroll-mt-24">
              <Card className="h-full">
                <CardHeader title="Sejarah organisasi" subtitle="Perjalanan yang kami lewati bersama." />
                <div className="px-5 py-4 text-[12.5px] leading-relaxed text-ink2">
                  {sejarahPage ? (
                    <>
                      <RichTextContent value={sejarahPage.content} />
                      <p className="mt-3 text-[11px] text-muted">Diperbarui {formatTanggalPanjang(sejarahPage.updatedAt)}</p>
                    </>
                  ) : (
                    "Cerita perjalanan kami akan segera hadir di sini, lengkap dengan tonggak kegiatan yang kami lewati bersama."
                  )}
                </div>
              </Card>
            </div>
            <div id="struktur" className="scroll-mt-24">
              <Card className="h-full">
                <CardHeader title="Struktur kelembagaan" subtitle="Susunan unit kerja organisasi." />
                <div className="px-5 py-4">
                  {units.length > 0 ? (
                    <ul className="space-y-2">
                      {units.map((unit) => (
                        <li key={unit.unit_key} className="flex items-start gap-2.5 text-[12.5px] text-ink2">
                          <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary-600" aria-hidden />
                          <span>{unit.name}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[12.5px] text-muted">Susunan unit kerja belum dicatat.</p>
                  )}
                  {officers.length > 0 ? (
                    <div className="mt-3 border-t border-line pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Nama pengurus</p>
                      <ul className="mt-2 space-y-1.5">
                        {officers.map((officer) => (
                          <li key={officer.full_name + (officer.position_title ?? "")} className="flex items-start gap-2.5 text-[12.5px]">
                            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary-600" aria-hidden />
                            <span className="text-ink2"><span className="font-semibold text-ink">{officer.full_name}</span> — {officer.position_title}{officer.unit_name ? ` · ${officer.unit_name}` : ""}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-[11px] leading-relaxed text-muted">Hanya pengurus yang disetujui untuk dipublikasikan yang tampil di sini.</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-[11px] leading-relaxed text-muted">Susunan pribadi pengurus akan tampil di sini setelah resmi ditetapkan dan disetujui untuk dipublikasikan.</p>
                  )}
                </div>
              </Card>
            </div>
          </div>

          <section id="keanggotaan" className="mt-8 scroll-mt-24">
            <Card>
              <CardHeader title="Keanggotaan organisasi" subtitle="Bagaimana kami mencatat dan menjaga keanggotaan." />
              <div className="space-y-3 px-5 py-4 text-[12.5px] leading-relaxed text-ink2">
                <p>Keanggotaan dicatat setelah verifikasi email pendaftaran, dengan No ID anggota otomatis. Anggota memperoleh akses dasbor, komunitas, dan forum organisasi.</p>
                <p>Iuran wajib {KEBIJAKAN_IURAN.label}, dibayar paling lambat tanggal {KEBIJAKAN_IURAN.jatuhTempoTanggal} (keputusan organisasi Bab 28). Proses dan persyaratan keanggotaan dapat Anda tanyakan langsung kepada Sekretariat.</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/kontak?tujuan=informasi" className="sb-btn sb-btn-outline min-h-11">Tanyakan proses keanggotaan</Link>
                  {siteSettings.features.membershipInterest ? <Link href="/gabung" className="sb-btn sb-btn-primary min-h-11">Daftar akun</Link> : null}
                </div>
              </div>
            </Card>
          </section>
        </>
      ) : !loaded.unavailable ? (
        <div className="mt-6">
          <EmptyState icon={<Building2 size={24} />} title="Profil organisasi belum tersedia" body="Data organisasi belum tersedia." />
        </div>
      ) : null}
      <section className="mt-10 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line bg-white p-5 sm:p-8"><div className="max-w-xl"><p className="sb-label">Terhubung dengan kami</p><h2 className="mt-2 font-display text-2xl font-semibold">Mulai dari percakapan yang baik.</h2><p className="mt-2 text-sm leading-relaxed text-muted">Tanyakan kegiatan, proses bergabung, atau peluang kerja sama langsung kepada organisasi.</p></div><Link href="/kontak" className="sb-btn sb-btn-primary min-h-11">Buka kontak <ArrowUpRight size={16} /></Link></section>
    </div>
  );
}
