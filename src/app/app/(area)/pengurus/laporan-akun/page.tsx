import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getCurrentForumUser, peranBolehModerasi } from "@/lib/community-forum";
import { FormTindakLaporanAkun } from "@/components/laporan-akun-cards";

export const metadata: Metadata = { title: "Laporan Pengguna" };

const LABEL_ALASAN: Record<string, string> = {
  spam_penipuan: "Spam / penipuan",
  konten_tidak_pantas: "Konten tidak pantas",
  pemalsuan_identitas: "Pemalsuan identitas",
  pelecehan: "Pelecehan",
  lainnya: "Lainnya",
};

const LABEL_STATUS: Record<string, string> = {
  terbuka: "Terbuka",
  diproses: "Diproses",
  selesai: "Selesai",
};

interface LaporanRow {
  id: string;
  alasan: string;
  detail: string;
  status: string;
  dibuat_pada: string;
  pelapor: string;
  terlapor: string;
  terlapor_person_id: string | null;
}

/**
 * Laporan pengguna atas akun lain — menu administratif pengurus (moderasi).
 * Terpisah dari aktivitas sosial direktori; hanya pengguna berwenang yang dapat
 * membuka dan menindak laporan (aturan yang sama dengan moderasi forum).
 */
export default async function LaporanAkunPage() {
  const identity = await requireIdentity();
  const forumUser = await getCurrentForumUser();
  const bolehModerasi =
    can(identity, "member:community:moderate") || peranBolehModerasi(forumUser?.peran ?? null);

  if (!bolehModerasi) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-10 text-center sm:px-6">
        <ShieldAlert size={28} className="mx-auto text-muted" aria-hidden />
        <p className="mt-3 text-[15px] font-bold text-ink">Hanya pengurus yang dapat membuka laporan pengguna.</p>
        <Link href="/app/beranda" className="mt-4 inline-block text-[12px] font-semibold text-primary-700 underline">
          Kembali ke beranda
        </Link>
      </main>
    );
  }

  let rows: LaporanRow[] = [];
  try {
    const sql = getV9Sql();
    rows = rowsFromResult<LaporanRow>(await sql`
      SELECT
        laporan.id::text AS id,
        laporan.reason AS alasan,
        laporan.detail AS detail,
        laporan.status AS status,
        to_char(laporan.created_at, 'YYYY-MM-DD HH24:MI') AS dibuat_pada,
        COALESCE(p_pelapor.full_name, 'Pengguna') AS pelapor,
        COALESCE(p_terlapor.full_name, 'Pengguna') AS terlapor,
        p_terlapor.id::text AS terlapor_person_id
      FROM v9.community_account_reports AS laporan
      INNER JOIN v9.user_accounts AS a_pelapor ON a_pelapor.id = laporan.reporter_id
      LEFT JOIN v9.people AS p_pelapor ON p_pelapor.id = a_pelapor.person_id
      INNER JOIN v9.user_accounts AS a_terlapor ON a_terlapor.id = laporan.reported_id
      LEFT JOIN v9.people AS p_terlapor ON p_terlapor.id = a_terlapor.person_id
      ORDER BY (laporan.status = 'selesai') ASC, laporan.created_at DESC
      LIMIT 100
    `);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[laporan-akun] Source unavailable", errorType);
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Pengurus</p>
        <h1 className="mt-1 text-[22px] font-bold text-ink">Laporan Pengguna</h1>
        <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-muted">
          Laporan akun yang dikirim pengguna dari profil publik. Tinjau laporan terbuka, proses yang
          sedang ditangani, dan tandai selesai bila sudah ditindaklanjuti.
        </p>
      </header>

      <section className="mt-5 space-y-3">
        {!rows.length ? (
          <p className="rounded-2xl border border-line bg-white px-5 py-10 text-center text-[12.5px] text-muted">
            Belum ada laporan pengguna.
          </p>
        ) : (
          rows.map((row) => (
            <article key={row.id} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[13px] font-bold text-ink">
                    {LABEL_ALASAN[row.alasan] ?? row.alasan}
                    <span className={`ml-2 rounded-full border px-2 py-[1px] text-[10px] font-semibold ${
                      row.status === "selesai"
                        ? "border-line text-muted"
                        : row.status === "diproses"
                          ? "border-[var(--sb-gold)] text-[var(--sb-gold-ink,#8a6d1a)]"
                          : "border-[var(--sb-danger,#c0392b)] text-[var(--sb-danger,#c0392b)]"
                    }`}>
                      {LABEL_STATUS[row.status] ?? row.status}
                    </span>
                  </p>
                  <p className="mt-1 text-[11.5px] text-muted">
                    Dilaporkan oleh <span className="font-semibold text-ink2">{row.pelapor}</span>
                    {" → "}
                    {row.terlapor_person_id ? (
                      <Link href={`/app/anggota/profil/${row.terlapor_person_id}`} className="font-semibold text-primary-700 underline">
                        {row.terlapor}
                      </Link>
                    ) : (
                      <span className="font-semibold text-ink2">{row.terlapor}</span>
                    )}
                    {" · "}
                    {row.dibuat_pada} WIB
                  </p>
                  {row.detail ? (
                    <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-ink2">{row.detail}</p>
                  ) : null}
                </div>
                {row.status !== "selesai" ? <FormTindakLaporanAkun laporanId={row.id} /> : null}
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
