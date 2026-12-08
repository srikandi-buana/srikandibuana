import type { Metadata } from "next";
import Link from "next/link";

import { requireIdentity } from "@/lib/session";
import { loadMemberDirectory } from "@/lib/member-profile-view";

export const metadata: Metadata = { title: "Direktori anggota" };

/**
 * Direktori anggota: menjelajahi profil publik sesama anggota (gaya
 * Facebook). Setiap kartu menautkan ke halaman profil baca-saja orang
 * tersebut — lengkap dengan bagian "Tentang", foto profil, dan banner.
 */
export default async function DirektoriAnggotaPage() {
  const identity = await requireIdentity("member:self");

  let entries: Awaited<ReturnType<typeof loadMemberDirectory>> = [];
  let loadError = false;
  try {
    entries = await loadMemberDirectory(identity.organizationId);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[member-directory] Source unavailable", errorType);
    loadError = true;
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-[22px] font-bold text-ink">Direktori anggota</h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          Seluruh anggota dapat melihat profil sesama anggota — identitas dan
          bagian "Tentang" — sebagaimana profil Facebook. Kontak tidak
          ditampilkan; untuk keperluan resmi, hubungi Sekretariat.
        </p>
      </header>

      {loadError ? (
        <section className="mt-6 rounded-2xl border border-line bg-white p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">Data anggota belum dapat dimuat</p>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">
            Server sedang tidak dapat dihubungi. Muat ulang halaman beberapa
            saat lagi.
          </p>
        </section>
      ) : entries.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-line bg-white p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">Belum ada anggota terdaftar</p>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">
            Anggota yang telah terverifikasi akan tampil di direktori ini.
          </p>
        </section>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {entries.map((entry) => (
            <li key={entry.personId}>
              <Link
                href={`/app/anggota/profil/${entry.personId}`}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 transition hover:border-primary-500"
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-line bg-primary-50">
                  {entry.avatarAssetId ? (
                    <img
                      src={`/api/files/${entry.avatarAssetId}?disposition=inline`}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[15px] font-bold text-primary-700">
                      {(entry.preferredName || entry.legalName).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink group-hover:text-primary-700">
                    {entry.preferredName || entry.legalName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {entry.memberNumber ? `No ID ${entry.memberNumber}` : "Anggota"}
                    {entry.village ? ` · ${entry.village}` : ""}
                  </p>
                </div>
                <span aria-hidden="true" className="ml-auto text-[12px] text-muted group-hover:text-primary-700">
                  ↗
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
