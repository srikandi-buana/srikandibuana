import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert, Flag } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, SectionTitle, StatCard } from "@/components/ui";
import {
  getCurrentForumUser, getForumLaporanData, peranBolehModerasi,
} from "@/lib/community-forum";
import { getIdentity, can } from "@/lib/session";
import { ForumTindakLaporanForm } from "@/components/forum-aksi";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Antrean Moderasi",
  description: "Antrean moderasi forum — tindak lanjut laporan konten dari anggota.",
};

/**
 * Antrean moderasi forum tunggal (docs/ARSITEKTUR-KOMUNITAS.md §7).
 * Hanya pengurus (izin member:community:moderate atau peran komunitas
 * moderator/pengelola) yang boleh mengakses.
 */

const STATUS_LAPORAN: Record<string, string> = {
  terbuka: "Terbuka",
  diproses: "Diproses",
  selesai: "Selesai",
};

export default async function ForumLaporanPage() {
  const user = await getCurrentForumUser();
  const identity = await getIdentity();
  const boleh =
    (identity && can(identity, "member:community:moderate")) ||
    peranBolehModerasi(user?.peran ?? null) ||
    false;
  if (!user || !boleh) {
    redirect("/forum");
  }

  const data = await getForumLaporanData();

  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Moderasi"
        title="Antrean moderasi"
        description="Tindak lanjut laporan konten dari anggota. Pelapor dan penulis konten tidak dapat menangani laporan atas kontennya sendiri."
        actions={
          <Link href="/forum" className="sb-btn sb-btn-outline">
            <ShieldAlert size={14} aria-hidden /> Kembali ke Forum
          </Link>
        }
      />

      <SectionTitle>Laporan dalam angka</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Laporan terbuka" value={data.terbuka} tone="warning" icon={<Flag size={17} aria-hidden />} />
        <StatCard label="Seluruh laporan" value={data.total} tone="info" icon={<ShieldAlert size={17} aria-hidden />} />
        <StatCard label="Sisa antrean" value={data.terbuka} tone="accent" icon={<Flag size={17} aria-hidden />} />
      </div>

      <SectionTitle>Daftar laporan</SectionTitle>
      {data.laporan.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Flag size={24} />}
            title="Belum ada laporan"
            body="Laporan konten dari anggota akan tampil di sini untuk ditindaklanjuti."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.laporan.map((l) => (
            <Card key={l.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                    <Badge>{l.sasaran === "topik" ? "Topik" : "Balasan"}</Badge>
                    <Badge>{l.alasan}</Badge>
                    <Badge>{STATUS_LAPORAN[l.status] ?? l.status}</Badge>
                    <span aria-hidden>·</span> {l.waktu}
                  </p>
                  <h3 className="mt-1.5 text-[14px] font-bold leading-snug text-ink">
                    <Link
                      href={`/forum/topik/${l.slugTopik}`}
                      className="hover:text-primary-700 hover:underline"
                    >
                      {l.judulTopik}
                    </Link>
                  </h3>
                  <p className="mt-1 text-[12px] text-muted">
                    Penulis: <b className="text-ink">{l.penulis}</b> · Pelapor: <b className="text-ink">{l.pelapor}</b>
                  </p>
                  <p className="mt-2 rounded-xl border border-[var(--sb-border)] bg-[var(--sb-surface-2)] px-3 py-2 text-[12px] leading-relaxed text-[var(--sb-ink-2)]">
                    {l.cuplikan}
                  </p>
                  {l.detail ? (
                    <p className="mt-1.5 text-[11.5px] text-muted">
                      <b>Keterangan pelapor:</b> {l.detail}
                    </p>
                  ) : null}
                </div>
                {l.status !== "selesai" ? (
                  <div className="shrink-0">
                    <ForumTindakLaporanForm laporanId={l.id} />
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
