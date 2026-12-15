import type { Metadata } from "next";
import Link from "next/link";
import { Mail, ShieldCheck, Lock, UserRound } from "lucide-react";
import { requireIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { loadSelfProfile, loadSelfProfileCv, muatPreferensiProfilSaya, type PreferensiProfilSaya } from "@/lib/self-profile";
import { muatHubunganSosialSaya, type HubunganSosialSaya } from "@/lib/direktori-anggota";
import { saveActivityEmailPreference } from "@/app/actions/activity-email";
import { AccountSecurityCard } from "@/components/account-security-card";
import { ProfilEditor } from "@/components/profil-editor";
import { ProfileCvCard } from "@/components/profile-cv-card";
import { PengaturanNav } from "@/components/pengaturan-nav";
import { PengaturanPesan } from "@/components/pesan/pengaturan-pesan-client";
import { StatusPersonalForm } from "@/components/status-personal-form";
import { PrivasiProfilClient } from "@/components/privasi-profil-client";
import { KelolaSosialMassal } from "@/components/kelola-sosial-massal";
import { Card, CardHeader, Notice } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Pengaturan" };

const MEMBERSHIP_STATUS: Record<string, string> = {
  active: "Aktif",
  pending: "Menunggu verifikasi",
  inactive: "Nonaktif",
  left: "Tidak lagi menjadi anggota",
  archived: "Arsip",
};

/**
 * Pusat pengaturan tunggal — SATU tempat untuk seluruh input: data diri
 * (profil pribadi + bagian Tentang), informasi akun, keamanan, dan
 * preferensi. Halaman Profil hanya menampilkan hasil (output).
 */
export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const identity = await requireIdentity();

  let profile: Awaited<ReturnType<typeof loadSelfProfile>> | null = null;
  let profileUnavailable = false;
  try {
    profile = await loadSelfProfile(identity);
  } catch (reason) {
    profileUnavailable = true;
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[pengaturan] Self profile unavailable", errorType);
  }
  let cv: Awaited<ReturnType<typeof loadSelfProfileCv>> | null = null;
  if (profile) {
    try {
      cv = await loadSelfProfileCv(identity);
    } catch {
      cv = null;
    }
  }

  let prefProfil: PreferensiProfilSaya | null = null;
  let prefUnavailable = false;
  try {
    prefProfil = await muatPreferensiProfilSaya(identity);
  } catch (reason) {
    prefUnavailable = true;
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[pengaturan] Profile preferences unavailable", errorType);
  }

  let hubunganSosial: HubunganSosialSaya | null = null;
  try {
    hubunganSosial = await muatHubunganSosialSaya(identity.userId);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[pengaturan] Social graph unavailable", errorType);
  }

  let enabled = true;
  let unavailable = false;
  let types = { assigned: true, status: true, agenda: true, reminder: true };
  try {
    const sql = getV9Sql();
    const preferences = rowsFromResult<{ enabled: boolean; assigned: boolean; status: boolean; agenda: boolean; reminder: boolean }>(
      await sql`SELECT enabled,assigned,status,agenda,reminder FROM v9.activity_email_preferences WHERE organization_id=${identity.organizationId} AND user_id=${identity.userId}`,
    )[0];
    enabled = preferences?.enabled ?? true;
    if (preferences) types = preferences;
  } catch {
    unavailable = true;
  }

  return (
    <main className="pb-10">
      <header className="mb-5 border-b border-line pb-4">
        <div className="sb-label mb-1.5">Akun &amp; preferensi</div>
        <h1 className="font-display text-[24px] font-semibold leading-tight text-ink sm:text-[27px]">Pengaturan</h1>
        <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
          Satu pusat untuk mengubah data diri, keamanan akun, dan preferensi Anda. Hasil
          perubahan tampil di halaman{" "}
          <Link href="/app/profil" className="font-semibold text-primary-700 underline">Profil Saya</Link>.
        </p>
      </header>

      {result === "saved" ? (
        <p role="status" className="mb-4 rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-4 py-3 text-[12px] text-[var(--sb-success)]">
          Preferensi email tersimpan. Perubahan berlaku mulai email berikutnya.
        </p>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)]">
        <PengaturanNav />

        <div className="space-y-5">
          <section id="profil-pribadi" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">01. Profil pribadi</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Nama tampilan, foto, banner, domisili (alamat lengkap), dan minat.
              </p>
            </div>
            {profileUnavailable ? (
              <Notice tone="danger" title="Data profil belum dapat dimuat">
                Layanan data anggota sedang tidak tersedia. Muat ulang halaman setelah koneksi pulih.
              </Notice>
            ) : profile ? (
              <div className="space-y-3">
                <ProfilEditor profile={profile} cv={cv ?? undefined} />
                {prefProfil ? <StatusPersonalForm awal={prefProfil.statusPersonal} /> : null}
              </div>
            ) : (
              <Notice tone="warning" title="Data anggota belum terhubung">
                Akun Anda belum memiliki data orang yang terhubung di buku induk organisasi.
                Hubungi Sekretariat untuk pemeriksaan identitas akun.
              </Notice>
            )}
          </section>

          {profile ? (
            <section id="tentang" className="scroll-mt-24">
              <div className="mb-2">
                <h2 className="text-[15px] font-semibold text-ink">02–04. Tentang</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Ringkasan diri, pendidikan (02), pengalaman (03), dan keterampilan (04) — tampil baca-saja di Profil.
                </p>
              </div>
              <ProfileCvCard cv={cv ?? { summary: "", educations: [], experiences: [], skills: [], avatarAssetId: null, bannerAssetId: null }} />
            </section>
          ) : null}

          {profile ? (
            <section id="akun" className="scroll-mt-24">
              <div className="mb-2">
                <h2 className="text-[15px] font-semibold text-ink">05. Akun</h2>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Identitas akun dan data resmi — dikelola organisasi, baca-saja.
                </p>
              </div>
              <Card>
                <CardHeader
                  title="Data keanggotaan resmi"
                  subtitle="Dikelola Sekretariat — baca saja"
                  action={<Lock size={14} className="text-muted2" />}
                />
                <dl className="divide-y divide-line text-[12.5px]">
                  {[
                    ["Nama legal", profile.legalName],
                    ["Email akun", profile.email],
                    ["Masuk terakhir", profile.lastLoginAt ? new Date(profile.lastLoginAt.replace(" ", "T") + "Z").toLocaleString("id-ID") : "Belum tercatat"],
                    ["Nomor anggota", profile.memberNumber ?? "Belum diterbitkan"],
                    ["Peran akun", profile.role],
                    ["Lingkup akses", profile.scope],
                    ["Status", profile.membershipStatus ? MEMBERSHIP_STATUS[profile.membershipStatus] ?? profile.membershipStatus : "Peserta komunitas"],
                    ["Tanggal bergabung", profile.joinedOn ? formatDateID(profile.joinedOn) : "Belum tercatat"],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                      <dt className="text-muted">{label}</dt>
                      <dd className="min-w-0 break-all text-right font-medium text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-line px-4 py-2.5 text-[10.5px] text-muted2">
                  Perubahan identitas legal, nomor anggota, jabatan, dan status memerlukan verifikasi
                  serta keputusan organisasi.
                </div>
              </Card>
            </section>
          ) : null}

          <section id="keamanan" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">06. Keamanan</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Kata sandi dan keamanan sesi akun Anda.
              </p>
            </div>
            <AccountSecurityCard />
          </section>

          <section id="privasi" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">07. Privasi</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Kendali visibilitas data pribadi Anda.
              </p>
            </div>
            <p className="mb-2 text-[11.5px] leading-relaxed text-muted">
              Yang berlaku tetap: email dan telepon tidak pernah tampil sebagai identitas publik;
              status aktivitas ditampilkan kasar tanpa waktu persis; berkas pribadi hanya dapat
              dibaca sesuai izin. Kendali per bagian di bawah langsung berlaku pada profil dan
              Daftar Anggota — Anda sendiri selalu melihat seluruh data Anda.
            </p>
            {prefUnavailable || !prefProfil ? (
              <Notice tone="danger" title="Kendali privasi belum dapat dimuat">
                Layanan preferensi sedang tidak tersedia. Muat ulang halaman setelah koneksi pulih —
                perubahan tidak disimpan sampai kendali tampil kembali.
              </Notice>
            ) : (
              <PrivasiProfilClient awal={prefProfil} />
            )}
          </section>

          <section id="sosial" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">08. Sosial</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Preferensi hubungan sosial (ikuti, favorit, pengikut).
              </p>
            </div>
            <PengaturanPesan bagian="sosial" />
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Ikuti, favorit profil, dan laporkan akun berjalan langsung dari Daftar Anggota dan
              halaman profil (data nyata, terpisah dari keanggotaan).
            </p>
            <div className="mt-3">
              <h3 className="mb-1.5 text-[12.5px] font-semibold text-ink">Kelola hubungan sosial</h3>
              <p className="mb-2 text-[11px] leading-relaxed text-muted">
                Hapus massal akun yang diikuti, favorit, dan komunitas yang diikuti. Setiap
                penghapusan tercatat pada Riwayat sosial.
              </p>
              {hubunganSosial ? (
                <KelolaSosialMassal hubungan={hubunganSosial} />
              ) : (
                <Notice tone="warning" title="Daftar hubungan sosial belum dapat dimuat">
                  Muat ulang halaman setelah koneksi pulih.
                </Notice>
              )}
            </div>
          </section>

          <section id="notifikasi" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">09. Notifikasi</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Pemberitahuan dalam aplikasi.
              </p>
            </div>
            <PengaturanPesan bagian="notifikasi" />
          </section>

          <section id="komunikasi" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">10. Komunikasi</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Preferensi email aktivitas — tersimpan per organisasi.
              </p>
            </div>
            <div className="rounded-sb-sm border border-line bg-white">
              <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <div className="text-[12.5px] font-semibold text-ink">Preferensi email aktivitas</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    Tugas baru, perubahan status, undangan agenda, serta pengingat H-1 dan hari H. Email tidak menggantikan informasi terbaru di portal.
                  </div>
                </div>
                <Mail size={14} className="mt-0.5 shrink-0 text-muted2" />
              </div>
              {unavailable ? (
                <p role="alert" className="px-4 py-4 text-[12px] text-muted">
                  Preferensi belum tersedia. Hubungi pengelola untuk memeriksa migrasi email.
                </p>
              ) : (
                <form action={saveActivityEmailPreference} className="space-y-4 p-4">
                  <label className="flex items-start gap-3 text-[12.5px] text-ink">
                    <input name="enabled" type="checkbox" defaultChecked={enabled} className="mt-0.5" />
                    <span>Terima email aktivitas untuk organisasi ini</span>
                  </label>
                  <fieldset className="space-y-3 border-t border-line pt-4">
                    <legend className="text-[11.5px] font-semibold text-ink">Jenis email yang saya terima</legend>
                    {(["assigned", "status", "agenda", "reminder"] as const).map((key) => (
                      <label key={key} className="flex items-center gap-3 text-[12px] text-ink2">
                        <input type="checkbox" name={key} defaultChecked={types[key]} />
                        <span>{{ assigned: "Tugas baru / alih penugasan", status: "Perubahan status", agenda: "Undangan agenda", reminder: "Pengingat tenggat / agenda" }[key]}</span>
                      </label>
                    ))}
                  </fieldset>
                  <button className="sb-btn sb-btn-primary">Simpan preferensi</button>
                </form>
              )}
              <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted2">
                <ShieldCheck size={11} className="mr-1 inline align-[-1px]" />
                Email keamanan dan aktivasi akun tidak dipengaruhi pilihan ini. Notifikasi dalam aplikasi tetap tersedia.
                {can(identity, "secretariat:meetings:write") ? " Penerima agenda dikelola melalui halaman Rapat & Undangan." : ""}
              </div>
            </div>
            <div className="mt-3">
              <div className="mb-2">
                <h3 className="text-[12.5px] font-semibold text-ink">Preferensi percakapan (Pesan)</h3>
                <p className="mt-0.5 text-[11px] text-muted">
                  Berlaku untuk seluruh percakapan pribadi dan grup di modul Pesan.
                </p>
              </div>
              <PengaturanPesan bagian="komunikasi" />
            </div>
          </section>

          <section id="sapu-bersih" className="scroll-mt-24">
            <div className="mb-2">
              <h2 className="text-[15px] font-semibold text-ink">11. Sapu bersih</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Kebersihan data pesan di sisi Anda — riwayat, langganan push lama, dan jejak sementara.
              </p>
            </div>
            <PengaturanPesan bagian="sapu" />
          </section>

          <div className="flex items-start gap-2 rounded-sb-sm border border-[var(--sb-info)]/25 bg-[var(--sb-info-bg)] px-3.5 py-3 text-[11.5px] leading-relaxed text-[var(--sb-info)]">
            <UserRound size={14} className="mt-0.5 shrink-0" />
            <p>
              Pengaturan privasi visibilitas, interaksi sosial, dan komunikasi komunitas menyusul
              pada tahap berikutnya sesuai Arsitektur Pengalaman Pengguna. Kontak (email/telepon)
              tidak pernah ditampilkan pada profil antar-anggota.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
