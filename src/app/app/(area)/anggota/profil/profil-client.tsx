"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkles, MailCheck, Lock, ImageIcon, Camera, PencilLine, ArrowRight, Share2 } from "lucide-react";
import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { Btn } from "@/components/act";
import { formatDateID } from "@/lib/format";
import { urlFotoProfil, urlHeroOrang } from "@/lib/foto-orang";
import { resendCommunityVerification } from "@/app/actions/registration-pathways";
import { ProfileCvView } from "@/components/profile-cv-view";
import { FeedCard } from "@/components/komunitas-cards";
import type { FeedItem } from "@/lib/komunitas-feed";
import type { SelfProfileRecord, ProfileCvData } from "@/lib/self-profile";

/** Kompatibilitas: nama lama untuk data profil mandiri. */
export type MemberProfileData = SelfProfileRecord;

/** Postingan profil = item feed komunitas (kabar & topik) beserta lampirannya. */
export type ProfilPostingan = FeedItem;

export interface ProfilKomunitas {
  peran: string;
  status: string;
}

/** Statistik sosial nyata (v9.community_user_follows) — terpisah dari keanggotaan. */
export interface ProfilSosial {
  jumlahPengikut: number;
  jumlahMengikuti: number;
}

const MEMBERSHIP_STATUS: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Nonaktif",
  left: "Tidak lagi menjadi anggota",
  archived: "Arsip",
};

const TABS = [
  { key: "postingan", label: "Postingan" },
  { key: "tentang", label: "Tentang" },
  { key: "komunitas", label: "Komunitas" },
  { key: "media", label: "Media" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/**
 * Halaman Profil — murni OUTPUT (identitas dan informasi yang ditampilkan).
 * Seluruh pengisian dan perubahan data berada di halaman Pengaturan.
 */
export function ProfilClient({
  profile,
  loadError,
  cv,
  posts = [],
  komunitas = null,
  social = null,
}: {
  profile: MemberProfileData | null;
  loadError: boolean;
  cv?: ProfileCvData;
  posts?: ProfilPostingan[];
  komunitas?: ProfilKomunitas | null;
  social?: ProfilSosial | null;
}) {
  const [bagikan, setBagikan] = useState<string | null>(null);
  const cvData: ProfileCvData =
    cv ?? { summary: "", educations: [], experiences: [], skills: [], avatarAssetId: null, bannerAssetId: null };
  const [activeTab, setActiveTab] = useState<TabKey>("tentang");
  const [resendPending, setResendPending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function resendVerification() {
    if (resendPending) return;
    setResendPending(true);
    setResendMessage(null);
    try {
      const result = await resendCommunityVerification();
      setResendMessage(result.message);
    } catch {
      setResendMessage("Permintaan belum dapat diproses. Coba kembali beberapa saat lagi.");
    } finally {
      setResendPending(false);
    }
  }

  if (loadError) {
    return (
      <div className="pb-10">
        <header className="mb-5 border-b border-line pb-4">
          <div className="sb-label mb-1.5">Akun &amp; profil</div>
          <h1 className="font-display text-[24px] leading-tight font-semibold text-ink sm:text-[27px]">Profil saya</h1>
        </header>
        <Notice tone="danger" title="Profil belum dapat dimuat">
          Layanan data anggota sedang tidak tersedia. Data tidak akan diganti dengan profil contoh.
          Muat ulang halaman setelah koneksi pulih.
        </Notice>
        <div className="mt-4 rounded-sb-sm border border-line bg-white px-4 py-3 text-[12px] text-muted">
          Pengaturan akun (kata sandi dan preferensi email) dikelola terpisah di halaman{" "}
          <Link href="/app/pengaturan" className="font-semibold text-primary-700 underline">Pengaturan</Link>.
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="pb-10">
        <header className="mb-5 border-b border-line pb-4">
          <div className="sb-label mb-1.5">Akun &amp; profil</div>
          <h1 className="font-display text-[24px] leading-tight font-semibold text-ink sm:text-[27px]">Profil saya</h1>
        </header>
        <Notice tone="warning" title="Data anggota belum terhubung">
          Akun Anda belum memiliki data orang yang terhubung di buku induk organisasi.
          Hubungi Sekretariat untuk pemeriksaan identitas akun.
        </Notice>
        <div className="mt-4 rounded-sb-sm border border-line bg-white px-4 py-3 text-[12px] text-muted">
          Pengaturan akun (kata sandi dan preferensi email) dikelola terpisah di halaman{" "}
          <Link href="/app/pengaturan" className="font-semibold text-primary-700 underline">Pengaturan</Link>.
        </div>
      </div>
    );
  }

  const membershipStatus = profile.membershipStatus
    ? MEMBERSHIP_STATUS[profile.membershipStatus] ?? profile.membershipStatus
    : "Peserta komunitas";
  const domisili = profile.village || profile.district || "Lengkapi alamat Anda di Pengaturan";

  return (
    <div className="pb-10">
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[var(--sb-primary-900)] text-white">
        {cvData.bannerAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={urlHeroOrang(cvData.bannerAssetId) ?? undefined}
            alt="Banner hero profil"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full border-[32px] border-white/5" />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/15" />
        <div className="relative p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative shrink-0">
              {cvData.avatarAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={urlFotoProfil(cvData.avatarAssetId) ?? undefined}
                  alt="Foto profil"
                  width={900}
                  height={900}
                  className="h-20 w-20 rounded-full border-2 border-white/70 object-cover"
                />
              ) : (
                <div className="grid h-20 w-20 place-items-center rounded-full border-2 border-white/70 bg-[var(--sb-accent-300)] font-display text-3xl font-semibold text-[var(--sb-primary-900)]">
                  {(profile.preferredName || profile.legalName).trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}
                </div>
              )}
              <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full border border-white/60 bg-black/55 text-white">
                <Camera size={13} />
              </span>
            </div>
            <div className="min-w-0 flex-1 break-words">
              <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--sb-accent-300)]">Ruang pribadi</p>
              <h1 className="mt-2 font-display text-3xl font-semibold">{profile.preferredName || profile.legalName}</h1>
              <p className="mt-1 text-sm text-white/75">{profile.role} · {profile.scope}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs">{membershipStatus}</span>
              <button
                type="button"
                onClick={() => {
                  const url = window.location.href;
                  void navigator.clipboard?.writeText(url).then(() => {
                    setBagikan("Tautan disalin ✓");
                    setTimeout(() => setBagikan(null), 2200);
                  });
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/30 px-3 text-xs hover:bg-white/10"
              >
                <Share2 size={13} /> {bagikan ?? "Bagikan profil"}
              </button>
              <Link
                href="/app/pengaturan#profil-pribadi"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/30 px-3 text-xs hover:bg-white/10"
              >
                <PencilLine size={13} /> Edit profil
              </Link>
            </div>
          </div>
          <div className="relative mt-6 grid gap-3 border-t border-white/15 pt-5 sm:grid-cols-5">
            {[["No ID anggota", profile.memberNumber ?? "Belum diterbitkan"], ["Bergabung", profile.joinedOn ? formatDateID(profile.joinedOn) : "Belum tercatat"], ["Domisili", domisili], ["Pengikut", String(social?.jumlahPengikut ?? 0)], ["Mengikuti", String(social?.jumlahMengikuti ?? 0)]].map(([label, value]) => (
              <div key={label} className="min-w-0 break-words">
                <p className="text-xs text-white/60">{label}</p>
                <p className="mt-1 text-sm font-semibold">{value}</p>
              </div>
            ))}
          </div>
          <nav aria-label="Bagian profil" className="relative mt-6 flex flex-wrap gap-2">
            <Link href="/app/pengaturan#profil-pribadi" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-[var(--sb-primary-900)]">
              Perbarui profil <ArrowRight size={14} />
            </Link>
            <a href="#tentang" onClick={() => setActiveTab("tentang")} className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 text-sm">Tentang</a>
            <Link href="/app/pengaturan" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 text-sm">Pengaturan</Link>
            <Link href="/app/anggota" className="inline-flex min-h-11 items-center px-3 text-sm text-white/80">Kembali ke portal →</Link>
          </nav>
        </div>
      </section>

      <nav aria-label="Tab profil" className="mb-5 flex flex-wrap gap-1.5 border-b border-line pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            aria-current={activeTab === tab.key}
            className={`min-h-[38px] rounded-xl px-4 text-[13px] font-semibold transition ${
              activeTab === tab.key
                ? "bg-primary-600 text-white"
                : "border border-line bg-white text-ink2 hover:border-primary-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === "postingan" ? (
        <section id="postingan" className="mb-5 scroll-mt-24" aria-label="Postingan">
          <Card className="mb-3">
            <CardHeader title="Postingan" subtitle="Kabar dan topik Anda di komunitas — lengkap dengan lampirannya" />
            {!posts.length ? (
              <p className="px-4 py-4 text-[12px] text-muted">
                Belum ada postingan. Bagikan kabar di{" "}
                <Link href="/app/beranda" className="font-semibold text-primary-700 underline">Beranda</Link>{" "}
                atau tulis topik di{" "}
                <Link href="/forum" className="font-semibold text-primary-700 underline">Forum</Link>.
              </p>
            ) : null}
            <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted2">
              Kabar dengan tautan, foto, dan dokumen tampil di sini dan di feed komunitas.
            </div>
          </Card>
          <div className="space-y-3">
            {posts.map((post) => (
              <FeedCard key={post.id} item={post} bolehKelola />
            ))}
          </div>
        </section>
      ) : null}

      {activeTab === "tentang" ? (
        <section id="tentang" className="mb-5 scroll-mt-24" aria-label="Tentang">
          <ProfileCvView cv={cvData} />
        </section>
      ) : null}

      {activeTab === "komunitas" ? (
        <section id="komunitas" className="mb-5 scroll-mt-24" aria-label="Komunitas">
          <Card>
            <CardHeader title="Komunitas" subtitle="Keterlibatan Anda dalam komunitas organisasi" />
            {komunitas ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                <div>
                  <p className="text-[13px] font-semibold text-ink">Komunitas Srikandi Buana</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    Peran: {komunitas.peran} · Status: {komunitas.status}
                  </p>
                </div>
                <Link href="/forum" className="sb-btn sb-btn-outline min-h-9 text-[12px]">Buka Forum</Link>
              </div>
            ) : (
              <p className="px-4 py-4 text-[12px] text-muted">
                Anda belum bergabung dengan komunitas. Buka{" "}
                <Link href="/forum" className="font-semibold text-primary-700 underline">Forum</Link>{" "}
                untuk berpartisipasi.
              </p>
            )}
          </Card>
        </section>
      ) : null}

      {activeTab === "media" ? (
        <section id="media" className="mb-5 scroll-mt-24" aria-label="Media">
          <Card>
            <CardHeader
              title="Media"
              subtitle="Foto profil dan banner Anda"
              action={<Link href="/app/pengaturan#profil-pribadi" className="sb-btn sb-btn-outline min-h-8 text-[11.5px]">Kelola</Link>}
            />
            <div className="grid gap-3 p-4 sm:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-line">
                {cvData.avatarAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlFotoProfil(cvData.avatarAssetId) ?? undefined} alt="Foto profil tersimpan" className="aspect-square w-full object-cover" />
                ) : (
                  <div className="grid aspect-square w-full place-items-center bg-paper text-[11px] text-muted">
                    <ImageIcon size={18} className="mb-1 text-muted2" /> Belum ada foto profil
                  </div>
                )}
              </div>
              <div className="overflow-hidden rounded-xl border border-line">
                {cvData.bannerAssetId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urlHeroOrang(cvData.bannerAssetId) ?? undefined} alt="Banner tersimpan" className="aspect-video w-full object-cover" />
                ) : (
                  <div className="grid aspect-video w-full place-items-center bg-paper text-[11px] text-muted">
                    <ImageIcon size={18} className="mb-1 text-muted2" /> Belum ada banner
                  </div>
                )}
              </div>
            </div>
          </Card>
        </section>
      ) : null}

      <section className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Panduan profil">
        {[
          ["Data tetap pribadi", "Kontak dan data akun tidak ditampilkan pada profil anggota lain"],
          ["Kelola di Pengaturan", "Semua perubahan data diri dilakukan di satu pusat pengaturan"],
          ["Minat & keterampilan", profile.interests.length ? `${profile.interests.length} pilihan tersimpan` : "Pilih sesuai kegiatan yang Anda minati"],
        ].map(([title, text]) => (
          <div key={title} className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </section>

      <div id="langkah-lanjutan" className="scroll-mt-24">
        <Card>
          <CardHeader
            title="Langkah lanjutan"
            subtitle="Mitra & pemangku kepentingan — tidak wajib, dapat diajukan kapan saja"
            action={<Sparkles size={14} className="text-muted2" />}
          />
          <div className="space-y-3 p-4">
            {!profile.membershipStatus ? (
              <div className="rounded-sb-sm border border-[var(--sb-warning,#c98a1b)]/35 bg-[var(--sb-warning-bg,#fdf3e0)] p-3.5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <MailCheck size={15} /> Verifikasi email Anda untuk menjadi anggota
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Setelah email diverifikasi, Anda <strong>menjadi anggota</strong> dan
                  memperoleh <strong>No ID otomatis</strong> — akses dasbor, komunitas, dan
                  forum langsung terbuka. Belum menerima emailnya?
                </p>
                <Btn
                  variant="outline"
                  size="sm"
                  className="mt-2.5"
                  onClick={() => void resendVerification()}
                  loading={resendPending}
                  disabled={resendPending}
                >
                  Kirim ulang email verifikasi
                </Btn>
                {resendMessage ? <p className="mt-2 text-[11px] text-muted" role="status">{resendMessage}</p> : null}
              </div>
            ) : null}
            <div className="rounded-sb-sm border border-line bg-paper p-3.5">
              <p className="text-[13px] font-semibold text-ink">
                Daftar Mitra &amp; Pemangku Kepentingan
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Untuk NGO, pemerintah, yayasan, lembaga, dan mitra baru — pengajuan
                kelembagaan dengan bentuk keterlibatan, wilayah kerja, kewenangan, dan
                komitmen yang dicatat terpisah.
              </p>
              <Link
                href="/pendaftaran?langkah=mitra"
                className="sb-btn sb-btn-outline mt-2.5 min-h-9 text-[12px]"
              >
                Daftar
              </Link>
            </div>
            <p className="text-[10.5px] leading-relaxed text-muted2">
              Peran pengurus teknis ditetapkan oleh Admin Organisasi melalui Penugasan
              Peran — bukan melalui pengajuan.
            </p>
          </div>
        </Card>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 rounded-sb-sm border border-[var(--sb-info)]/25 bg-[var(--sb-info-bg)] px-3.5 py-3 text-[12px] text-[var(--sb-info)]">
        <Lock size={14} /> Data keanggotaan resmi, kata sandi, dan preferensi dikelola di halaman{" "}
        <Link href="/app/pengaturan" className="font-semibold underline">Pengaturan</Link>.
      </div>
    </div>
  );
}
