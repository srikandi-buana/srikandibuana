"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Camera, ImageIcon } from "lucide-react";
import { MEMBER_INTEREST_OPTIONS } from "@/config/member-profile";
import { Badge, Card, CardHeader, Avatar } from "@/components/ui";
import { urlFotoProfil } from "@/lib/foto-orang";
import { Btn, Field, TextInput } from "@/components/act";
import { updateMemberProfile } from "@/app/actions/member-profile";
import { AlamatLengkapInput, type AlamatLengkapValue } from "@/components/alamat-lengkap";
import { saveProfileMedia } from "@/app/actions/profile-cv";
import type { SelfProfileRecord, ProfileCvData } from "@/lib/self-profile";

type EditableProfile = {
  preferredName: string;
  phone: string;
  alamat: AlamatLengkapValue;
  interests: string[];
};

function sameInterests(a: string[], b: string[]): boolean {
  const left = [...a].sort();
  const right = [...b].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

const MEMBERSHIP_STATUS: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Nonaktif",
  left: "Tidak lagi menjadi anggota",
  archived: "Arsip",
};

/**
 * Pusat input data diri — dimuat di halaman Pengaturan (bagian "Profil
 * pribadi"): foto & banner, nama tampilan, kontak, alamat lengkap, dan minat.
 * Halaman Profil sendiri bersifat baca-saja.
 */
export function ProfilEditor({
  profile,
  cv,
}: {
  profile: SelfProfileRecord;
  cv?: ProfileCvData;
}) {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaPending, setMediaPending] = useState<"avatar" | "banner" | null>(null);
  const [mediaMessage, setMediaMessage] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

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

  const initial: EditableProfile = {
    preferredName: profile.preferredName || profile.legalName,
    phone: profile.phone ?? "",
    alamat: {
      province: profile.province ?? "",
      regency: profile.regency ?? "",
      district: profile.district ?? "",
      village: profile.village ?? "",
      postalCode: profile.postalCode ?? "",
      detail: profile.address ?? "",
    },
    interests: profile.interests ?? [],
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

  // Konfirmasi saat meninggalkan halaman dengan perubahan yang belum disimpan.
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  function toggleInterest(key: string) {
    setMessage(null);
    setError(null);
    setInterests((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  }

  async function save() {
    if (pending || !dirty) return;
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

  const membershipStatus = profile.membershipStatus
    ? MEMBERSHIP_STATUS[profile.membershipStatus] ?? profile.membershipStatus
    : "Belum tercatat";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Foto & banner"
          subtitle="Pratinjau tampil di halaman Profil — JPG/PNG/WebP"
          action={mediaPending ? <Badge tone="warning">Mengunggah…</Badge> : null}
        />
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative shrink-0">
              {cv?.avatarAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${cv.avatarAssetId}?disposition=inline`}
                  alt="Pratinjau foto profil"
                  className="h-20 w-20 rounded-full border border-line object-cover"
                />
              ) : (
                <Avatar name={preferredName || profile.legalName} size={80} photoSrc={urlFotoProfil(cv?.avatarAssetId)} />
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full border border-line bg-white text-ink shadow-sm"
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
            <div className="relative h-20 min-w-[180px] flex-1 overflow-hidden rounded-xl border border-line">
              {cv?.bannerAssetId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${cv.bannerAssetId}?disposition=inline`}
                  alt="Pratinjau banner profil"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full w-full place-items-center bg-paper text-[11px] text-muted">
                  Belum ada banner
                </div>
              )}
            </div>
            <Btn
              variant="outline"
              icon={<ImageIcon size={14} />}
              onClick={() => bannerInputRef.current?.click()}
              loading={mediaPending === "banner"}
              disabled={!!mediaPending}
            >
              Ubah banner
            </Btn>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => { void uploadMedia("banner", e.target.files?.[0]); e.target.value = ""; }}
            />
          </div>
          {mediaError ? <p className="rounded-sb-sm border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12px] text-[var(--sb-danger)]" role="alert">{mediaError}</p> : null}
          {mediaMessage ? <p className="rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-3 py-2 text-[12px] text-[var(--sb-success)]" role="status">{mediaMessage}</p> : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Data yang dapat Anda ubah"
          subtitle="Disimpan pada database organisasi"
          action={dirty ? <Badge tone="warning">Belum disimpan</Badge> : <Badge tone="success">Tersimpan</Badge>}
        />
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3 rounded-sb-sm bg-paper p-3">
            <Avatar name={preferredName || profile.legalName} size={44} photoSrc={urlFotoProfil(cv?.avatarAssetId)} />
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
                    className={`min-h-[34px] rounded-xl border px-3 text-[11.5px] font-semibold transition ${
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
          <p className="text-[10.5px] leading-relaxed text-muted2">
            Data resmi (nama legal, No ID anggota, status keanggotaan) dan keputusan keanggotaan hanya
            berubah melalui peran yang berwenang. Kontak tidak ditampilkan pada profil antar-anggota.
          </p>
        </div>
      </Card>
    </div>
  );
}
