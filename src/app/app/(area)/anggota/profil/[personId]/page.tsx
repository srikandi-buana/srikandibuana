import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarRange,
  Clock,
  CreditCard,
  Crown,
  GraduationCap,
  History,
  MapPin,
  MapPinned,
  Newspaper,
  Sparkles,
  UserPlus,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";

import { requireIdentity, can } from "@/lib/session";
import {
  loadMemberProfileView,
  type MemberProfileAktivitas,
  type MemberProfileEducation,
  type MemberProfileExperience,
} from "@/lib/member-profile-view";
import { loadKontakProfil, type KontakProfil } from "@/lib/member-kontak";
import { urlFotoProfil, urlHeroOrang } from "@/lib/foto-orang";
import { loadKomunitasDiikuti, cekFavoritProfil } from "@/lib/direktori-anggota";
import { WorkspaceHero, HeroStat, HeroAction } from "@/components/workspace-hero";
import { WorkspaceTabs, type WorkspaceTabItem } from "@/components/workspace-tabs";
import { ProfilAksiSosial } from "@/components/profil-aksi-sosial";
import { ProfilShareButton, SalinTeks } from "@/components/profil-share-button";
import { KartuAnggotaVisual } from "@/components/kartu-anggota-visual";

export const metadata: Metadata = { title: "Detail anggota" };

const TAB_ITEMS = [
  { key: "profil", label: "Profil", icon: UserRound },
  { key: "keanggotaan", label: "Keanggotaan", icon: CreditCard },
  { key: "pendidikan", label: "Pendidikan", icon: GraduationCap },
  { key: "pengalaman", label: "Pengalaman", icon: Briefcase },
  { key: "keterampilan", label: "Keterampilan", icon: Wrench },
  { key: "komunitas", label: "Komunitas", icon: Users },
  { key: "riwayat", label: "Riwayat Aktivitas", icon: History },
] as const;

type TabKey = (typeof TAB_ITEMS)[number]["key"];

const PERAN_LABEL: Record<string, string> = {
  super_admin: "Pendiri",
  platform_admin: "Pendiri",
  organization_admin: "Administrator Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
  cashier: "Kasir",
  member: "Anggota",
  government_viewer: "Pemantau Pemerintah",
  ngo_viewer: "Pemantau LSM",
  partner_viewer: "Pemantau Mitra",
};

function formatDate(value: string | null): string {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${Number(day)} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][Number(month) - 1]} ${year}`;
}

function formatWaktu(value: string): string {
  if (!value) return "";
  const tanggal = formatDate(value.slice(0, 10));
  if (value.length > 10 && !value.endsWith("T00:00")) return `${tanggal}, ${value.slice(11, 16)}`;
  return tanggal;
}

function BarisData({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <dt className="shrink-0 text-[11px] text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-[12px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

function PendidikanLine({ item }: { item: MemberProfileEducation }) {
  const years = [item.startYear, item.endYear].filter(Boolean).join(" – ");
  return (
    <li className="rounded-xl border border-line px-3.5 py-3">
      <p className="text-[12.5px] font-semibold text-ink">{item.institution}</p>
      <p className="mt-0.5 text-[11.5px] text-muted">
        {[item.level, item.fieldOfStudy].filter(Boolean).join(" · ")}
        {years ? ` · ${years}` : ""}
      </p>
      {item.notes ? <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{item.notes}</p> : null}
    </li>
  );
}

function PengalamanLine({ item }: { item: MemberProfileExperience }) {
  const years = [item.startYear, item.endYear].filter(Boolean).join(" – ");
  return (
    <li className="rounded-xl border border-line px-3.5 py-3">
      <p className="text-[12.5px] font-semibold text-ink">{item.roleTitle}</p>
      <p className="mt-0.5 text-[11.5px] text-muted">
        {item.organizationName}
        {item.kind ? ` · ${item.kind}` : ""}
        {years ? ` · ${years}` : ""}
      </p>
      {item.description ? <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{item.description}</p> : null}
    </li>
  );
}

function LiniMasaAktivitas({ items }: { items: MemberProfileAktivitas[] }) {
  if (!items.length) {
    return <p className="mt-2 text-[11.5px] text-muted">Belum ada aktivitas yang tercatat.</p>;
  }
  return (
    <ul className="mt-3 space-y-3">
      {items.map((item, index) => (
        <li key={`${item.waktu}-${index}`} className="relative flex gap-2.5">
          <span aria-hidden className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-700">
            {item.judul.startsWith("Bergabung") ? <UserPlus size={12} /> : item.judul.startsWith("Membagikan") ? <Newspaper size={12} /> : <Sparkles size={12} />}
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold text-ink">{item.sub}</p>
            <p className="text-[10.5px] text-muted">{item.judul} · {formatWaktu(item.waktu)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Detail Anggota — tampilan lengkap profil, keanggotaan, dan aktivitas
 * (baca-saja) dalam sistem UI ruang kerja global (WorkspaceHero + WorkspaceTabs
 * + ritme kartu, lebar penuh seperti halaman Ruang Pribadi lainnya).
 * Kontak (email/telepon) hanya tampil bagi pemilik profil dan Sekretariat.
 */
export default async function ProfilAnggotaViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ personId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const identity = await requireIdentity();
  const { personId } = await params;
  const sp = await searchParams;
  const rawTab = (Array.isArray(sp.tab) ? sp.tab[0] : sp.tab) ?? "";
  const tab: TabKey = (TAB_ITEMS.some((item) => item.key === rawTab) ? rawTab : "profil") as TabKey;

  let view = null;
  let komunitasDiikuti: string[] = [];
  let favoritSaya = false;
  let kontak: KontakProfil | null = null;
  try {
    view = await loadMemberProfileView(identity.organizationId, personId, identity.userId);
    if (view?.accountUserId) {
      [komunitasDiikuti, favoritSaya] = await Promise.all([
        loadKomunitasDiikuti(view.accountUserId),
        cekFavoritProfil(identity.userId, view.accountUserId),
      ]);
    }
    const isSelf = Boolean(view && view.accountUserId === identity.userId);
    if (view && (isSelf || can(identity, "secretariat:read"))) {
      kontak = await loadKontakProfil(personId);
    }
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-profile-view] Source unavailable", errorType);
  }

  const nama = view ? view.preferredName || view.legalName : "";
  const isSelf = Boolean(view && view.accountUserId === identity.userId);
  const sembunyi = (kunci: string): boolean => Boolean(view && !isSelf && view.tersembunyi.includes(kunci));
  const lamaHari = view?.joinedOn
    ? Math.max(0, Math.round((Date.now() - Date.parse(view.joinedOn)) / 86_400_000))
    : null;
  const masaBerlaku = view
    ? `${formatDate(view.joinedOn)} – ${view.validUntil ? formatDate(view.validUntil) : "tanpa batas"}`
    : "";
  const statusLabel = view?.membershipStatus === "active" ? "Anggota Aktif" : "Keanggotaan tidak aktif";
  const peranLabel = view ? PERAN_LABEL[view.roleKey ?? ""] ?? view.positionTitle ?? "Anggota" : "";
  const alamatLengkap = view
    ? [view.address, view.village, view.district, view.regency, view.province, view.postalCode]
        .filter(Boolean)
        .join(", ")
    : "";
  const tautanPeta = alamatLengkap
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(alamatLengkap)}`
    : "";
  const hrefTab = (key: TabKey) =>
    key === "profil"
      ? `/app/anggota/profil/${personId}`
      : `/app/anggota/profil/${personId}?tab=${key}`;
  const tabs: WorkspaceTabItem[] = TAB_ITEMS.map((item) => ({
    key: item.key,
    label: item.label,
    icon: <item.icon size={13} aria-hidden />,
    href: hrefTab(item.key),
    active: tab === item.key,
  }));

  return (
    <div className="pb-10">
      <WorkspaceHero
        image={view ? (urlHeroOrang(view.bannerAssetId) ?? "/images/komunitas.jpg") : "/images/komunitas.jpg"}
        eyebrow="Total Detail Anggota"
        title={view ? nama : "Detail Anggota"}
        description={view?.statusPersonal ? view.statusPersonal : "Informasi lengkap profil, keanggotaan, dan aktivitas anggota."}
        leading={
          view ? (
            <div className="relative">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-full border-4 border-white/30 bg-white/15 text-[24px] font-bold">
                {view.avatarAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={urlFotoProfil(view.avatarAssetId) ?? undefined}
                    alt={`Foto profil ${nama}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  nama.slice(0, 1).toUpperCase()
                )}
              </div>
              <span aria-hidden className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full border border-white/40 bg-[#e8c96a] text-[#5c4612]">
                <Crown size={12} />
              </span>
            </div>
          ) : null
        }
        chips={
          view ? (
            <>
              <HeroStat label="Status keanggotaan" value={statusLabel} icon={<CalendarCheck size={13} aria-hidden />} />
              <HeroStat label="Level" value="Gold" icon={<Crown size={13} aria-hidden />} />
              <HeroStat label="Masa berlaku" value={masaBerlaku} icon={<CalendarRange size={13} aria-hidden />} />
              <HeroStat label="Lama bergabung" value={lamaHari !== null ? `${lamaHari} hari` : "—"} icon={<Clock size={13} aria-hidden />} />
            </>
          ) : null
        }
        actions={
          <>
            {view && !isSelf ? (
              <HeroAction href={`/app/pesan?kepada=${view.accountUserId}`}>Kirim Pesan</HeroAction>
            ) : null}
            <HeroAction href="/app/daftar-anggota">← Daftar Anggota</HeroAction>
          </>
        }
      />

      {!view ? (
        <section className="rounded-2xl border border-line bg-white p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">Profil tidak ditemukan</p>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">
            Anggota ini tidak ditemukan atau bukan bagian dari organisasi Anda.
            Buka Daftar Anggota untuk menjelajahi profil lainnya.
          </p>
        </section>
      ) : (
        <>
          {/* Baris aksi — gaya tombol standar ruang kerja pada latar terang. */}
          <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
            {view.accountUserId && !isSelf ? (
              <ProfilAksiSosial
                target={{ userId: view.accountUserId, nama, favoritSaya }}
                className="flex flex-wrap items-center gap-2"
              />
            ) : null}
            <ProfilShareButton />
            {isSelf ? (
              <Link href="/app/pengaturan#profil-pribadi" className="sb-btn sb-btn-primary !h-9 px-3 text-[11.5px]">
                Ubah Data
              </Link>
            ) : null}
          </div>

          <WorkspaceTabs items={tabs} ariaLabel="Bagian detail anggota" />

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              {tab === "profil" ? (
                <>
                  <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                    <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                      <UserRound size={15} className="text-primary-700" aria-hidden /> Informasi Utama
                    </h2>
                    <div className="mt-4 grid gap-5 sm:grid-cols-[190px_minmax(0,1fr)]">
                      <div>
                        <p className="text-[11px] font-bold text-muted">Foto Profil</p>
                        <div className="mt-2 flex flex-col items-center text-center">
                          <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full border border-line bg-primary-50 text-[24px] font-bold text-primary-700">
                            {view.avatarAssetId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={urlFotoProfil(view.avatarAssetId) ?? undefined}
                                alt={`Foto profil ${nama}`}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              nama.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          {isSelf ? (
                            <Link href="/app/pengaturan#cv-pribadi" className="sb-btn sb-btn-outline mt-2.5 !h-8 px-3 text-[11px]">
                              Ubah Foto
                            </Link>
                          ) : null}
                          <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted2">
                            Format JPG/PNG, maks. 3 MB.
                          </p>
                        </div>
                      </div>
                      <dl className="grid content-start gap-x-8 gap-y-2.5 sm:grid-cols-2">
                        <BarisData label="Nama Lengkap" value={view.legalName} />
                        <BarisData label="Tanggal Bergabung" value={formatDate(view.joinedOn)} />
                        <BarisData
                          label="No ID Anggota"
                          value={
                            <span className="inline-flex items-center gap-1.5">
                              {view.memberNumber ?? "Belum diterbitkan"}
                              {view.memberNumber ? <SalinTeks teks={view.memberNumber} label="nomor anggota" /> : null}
                            </span>
                          }
                        />
                        <BarisData label="Masa Berlaku" value={masaBerlaku} />
                        <BarisData
                          label="Status"
                          value={<span className="inline-flex rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-800">{statusLabel}</span>}
                        />
                        <BarisData label="Durasi Keanggotaan" value={lamaHari !== null ? `${lamaHari} hari` : "—"} />
                        <BarisData
                          label="Level"
                          value={
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf6e3] px-2.5 py-0.5 text-[11px] font-semibold text-[#8a6d22]">
                              <Crown size={11} aria-hidden /> Gold
                            </span>
                          }
                        />
                        <BarisData label="Peran" value={peranLabel} />
                      </dl>
                    </div>

                    <h3 className="mt-5 text-[12px] font-bold text-ink">Tentang</h3>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                      {view.summary ||
                        (sembunyi("ringkasan")
                          ? "Bagian ini disembunyikan pemiliknya."
                          : "Anggota ini belum mengisi ringkasan diri.")}
                    </p>
                  </section>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <section className="rounded-2xl border border-line bg-white p-4">
                      <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                        <Sparkles size={14} className="text-primary-700" aria-hidden /> Kontak
                      </h2>
                      {kontak ? (
                        <dl className="mt-2.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <dt className="text-[10.5px] text-muted">Email</dt>
                              <dd className="break-all text-[12px] font-semibold text-ink">{kontak.email || "—"}</dd>
                            </div>
                            {kontak.email ? <SalinTeks teks={kontak.email} label="email" /> : null}
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <dt className="text-[10.5px] text-muted">No. Telepon</dt>
                              <dd className="text-[12px] font-semibold text-ink">{kontak.telepon || "—"}</dd>
                            </div>
                            {kontak.telepon ? <SalinTeks teks={kontak.telepon} label="telepon" /> : null}
                          </div>
                        </dl>
                      ) : (
                        <p className="mt-2 text-[11px] leading-relaxed text-muted">
                          Email dan telepon hanya tampil untuk pemilik profil dan Sekretariat —
                          demi privasi anggota. Untuk keperluan resmi, hubungi Sekretariat organisasi.
                        </p>
                      )}
                    </section>

                    <section className="rounded-2xl border border-line bg-white p-4">
                      <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                        <MapPin size={14} className="text-primary-700" aria-hidden /> Alamat
                      </h2>
                      <p className="mt-2 text-[10.5px] text-muted">Alamat Lengkap</p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-ink">
                        {alamatLengkap || "Belum diisi."}
                      </p>
                      {tautanPeta ? (
                        <a
                          href={tautanPeta}
                          target="_blank"
                          rel="noreferrer"
                          className="sb-btn sb-btn-outline mt-2.5 !h-8 px-3 text-[11px]"
                        >
                          <MapPinned size={12} aria-hidden /> Lihat di Peta
                        </a>
                      ) : null}
                    </section>

                    <section className="rounded-2xl border border-line bg-white p-4">
                      <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                        <Building2 size={14} className="text-primary-700" aria-hidden /> Organisasi
                      </h2>
                      <dl className="mt-2.5 space-y-2.5">
                        <BarisData label="Divisi / Unit" value={view.unitName || "Umum"} />
                        <BarisData label="Jabatan" value={view.positionTitle || peranLabel || "Anggota"} />
                        <BarisData
                          label="Status Organisasi"
                          value={
                            <span className="inline-flex rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-800">
                              {statusLabel}
                            </span>
                          }
                        />
                      </dl>
                    </section>
                  </div>

                  <div className="flex items-start gap-2 rounded-2xl border border-primary-200 bg-primary-50 px-4 py-3 text-[11px] leading-relaxed text-primary-800">
                    <span aria-hidden className="mt-0.5"><BadgeCheck size={14} /></span>
                    <p>
                      Profil ini menampilkan data yang Anda berikan saat pendaftaran dan selama
                      keanggotaan. Untuk perubahan data resmi (identitas, status, atau organisasi),
                      hubungi Sekretariat organisasi.
                    </p>
                  </div>
                </>
              ) : null}

              {tab === "keanggotaan" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <CreditCard size={15} className="text-primary-700" aria-hidden /> Keanggotaan
                  </h2>
                  <dl className="mt-4 grid content-start gap-x-8 gap-y-2.5 sm:grid-cols-2">
                    <BarisData label="No ID Anggota" value={view.memberNumber ?? "Belum diterbitkan"} />
                    <BarisData label="Status" value={statusLabel} />
                    <BarisData label="Level kartu" value="Gold" />
                    <BarisData label="Masa Berlaku" value={masaBerlaku} />
                    <BarisData label="Lama Bergabung" value={lamaHari !== null ? `${lamaHari} hari` : "—"} />
                    <BarisData label="Tanggal Bergabung" value={formatDate(view.joinedOn)} />
                    <BarisData label="Peran" value={peranLabel} />
                    <BarisData label="Divisi / Unit" value={view.unitName || "Umum"} />
                  </dl>
                </section>
              ) : null}

              {tab === "pendidikan" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <GraduationCap size={15} className="text-primary-700" aria-hidden /> Pendidikan
                  </h2>
                  {view.educations.length ? (
                    <ul className="mt-3 space-y-2">
                      {view.educations.map((item) => (
                        <PendidikanLine key={item.id} item={item} />
                      ))}
                    </ul>
                  ) : sembunyi("pendidikan") ? (
                    <p className="mt-3 text-[12px] text-muted">Bagian ini disembunyikan pemiliknya.</p>
                  ) : (
                    <p className="mt-3 text-[12px] text-muted">Belum ada data pendidikan.</p>
                  )}
                </section>
              ) : null}

              {tab === "pengalaman" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <Briefcase size={15} className="text-primary-700" aria-hidden /> Pengalaman
                  </h2>
                  {view.experiences.length ? (
                    <ul className="mt-3 space-y-2">
                      {view.experiences.map((item) => (
                        <PengalamanLine key={item.id} item={item} />
                      ))}
                    </ul>
                  ) : sembunyi("pengalaman") ? (
                    <p className="mt-3 text-[12px] text-muted">Bagian ini disembunyikan pemiliknya.</p>
                  ) : (
                    <p className="mt-3 text-[12px] text-muted">Belum ada data pengalaman.</p>
                  )}
                </section>
              ) : null}

              {tab === "keterampilan" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <Wrench size={15} className="text-primary-700" aria-hidden /> Keterampilan &amp; Minat
                  </h2>
                  <h3 className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Minat</h3>
                  {view.interests.length ? (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {view.interests.map((item) => (
                        <li key={item} className="rounded-full border border-line px-3 py-1 text-[11px] text-ink">{item}</li>
                      ))}
                    </ul>
                  ) : sembunyi("minat") ? (
                    <p className="mt-2 text-[12px] text-muted">Bagian ini disembunyikan pemiliknya.</p>
                  ) : (
                    <p className="mt-2 text-[12px] text-muted">Belum ada data minat.</p>
                  )}
                  <h3 className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Keterampilan</h3>
                  {view.skills.length ? (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {view.skills.map((item) => (
                        <li key={item} className="rounded-full border border-line px-3 py-1 text-[11px] text-ink">{item}</li>
                      ))}
                    </ul>
                  ) : sembunyi("keterampilan") ? (
                    <p className="mt-2 text-[12px] text-muted">Bagian ini disembunyikan pemiliknya.</p>
                  ) : (
                    <p className="mt-2 text-[12px] text-muted">Belum ada data keterampilan.</p>
                  )}
                </section>
              ) : null}

              {tab === "komunitas" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <Users size={15} className="text-primary-700" aria-hidden /> Komunitas Diikuti
                  </h2>
                  {komunitasDiikuti.length ? (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {komunitasDiikuti.map((item) => (
                        <li key={item} className="rounded-full border border-line px-3 py-1 text-[11.5px] text-ink">{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-[12px] text-muted">Belum mengikuti komunitas.</p>
                  )}
                </section>
              ) : null}

              {tab === "riwayat" ? (
                <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                  <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold text-ink">
                    <History size={15} className="text-primary-700" aria-hidden /> Riwayat Aktivitas
                  </h2>
                  <p className="mt-1 text-[11px] text-muted">
                    Peristiwa nyata yang tercatat — keanggotaan, komunitas, dan kontribusi publik.
                  </p>
                  {sembunyi("aktivitas") ? (
                    <p className="mt-3 text-[12px] text-muted">Bagian ini disembunyikan pemiliknya.</p>
                  ) : (
                    <LiniMasaAktivitas items={view.aktivitasTerbaru} />
                  )}
                </section>
              ) : null}
            </div>

            <aside className="space-y-4">
              <section className="rounded-2xl border border-line bg-white p-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <CreditCard size={14} className="text-primary-700" aria-hidden /> Kartu Anggota
                </h2>
                <div className="mt-3">
                  <KartuAnggotaVisual nomor={view.memberNumber ?? "KWT-0000-0000"} nama={nama} />
                </div>
              </section>

              <section className="rounded-2xl border border-line bg-white p-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <Users size={14} className="text-primary-700" aria-hidden /> Statistik Anggota
                </h2>
                {sembunyi("aktivitas") ? (
                  <p className="mt-2 text-[11px] text-muted">Disembunyikan pemiliknya.</p>
                ) : (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { icon: <Newspaper size={14} />, value: view.jumlahPostingan, label: "Postingan" },
                    { icon: <Sparkles size={14} />, value: view.jumlahKontribusi, label: "Kontribusi" },
                    { icon: <Users size={14} />, value: view.jumlahKomunitas, label: "Komunitas Diikuti" },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-xl bg-primary-50/60 px-2 py-3 text-center">
                      <span aria-hidden className="mx-auto grid h-7 w-7 place-items-center rounded-full bg-white text-primary-700">
                        {stat.icon}
                      </span>
                      <p className="mt-1 font-display text-lg font-bold text-ink">{stat.value}</p>
                      <p className="text-[9.5px] leading-tight text-muted">{stat.label}</p>
                    </div>
                  ))}
                </div>
                )}
              </section>

              <section className="rounded-2xl border border-line bg-white p-4">
                <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                  <History size={14} className="text-primary-700" aria-hidden /> Aktivitas Terbaru
                  <Link href={hrefTab("riwayat")} className="ml-auto text-[11px] font-semibold text-primary-700 hover:underline">
                    Lihat Semua →
                  </Link>
                </h2>
                {sembunyi("aktivitas") ? (
                  <p className="mt-2 text-[11px] text-muted">Disembunyikan pemiliknya.</p>
                ) : (
                  <LiniMasaAktivitas items={view.aktivitasTerbaru.slice(0, 4)} />
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
