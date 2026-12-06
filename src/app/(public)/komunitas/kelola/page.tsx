import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Megaphone, CalendarDays, Users, Trash2 } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui";
import {
  getCurrentForumUser, getAnggotaUntukKelola, getPengumumanUntukKelola, getAgendaUntukKelola,
} from "@/lib/community-forum";
import {
  simpanPengumuman, hapusPengumuman, simpanAgenda, hapusAgenda, ubahPeranAnggota,
} from "@/app/actions/komunitas-kelola";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola Komunitas",
  robots: { index: false, follow: false },
};

/**
 * Panel dasar pengelolaan komunitas (docs/ARSITEKTUR-KOMUNITAS.md §7):
 * pengumuman resmi, agenda kegiatan, dan keanggotaan/peran.
 * Hanya Moderator & Pengelola Komunitas — diperiksa ulang di setiap aksi.
 */
export default async function KelolaKomunitasPage({
  searchParams,
}: {
  searchParams: Promise<{ sukses?: string; galat?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentForumUser();
  if (!user) {
    redirect("/masuk");
  }
  if (user.peran !== "pengelola" && user.peran !== "moderator") {
    redirect("/komunitas");
  }

  const [anggota, pengumuman, agenda] = await Promise.all([
    getAnggotaUntukKelola(),
    getPengumumanUntukKelola(),
    getAgendaUntukKelola(),
  ]);

  return (
    <div className="sb-shell py-10">
      <Link href="/komunitas" className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Kembali ke Komunitas
      </Link>
      <h1 className="mt-4 font-display text-[26px] font-extrabold text-ink">Kelola Komunitas</h1>
      <p className="mt-1.5 max-w-[620px] text-[13px] text-muted">
        Anda mengelola sebagai <b className="text-ink">{user.peran}</b>. Di sini Anda mengatur
        pengumuman resmi, agenda kegiatan, dan keanggotaan komunitas. Percakapan
        sehari-hari dikelola lewat moderasi di <Link href="/forum" className="font-bold text-primary-700 hover:underline">Forum</Link>.
      </p>

      {params.sukses ? (
        <p role="status" className="mt-4 rounded-xl border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--sb-success)]">
          Tersimpan.
        </p>
      ) : null}
      {params.galat ? (
        <p role="status" className="mt-4 rounded-xl border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--sb-danger)]">
          Data belum lengkap — periksa kembali isian Anda.
        </p>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {/* Pengumuman */}
        <section aria-labelledby="kelola-pengumuman">
          <SectionTitle>Pengumuman Resmi</SectionTitle>
          <Card className="p-5">
            <form action={simpanPengumuman} className="space-y-3">
              <div>
                <label htmlFor="judul" className="mb-1.5 block text-[12px] font-bold text-ink">Judul pengumuman</label>
                <input id="judul" name="judul" required minLength={4} maxLength={160}
                  className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] text-ink focus:border-primary-600 focus:outline-none" />
              </div>
              <div>
                <label htmlFor="isi" className="mb-1.5 block text-[12px] font-bold text-ink">Isi pengumuman</label>
                <textarea id="isi" name="isi" required minLength={4} maxLength={8000} rows={4}
                  className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink focus:border-primary-600 focus:outline-none" />
              </div>
              <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-[var(--sb-primary-800)]">
                <Megaphone className="h-3.5 w-3.5" aria-hidden /> Terbitkan Pengumuman
              </button>
            </form>
          </Card>
          {pengumuman.length > 0 ? (
            <div className="mt-3 space-y-2">
              {pengumuman.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl border border-[var(--sb-border)] bg-white px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">{p.judul}</p>
                    <p className="text-[10.5px] text-muted">{p.waktu}</p>
                  </div>
                  <form action={hapusPengumuman}>
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" aria-label={`Hapus ${p.judul}`} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--sb-danger)] hover:bg-[var(--sb-danger-bg)]">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </form>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Agenda */}
        <section aria-labelledby="kelola-agenda">
          <SectionTitle>Agenda Kegiatan</SectionTitle>
          <Card className="p-5">
            <form action={simpanAgenda} className="space-y-3">
              <div>
                <label htmlFor="judul-agenda" className="mb-1.5 block text-[12px] font-bold text-ink">Judul kegiatan</label>
                <input id="judul-agenda" name="judul" required minLength={4} maxLength={160}
                  className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] text-ink focus:border-primary-600 focus:outline-none" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="mulai" className="mb-1.5 block text-[12px] font-bold text-ink">Mulai</label>
                  <input id="mulai" name="mulai" type="datetime-local" required
                    className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] text-ink focus:border-primary-600 focus:outline-none" />
                </div>
                <div>
                  <label htmlFor="selesai" className="mb-1.5 block text-[12px] font-bold text-ink">Selesai (opsional)</label>
                  <input id="selesai" name="selesai" type="datetime-local"
                    className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] text-ink focus:border-primary-600 focus:outline-none" />
                </div>
              </div>
              <div>
                <label htmlFor="lokasi" className="mb-1.5 block text-[12px] font-bold text-ink">Lokasi (opsional)</label>
                <input id="lokasi" name="lokasi" maxLength={200}
                  className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] text-ink focus:border-primary-600 focus:outline-none" />
              </div>
              <div>
                <label htmlFor="deskripsi" className="mb-1.5 block text-[12px] font-bold text-ink">Deskripsi (opsional)</label>
                <textarea id="deskripsi" name="deskripsi" maxLength={4000} rows={3}
                  className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink focus:border-primary-600 focus:outline-none" />
              </div>
              <button type="submit" className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-[var(--sb-primary-800)]">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Simpan Agenda
              </button>
            </form>
          </Card>
          {agenda.length > 0 ? (
            <div className="mt-3 space-y-2">
              {agenda.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-xl border border-[var(--sb-border)] bg-white px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">{a.judul}</p>
                    <p className="text-[10.5px] text-muted">{a.waktu}</p>
                  </div>
                  <form action={hapusAgenda}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" aria-label={`Hapus ${a.judul}`} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--sb-danger)] hover:bg-[var(--sb-danger-bg)]">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </form>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      </div>

      {/* Keanggotaan */}
      <section aria-labelledby="kelola-anggota" className="mt-10">
        <SectionTitle>Keanggotaan Komunitas</SectionTitle>
        <div className="overflow-hidden rounded-2xl border border-[var(--sb-border)] bg-white">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[var(--sb-border)] bg-[var(--sb-surface-2)] text-[11px] uppercase tracking-[0.08em] text-muted">
                <th className="px-4 py-2.5 font-bold">Nama</th>
                <th className="px-4 py-2.5 font-bold">Bergabung</th>
                <th className="px-4 py-2.5 font-bold">Peran</th>
                <th className="px-4 py-2.5 font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sb-border)]">
              {anggota.map((a) => (
                <tr key={a.userId}>
                  <td className="px-4 py-2.5 font-semibold text-ink">{a.nama}</td>
                  <td className="px-4 py-2.5 text-muted">{a.bergabung}</td>
                  <td className="px-4 py-2.5">
                    <form action={ubahPeranAnggota} className="flex items-center gap-2">
                      <input type="hidden" name="user_id" value={a.userId} />
                      <select name="peran" defaultValue={a.peran}
                        className="rounded-lg border border-[var(--sb-border-strong)] bg-white px-2.5 py-1.5 text-[12px] text-ink focus:border-primary-600 focus:outline-none">
                        <option value="anggota">Anggota</option>
                        <option value="moderator">Moderator</option>
                        <option value="pengelola">Pengelola</option>
                      </select>
                      <button type="submit" className="rounded-full bg-primary-50 px-3.5 py-1.5 text-[11.5px] font-bold text-primary-800 hover:bg-primary-100">
                        Simpan
                      </button>
                    </form>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                      <Users className="h-3.5 w-3.5" aria-hidden /> sumber: {a.sumber}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
