"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Lock, ShieldCheck, Sparkles, UserRound, Camera, ImageIcon, MailCheck } from "lucide-react";
import { MEMBER_INTEREST_OPTIONS } from "@/config/member-profile";
import { Badge, Card, CardHeader, Avatar, Notice } from "@/components/ui";
import { Btn, Field, TextInput } from "@/components/act";
import { formatDateID } from "@/lib/format";
import { updateMemberProfile } from "@/app/actions/member-profile";
import { AlamatLengkapInput, type AlamatLengkapValue } from "@/components/alamat-lengkap";
import { saveProfileMedia } from "@/app/actions/profile-cv";
import { resendCommunityVerification } from "@/app/actions/registration-pathways";
import { ProfileCvCard } from "@/components/profile-cv-card";
import type { ProfileCvData } from "@/lib/self-profile";

export interface MemberProfileData {
  personId: string;
  legalName: string;
  email: string;
  lastLoginAt: string | null;
  preferredName: string;
  phone: string;
  village: string;
  address: string;
  district: string;
  regency: string;
  province: string;
  postalCode: string;
  memberNumber: string | null;
  membershipStatus: string | null;
  joinedOn: string | null;
  role: string;
  scope: string;
  interests: string[];
}

type EditableProfile = {
  preferredName: string;
  phone: string;
  alamat: AlamatLengkapValue;
  interests: string[];
};

const MEMBERSHIP_STATUS: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Nonaktif",
  left: "Tidak lagi menjadi anggota",
  archived: "Arsip",
};

function sameInterests(a: string[], b: string[]): boolean {
  const left = [...a].sort();
  const right = [...b].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function ProfilClient({
  profile,
  loadError,
  cv,
}: {
  profile: MemberProfileData | null;
  loadError: boolean;
  cv?: ProfileCvData;
}) {
  const router = useRouter();
  const cvData: ProfileCvData = cv ?? { summary: "", educations: [], experiences: [], skills: [], avatarAssetId: null, bannerAssetId: null };
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaPending, setMediaPending] = useState<"avatar" | "banner" | null>(null);
  const [mediaMessage, setMediaMessage] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [resendPending, setResendPending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function uploadMedia(kind: "avatar" | "banner", file: File | undefined) {
    if (!file || mediaPending) return;
    setMediaPending(kind);
    setMediaError(null);
    setMediaMessage(null);
    try {
      const formData = new FormData();
      formData.set("kind", kind);
      formData.set("file", file);
      const result = await saveProfileMedia(formData);
      if (!result.ok) {
        setMediaError(result.message);
        return;
      }
      setMediaMessage(result.message);
      router.refresh();
    } catch {
      setMediaError("Unggahan belum berhasil. Periksa koneksi lalu coba kembali.");
    } finally {
      setMediaPending(null);
    }
  }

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
  const initial: EditableProfile = {
    preferredName: profile?.preferredName || profile?.legalName || "",
    phone: profile?.phone ?? "",
    alamat: {
      province: profile?.province ?? "",
      regency: profile?.regency ?? "",
      district: profile?.district ?? "",
      village: profile?.village ?? "",
      postalCode: profile?.postalCode ?? "",
      detail: profile?.address ?? "",
    },
    interests: profile?.interests ?? [],
  };
  const [saved, setSaved] = useState<EditableProfile>(initial);
  const [preferredName, setPreferredName] = useState(initial.preferredName);
  const [phone, setPhone] = useState(initial.phone);
  const [alamat, setAlamat] = useState<AlamatLengkapValue>(initial.alamat);
  const [interests, setInterests] = useState<string[]>(initial.interests);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const dirty = useMemo(
    () =>
      preferredName !== saved.preferredName ||
      phone !== saved.phone ||
      JSON.stringify(alamat) !== JSON.stringify(saved.alamat) ||
      !sameInterests(interests, saved.interests),
    [preferredName, phone, alamat, interests, saved],
  );

  function toggleInterest(key: string) {
    setMessage(null);
    setError(null);
    setInterests((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  async function save() {
    if (!profile || pending || !dirty) return;
    setError(null);
    setMessage(null);
    setPending(true);
    try {
      const result = await updateMemberProfile({
        preferredName,
        phone,
        village: alamat.village,
        address: alamat.detail,
        district: alamat.district,
        regency: alamat.regency,
        province: alamat.province,
        postalCode: alamat.postalCode,
        interests,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const next = { preferredName, phone, alamat: { ...alamat }, interests: [...interests] };
      setSaved(next);
      setMessage(result.message);
      router.refresh();
    } catch {
      setError("Profil belum dapat disimpan. Periksa koneksi lalu coba kembali.");
    } finally {
      setPending(false);
    }
  }

  function cancelChanges() {
    setPreferredName(saved.preferredName);
    setPhone(saved.phone);
    setAlamat({ ...saved.alamat });
    setInterests([...saved.interests]);
    setError(null);
    setMessage(null);
  }

  if (loadError) {
    return (
      <div className="pb-10">
        <header className="mb-5 border-b border-line pb-4">
          <div className="sb-label mb-1.5">Akun & profil</div>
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
          <div className="sb-label mb-1.5">Akun & profil</div>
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
    : "Belum tercatat";
  return (
    <div className="pb-10">
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[var(--sb-primary-900)] text-white">
        {cvData.bannerAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/files/${cvData.bannerAssetId}?disposition=inline`}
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
                  src={`/api/files/${cvData.avatarAssetId}?disposition=inline`}
                  alt="Foto profil"
                  width={900}
                  height={900}
                  className="h-20 w-20 rounded-full border-2 border-white/70 object-cover"
                />
              ) : (
                <div className="grid h-20 w-20 place-items-center rounded-full border-2 border-white/70 bg-[var(--sb-accent-300)] font-display text-3xl font-semibold text-[var(--sb-primary-900)]">{(profile.preferredName || profile.legalName).trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</div>
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full border border-white/60 bg-black/55 text-white"
                aria-label="Ubah foto profil"
              >
                <Camera size={13} />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => { void uploadMedia("avatar", e.target.files?.[0]); e.target.value = ""; }}
              />
            </div>
            <div className="min-w-0 flex-1 break-words"><p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--sb-accent-300)]">Ruang pribadi anggota</p><h1 className="mt-2 font-display text-3xl font-semibold">{profile.preferredName || profile.legalName}</h1><p className="mt-1 text-sm text-white/75">{profile.role} · {profile.scope}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs">{membershipStatus}</span>
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/30 px-3 text-xs"
              >
                <ImageIcon size={13} /> Ubah banner
              </button>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => { void uploadMedia("banner", e.target.files?.[0]); e.target.value = ""; }}
              />
            </div>
          </div>
          {mediaError ? <p className="relative mt-3 rounded-sb-sm border border-white/30 bg-black/40 px-3 py-2 text-[12px]" role="alert">{mediaError}</p> : null}
          {mediaMessage ? <p className="relative mt-3 rounded-sb-sm border border-white/30 bg-black/40 px-3 py-2 text-[12px]" role="status">{mediaMessage}{mediaPending ? "…" : ""}</p> : null}
          <div className="relative mt-6 grid gap-3 border-t border-white/15 pt-5 sm:grid-cols-3">
            {[["No ID anggota", profile.memberNumber ?? "Belum diterbitkan"], ["Bergabung", profile.joinedOn ? formatDateID(profile.joinedOn) : "Belum tercatat"], ["Domisili", saved.alamat.village || saved.alamat.district || "Lengkapi alamat Anda"]].map(([label,value])=><div key={label} className="min-w-0 break-words"><p className="text-xs text-white/60">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div>)}
          </div>
          <nav aria-label="Bagian profil" className="relative mt-6 flex flex-wrap gap-2"><a href="#edit-profil" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold text-[var(--sb-primary-900)]">Perbarui profil</a><a href="#tentang" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 text-sm">Tentang</a><Link href="/app/pengaturan" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 text-sm">Pengaturan akun</Link><Link href="/app/anggota" className="inline-flex min-h-11 items-center px-3 text-sm text-white/80">Kembali ke portal →</Link></nav>
        </div>
      </section>
      <div id="tentang" className="mb-5 scroll-mt-24">
        <ProfileCvCard cv={cvData} />
      </div>
      <section className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Panduan profil">
        {[["Kontak Anda", saved.phone ? "Nomor kontak tersimpan" : "Lengkapi kontak agar petugas dapat menghubungi"], ["Minat & keterampilan", saved.interests.length ? `${saved.interests.length} pilihan tersimpan` : "Pilih sesuai kegiatan yang Anda minati"], ["Data tetap pribadi", "Kontak dan data akun tidak ditampilkan pada profil organisasi publik"]].map(([title,text])=><div key={title} className="rounded-2xl border border-line bg-white p-4"><h2 className="text-sm font-semibold">{title}</h2><p className="mt-1 text-xs leading-relaxed text-muted">{text}</p></div>)}
      </section>

      <div id="edit-profil" className="scroll-mt-24 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            title="Data yang dapat Anda ubah"
            subtitle="Disimpan pada database organisasi"
            action={dirty ? <Badge tone="warning">Belum disimpan</Badge> : <Badge tone="success">Tersimpan</Badge>}
          />
          <div className="space-y-3 p-4">
            <div className="flex items-center gap-3 rounded-sb-sm bg-paper p-3">
              <Avatar name={preferredName || profile.legalName} size={44} />
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">{preferredName || profile.legalName}</div>
                <div className="text-[11px] text-muted">{profile.role} · {profile.memberNumber ?? "Nomor anggota belum diterbitkan"}</div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama tampilan" required>
                {(id) => <TextInput id={id} value={preferredName} onChange={(e) => { setPreferredName(e.target.value); setMessage(null); setError(null); }} maxLength={80} />}
              </Field>
              <Field label="Nomor WhatsApp">
                {(id) => <TextInput id={id} value={phone} onChange={(e) => { setPhone(e.target.value); setMessage(null); setError(null); }} maxLength={20} />}
              </Field>
              <Field label="Status keanggotaan" hint="Dikelola Sekretariat">
                {(id) => <TextInput id={id} value={membershipStatus} readOnly disabled />}
              </Field>
            </div>

            <div className="mt-3">
              <AlamatLengkapInput
                label="Alamat lengkap"
                required={false}
                value={alamat}
                onChange={(next) => { setAlamat(next); setMessage(null); setError(null); }}
              />
            </div>

            <div>
              <div className="mb-1 text-[12px] font-semibold text-ink2">Minat &amp; keterampilan</div>
              <div className="flex flex-wrap gap-1.5">
                {MEMBER_INTEREST_OPTIONS.map((option) => {
                  const selected = interests.includes(option.key);
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleInterest(option.key)}
                      className={`min-h-[34px] rounded-full border px-3 text-[11.5px] font-semibold transition ${
                        selected ? "border-primary-600 bg-primary-600 text-white" : "border-line bg-white text-ink2 hover:border-primary-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-muted2">
                {interests.length} minat dipilih — dapat digunakan untuk pencocokan kegiatan dan pelatihan.
              </p>
            </div>

            {error ? <p className="rounded-sb-sm border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12px] text-[var(--sb-danger)]" role="alert">{error}</p> : null}
            {message ? <p className="rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-3 py-2 text-[12px] text-[var(--sb-success)]" role="status">{message}</p> : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Btn variant="primary" icon={<Save size={14} />} onClick={() => void save()} disabled={!dirty || pending} loading={pending}>
                Simpan profil
              </Btn>
              {dirty ? (
                <Btn variant="ghost" onClick={cancelChanges} disabled={pending}>
                  Batalkan perubahan
                </Btn>
              ) : null}
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Data keanggotaan resmi" subtitle="Dikelola Sekretariat — baca saja" action={<Lock size={14} className="text-muted2" />} />
            <dl className="divide-y divide-line text-[12.5px]">
              {[
                ["Nama legal", profile.legalName],
                ["Email akun", profile.email],
                ["Masuk terakhir", profile.lastLoginAt ? new Date(profile.lastLoginAt.replace(" ", "T") + "Z").toLocaleString("id-ID") : "Belum tercatat"],
                ["Nomor anggota", profile.memberNumber ?? "Belum diterbitkan"],
                ["Peran akun", profile.role],
                ["Lingkup akses", profile.scope],
                ["Status", membershipStatus],
                ["Tanggal bergabung", profile.joinedOn ? formatDateID(profile.joinedOn) : "Belum tercatat"],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 break-all text-right font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-line px-4 py-2.5 text-[10.5px] text-muted2">
              Perubahan identitas legal, nomor anggota, jabatan, dan status memerlukan verifikasi serta keputusan organisasi.
            </div>
          </Card>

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

          <div className="rounded-sb-sm border border-[var(--sb-info)]/25 bg-[var(--sb-info-bg)] px-3.5 py-3 text-[12px] text-[var(--sb-info)]">
            <div className="mb-0.5 flex items-center gap-1.5 font-semibold"><ShieldCheck size={14} /> Pemisahan data</div>
            Anda dapat mengubah nama tampilan, kontak, desa, minat kegiatan, bagian Tentang (ringkasan diri, pendidikan, pengalaman, keterampilan), foto profil, dan banner. Data resmi dan keputusan keanggotaan hanya berubah melalui peran yang berwenang.
          </div>

          <div id="keamanan" className="scroll-mt-24">
            <Card>
              <CardHeader title="Pengaturan akun" subtitle="Kata sandi dan preferensi email aktivitas — dikelola di halaman Pengaturan" action={<Lock size={14} className="text-muted2" />} />
              <div className="p-4">
                <Link href="/app/pengaturan" className="sb-btn sb-btn-outline">Buka halaman Pengaturan</Link>
              </div>
            </Card>
          </div>

          <div className="flex items-center gap-2 rounded-sb-sm border border-line bg-paper px-3.5 py-2.5 text-[11.5px] text-muted">
            <UserRound size={14} /> Masuk sebagai {profile.role} · {profile.scope}
          </div>
        </div>
      </div>
    </div>
  );
}
