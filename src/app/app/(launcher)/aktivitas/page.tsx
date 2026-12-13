import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, ListChecks, MessageSquare } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { loadMemberAreaData } from "@/lib/member-area";
import { hitungBelumBaca } from "@/lib/pesan";
import { Badge, Card, CardHeader, PageHeader, EmptyInline, Notice } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Aktivitas" };

const FILTERS = [
  ["semua", "Semua"],
  ["aktif", "Aktif"],
  ["terlambat", "Terlambat"],
  ["selesai", "Selesai"],
] as const;

const STATUS_TASK: Record<string, string> = {
  belum: "Belum dimulai",
  proses: "Sedang dikerjakan",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

/**
 * Pusat Aktivitas — mengikuti tab Aktivitas pada aplikasi Android: pantau
 * pesan, tugas, dan tindak lanjut di satu tempat. Catatan interaksi sosial
 * (kabar, diskusi, komentar, apresiasi, hubungan sosial) berada di Riwayat.
 */
export default async function AktivitasPage({
  searchParams,
}: {
  searchParams: Promise<{ tugas?: string }>;
}) {
  const { tugas: tugasRaw } = await searchParams;
  const tugas = FILTERS.some(([key]) => key === tugasRaw) ? tugasRaw! : "semua";

  const identity = await requireIdentity();

  let area: Awaited<ReturnType<typeof loadMemberAreaData>> | null = null;
  let unread: Awaited<ReturnType<typeof hitungBelumBaca>> | null = null;
  let gagal = false;
  try {
    area = await loadMemberAreaData(identity);
  } catch (reason) {
    gagal = true;
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[pusat-aktivitas] Member area unavailable", errorType);
  }
  try {
    unread = await hitungBelumBaca(identity.userId);
  } catch (reason) {
    gagal = true;
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[pusat-aktivitas] Pesan unread unavailable", errorType);
  }

  const semuaTugas = area?.tasks ?? [];
  const tugasAktif = semuaTugas.filter((item) => item.status !== "selesai" && item.status !== "dibatalkan");
  const daftarTugas = semuaTugas.filter((item) => {
    if (tugas === "aktif") return item.status !== "selesai" && item.status !== "dibatalkan";
    if (tugas === "terlambat") return item.isOverdue;
    if (tugas === "selesai") return item.status === "selesai";
    return true;
  });
  const pelatihan = area?.trainings ?? [];
  const totalBelumBaca = unread ? unread.pesan + unread.permintaan : 0;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Pusat aktivitas"
        title="Aktivitas"
        description="Pantau pesan, tugas, dan tindak lanjut Anda di satu tempat."
      />

      {gagal ? (
        <div className="mb-4">
          <Notice tone="warning" title="Sebagian data belum dapat dimuat">
            Muat ulang halaman setelah layanan pulih. Halaman tidak menampilkan catatan contoh.
          </Notice>
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Link href="/app/pesan" className="rounded-2xl border border-line bg-white px-3 py-3 transition hover:border-primary-300 sm:px-4">
          <p className="text-[10.5px] text-muted">Pesan baru</p>
          <p className="mt-0.5 font-display text-xl font-semibold text-ink">{unread ? unread.pesan : "—"}</p>
        </Link>
        <Link href="/app/pesan" className="rounded-2xl border border-line bg-white px-3 py-3 transition hover:border-primary-300 sm:px-4">
          <p className="text-[10.5px] text-muted">Permintaan</p>
          <p className="mt-0.5 font-display text-xl font-semibold text-ink">{unread ? unread.permintaan : "—"}</p>
        </Link>
        <Link href="/app/anggota/tugas" className="rounded-2xl border border-line bg-white px-3 py-3 transition hover:border-primary-300 sm:px-4">
          <p className="text-[10.5px] text-muted">Tugas aktif</p>
          <p className="mt-0.5 font-display text-xl font-semibold text-ink">{tugasAktif.length}</p>
        </Link>
      </div>

      <Link
        href="/app/pesan"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:border-primary-300 hover:bg-paper"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
          <Inbox size={17} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold text-ink">Kotak pesan</span>
          <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
            {totalBelumBaca > 0 ? `${totalBelumBaca} pembaruan belum dibaca` : "Buka percakapan dan permintaan pesan"}
          </span>
        </span>
        <MessageSquare size={15} className="shrink-0 text-muted2" aria-hidden />
      </Link>

      <section className="mt-5">
        <Card>
          <CardHeader
            title="Tugas saya"
            subtitle="Tindak lanjut yang ditugaskan kepada Anda."
            action={<Link href="/app/anggota/tugas" className="text-[11px] font-semibold text-primary-700 hover:underline">Semua tugas</Link>}
          />
          <div className="flex flex-wrap gap-1.5 px-4 pt-3" role="navigation" aria-label="Saring tugas">
            {FILTERS.map(([key, label]) => (
              <Link
                key={key}
                href={key === "semua" ? "/app/aktivitas" : `/app/aktivitas?tugas=${key}`}
                aria-current={tugas === key}
                className={`min-h-[34px] rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold transition ${
                  tugas === key
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-line bg-white text-ink2 hover:border-primary-300"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
          {daftarTugas.length ? (
            <ul className="divide-y divide-line">
              {daftarTugas.map((task) => (
                <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink">{task.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {task.referenceNo}
                      {task.dueDate ? ` · tenggat ${formatDateID(task.dueDate)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {task.isOverdue && task.status !== "selesai" && task.status !== "dibatalkan" ? (
                      <Badge tone="danger">Terlambat</Badge>
                    ) : null}
                    <Badge tone={task.status === "selesai" ? "success" : task.status === "dibatalkan" ? "neutral" : "warning"}>
                      {STATUS_TASK[task.status] ?? task.status}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-4">
              <EmptyInline>
                {tugas === "semua"
                  ? "Belum ada tugas yang tercatat untuk Anda."
                  : "Tidak ada tugas untuk saringan ini."}
              </EmptyInline>
            </div>
          )}
        </Card>
      </section>

      <section className="mt-5">
        <Card>
          <CardHeader
            title="Pelatihan mendatang"
            subtitle="Program yang relevan untuk Anda."
            action={<Link href="/app/agenda" className="text-[11px] font-semibold text-primary-700 hover:underline">Lihat agenda</Link>}
          />
          {pelatihan.length ? (
            <ul className="divide-y divide-line">
              {pelatihan.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {formatDateID(item.date, "short")}
                      {item.startTime ? ` · ${item.startTime} WIB` : ""}
                      {item.location ? ` · ${item.location}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={item.status === "registration_open" ? "success" : "neutral"}>
                      {item.status === "registration_open" ? "Dibuka" : "Terjadwal"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-4">
              <EmptyInline>Belum ada pelatihan mendatang yang tersedia.</EmptyInline>
            </div>
          )}
          <div className="border-t border-line px-4 py-2.5 text-[10.5px] leading-relaxed text-muted2">
            Pendaftaran pelatihan dan rekap presensi tersedia di{" "}
            <Link href="/app/agenda" className="font-semibold text-primary-700 underline">Agenda</Link>.
            Catatan interaksi sosial (kabar, diskusi, komentar, apresiasi) berada di{" "}
            <Link href="/app/riwayat" className="font-semibold text-primary-700 underline">Riwayat</Link>.
          </div>
        </Card>
      </section>

      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
        <ListChecks size={13} aria-hidden />
        Tugas dan pelatihan di atas berasal dari transaksi organisasi yang sah.
      </p>
    </div>
  );
}
