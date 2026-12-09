import type { Metadata } from "next";
import Link from "next/link";

import { requireIdentity } from "@/lib/session";
import {
  loadMemberProfileView,
  type MemberProfileEducation,
  type MemberProfileExperience,
} from "@/lib/member-profile-view";
import { loadKomunitasDiikuti, cekFavoritProfil } from "@/lib/direktori-anggota";
import { ProfilAksiSosial } from "@/components/profil-aksi-sosial";

export const metadata: Metadata = { title: "Profil anggota" };

function formatDate(value: string | null): string {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!year || !month || !day) return value;
  return `${Number(day)} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][Number(month) - 1]} ${year}`;
}

function EducationLine({ item }: { item: MemberProfileEducation }) {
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

function ExperienceLine({ item }: { item: MemberProfileExperience }) {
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

/**
 * Halaman profil publik antar-anggota (baca-saja). Setiap anggota yang masuk
 * dapat melihat profil anggota lain — identitas dan bagian "Tentang" — tanpa
 * kontak (email/telepon) yang hanya tersedia bagi pemilik dan Sekretariat.
 */
export default async function ProfilAnggotaViewPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const identity = await requireIdentity();
  const { personId } = await params;

  let view = null;
  let komunitasDiikuti: string[] = [];
  let favoritSaya = false;
  try {
    view = await loadMemberProfileView(identity.organizationId, personId);
    if (view?.accountUserId) {
      [komunitasDiikuti, favoritSaya] = await Promise.all([
        loadKomunitasDiikuti(view.accountUserId),
        cekFavoritProfil(identity.userId, view.accountUserId),
      ]);
    }
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-profile-view] Source unavailable", errorType);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <nav className="flex items-center justify-between gap-3">
        <Link
          href="/app/anggota/direktori"
          className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-ink transition hover:border-primary-500 hover:text-primary-700"
        >
          ← Direktori anggota
        </Link>
        {view && view.accountUserId === identity.userId ? (
          <Link
            href="/app/anggota/profil"
            className="rounded-lg bg-primary-700 px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-primary-800"
          >
            Edit profil saya
          </Link>
        ) : null}
      </nav>

      {!view ? (
        <section className="mt-6 rounded-2xl border border-line bg-white p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">Profil tidak ditemukan</p>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">
            Anggota ini tidak ditemukan atau bukan bagian dari organisasi Anda.
            Buka Direktori anggota untuk menjelajahi profil lainnya.
          </p>
        </section>
      ) : (
        <>
          {view.accountUserId === identity.userId ? (
            <p className="mt-4 rounded-xl border border-primary-200 bg-primary-50 px-3.5 py-2.5 text-[11.5px] text-primary-800">
              Ini profil Anda sebagaimana dilihat oleh sesama anggota.
            </p>
          ) : null}

          <section className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
            <div className="relative h-36 bg-primary-950 sm:h-44">
              {view.bannerAssetId ? (
                <img
                  src={`/api/files/${view.bannerAssetId}?disposition=inline`}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/15" />
            </div>
            <div className="px-4 pb-4 sm:px-6">
              <div className="-mt-12 flex items-end gap-4">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border-4 border-white bg-primary-50">
                  {view.avatarAssetId ? (
                    <img
                      src={`/api/files/${view.avatarAssetId}?disposition=inline`}
                      alt={`Foto profil ${view.preferredName || view.legalName}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[20px] font-bold text-primary-700">
                      {(view.preferredName || view.legalName).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0 pb-1">
                  <h1 className="truncate text-[20px] font-bold text-ink sm:text-[22px]">
                    {view.preferredName || view.legalName}
                  </h1>
                  {view.preferredName ? (
                    <p className="truncate text-[12px] text-muted">{view.legalName}</p>
                  ) : null}
                </div>
              </div>
              <dl className="mt-3 flex flex-wrap gap-2">
                {view.memberNumber ? (
                  <div className="rounded-full border border-line px-3 py-1 text-[11px] text-muted">
                    No ID anggota <span className="font-semibold text-ink">{view.memberNumber}</span>
                  </div>
                ) : null}
                {view.joinedOn ? (
                  <div className="rounded-full border border-line px-3 py-1 text-[11px] text-muted">
                    Bergabung <span className="font-semibold text-ink">{formatDate(view.joinedOn)}</span>
                  </div>
                ) : null}
                {view.village ? (
                  <div className="rounded-full border border-line px-3 py-1 text-[11px] text-muted">
                    Domisili <span className="font-semibold text-ink">{view.village}</span>
                  </div>
                ) : null}
              </dl>
            </div>
          </section>

          {view.accountUserId && view.accountUserId !== identity.userId ? (
            <ProfilAksiSosial
              target={{
                userId: view.accountUserId,
                nama: view.preferredName || view.legalName,
                favoritSaya,
              }}
            />
          ) : null}

          <section className="mt-4 rounded-2xl border border-line bg-white p-4 sm:p-6">
            <h2 className="text-[15px] font-bold text-ink">Tentang</h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              {view.summary || "Anggota ini belum mengisi ringkasan diri."}
            </p>

            <h3 className="mt-5 text-[12px] font-bold uppercase tracking-[0.18em] text-muted">
              Pendidikan
            </h3>
            {view.educations.length ? (
              <ul className="mt-2 space-y-2">
                {view.educations.map((item) => (
                  <EducationLine key={item.id} item={item} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted">Belum ada data pendidikan.</p>
            )}

            <h3 className="mt-5 text-[12px] font-bold uppercase tracking-[0.18em] text-muted">
              Pengalaman
            </h3>
            {view.experiences.length ? (
              <ul className="mt-2 space-y-2">
                {view.experiences.map((item) => (
                  <ExperienceLine key={item.id} item={item} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted">Belum ada data pengalaman.</p>
            )}

            <h3 className="mt-5 text-[12px] font-bold uppercase tracking-[0.18em] text-muted">
              Keterampilan
            </h3>
            {view.skills.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {view.skills.map((skill) => (
                  <li key={skill} className="rounded-full border border-line px-3 py-1 text-[11px] text-ink">
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted">Belum ada data keterampilan.</p>
            )}

            <h3 className="mt-5 text-[12px] font-bold uppercase tracking-[0.18em] text-muted">
              Komunitas diikuti
            </h3>
            {komunitasDiikuti.length ? (
              <ul className="mt-2 flex flex-wrap gap-2">
                {komunitasDiikuti.map((nama) => (
                  <li key={nama} className="rounded-full border border-line px-3 py-1 text-[11px] text-ink">
                    {nama}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[12px] text-muted">Belum mengikuti komunitas.</p>
            )}
          </section>

          <p className="mt-4 rounded-xl border border-line bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-muted">
            Kontak dan data akun tidak ditampilkan pada profil antar-anggota.
            Untuk keperluan resmi, hubungi Sekretariat organisasi.
          </p>
        </>
      )}
    </main>
  );
}
