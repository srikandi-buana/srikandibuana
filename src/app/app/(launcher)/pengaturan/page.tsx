import type { Metadata } from "next";
import Link from "next/link";
import { Mail, ShieldCheck } from "lucide-react";
import { requireIdentity, can } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { saveActivityEmailPreference } from "@/app/actions/activity-email";
import { AccountSecurityCard } from "@/components/account-security-card";

export const metadata: Metadata = { title: "Pengaturan Pengguna" };

/**
 * Pengaturan pengguna — terpisah dari halaman Profil: keamanan akun
 * (kata sandi) dan preferensi email aktivitas. Tautan dari email aktivitas
 * (/app/preferensi-email) diarahkan ke halaman ini.
 */
export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const identity = await requireIdentity();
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
        <h1 className="font-display text-[24px] font-semibold leading-tight text-ink sm:text-[27px]">Pengaturan pengguna</h1>
        <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
          Kata sandi, keamanan akun, dan preferensi email aktivitas Anda. Data pribadi dan identitas resmi dikelola di halaman{" "}
          <Link href="/app/profil" className="font-semibold text-primary-700 underline">Profil Saya</Link>.
        </p>
      </header>

      {result === "saved" ? (
        <p role="status" className="mb-4 rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-4 py-3 text-[12px] text-[var(--sb-success)]">
          Preferensi email tersimpan. Perubahan berlaku mulai email berikutnya.
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section id="keamanan" className="scroll-mt-24">
          <AccountSecurityCard />
        </section>

        <section id="preferensi-email" className="scroll-mt-24">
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
        </section>
      </div>
    </main>
  );
}
