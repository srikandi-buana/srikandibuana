import type { Metadata } from "next";
import Link from "next/link";
import { Users, ShieldCheck, HeartHandshake, CircleCheck } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { WorkspaceHero, HeroStat } from "@/components/workspace-hero";
import { WorkspaceTabs, type WorkspaceTabItem } from "@/components/workspace-tabs";
import { DirektoriGrid } from "@/components/direktori-anggota-cards";
import { DirektoriControls, type DirektoriFilterState } from "@/components/direktori-filter";
import {
  loadDirektoriAnggota, loadStatistikDirektori, loadOpsiWilayah,
  type DirektoriItem, type StatistikDirektori, type OpsiWilayah,
} from "@/lib/direktori-anggota";

export const metadata: Metadata = { title: "Daftar Anggota" };

const TAB_ITEMS: { key: string; label: string; tab: string }[] = [
  { key: "semua", label: "Daftar Anggota", tab: "semua" },
  { key: "resmi", label: "Anggota Resmi", tab: "resmi" },
  { key: "peserta", label: "Peserta Komunitas", tab: "peserta" },
  { key: "pengurus", label: "Pengurus Organisasi", tab: "pengurus" },
  { key: "mengikuti", label: "Mengikuti", tab: "mengikuti" },
  { key: "pengikut", label: "Pengikut", tab: "pengikut" },
  { key: "favorit", label: "Favorit", tab: "favorit" },
];

const URUTAN_VALID = new Set(["relevansi", "nama", "terbaru", "aktivitas"]);

/**
 * Daftar Anggota — direktori terpusat pengguna Srikandi Buana (keputusan
 * pengguna 2026-12-09). Satu identitas akun: "Anggota resmi" (keanggotaan
 * terverifikasi) dan "Peserta komunitas" dibedakan lewat status & relasi —
 * bukan akun terpisah. Follow pengguna terpisah dari Bergabung. Data pribadi
 * (telepon, email) tidak tampil. Angka statistik = data riil.
 *
 * Desain filter (2026-12-30): wilayah = provinsi (bukan per-desa), Data Minat
 * & Keterampilan = multi-pilih kategori ganda, pencarian + tampilan
 * kumpulan/daftar + urutan relevansi.
 */
export default async function DaftarAnggotaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const identity = await requireIdentity();
  const params = await searchParams;
  const satu = (value: string | string[] | undefined): string =>
    (Array.isArray(value) ? value[0] : value ?? "").slice(0, 80);
  const banyak = (value: string | string[] | undefined): string[] =>
    (Array.isArray(value) ? value : value ? [value] : [])
      .map((v) => v.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10);

  const tab = satu(params.tab) || "semua";
  const urutan = URUTAN_VALID.has(satu(params.urutan)) ? satu(params.urutan) : "relevansi";
  const tampilan: "grid" | "list" = satu(params.tampilan) === "list" ? "list" : "grid";
  const filter = {
    q: satu(params.q),
    tab,
    wilayah: satu(params.wilayah),
    minat: banyak(params.minat),
    keterampilan: banyak(params.keterampilan),
    urutan,
  };

  let items: DirektoriItem[] = [];
  let statistik: StatistikDirektori | null = null;
  let opsiWilayah: OpsiWilayah | null = null;
  try {
    [items, statistik, opsiWilayah] = await Promise.all([
      loadDirektoriAnggota(identity.userId, filter),
      loadStatistikDirektori(),
      loadOpsiWilayah(),
    ]);
  } catch (reason) {
    const errorType =
      reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
        ? reason.name
        : "UnknownError";
    console.warn("[daftar-anggota] Source unavailable", errorType);
  }

  const tabs: WorkspaceTabItem[] = TAB_ITEMS.map((item) => ({
    key: item.key,
    label: item.label,
    href: item.tab === "semua" ? "/app/daftar-anggota" : `/app/daftar-anggota?tab=${item.tab}`,
    active: tab === item.tab,
  }));

  const nilai: DirektoriFilterState = { ...filter, tampilan };

  return (
    <div className="pb-10">
      <WorkspaceHero
        image="/images/komunitas.jpg"
        eyebrow="Srikandi Buana"
        title="Daftar Anggota Srikandi Buana"
        description="Direktori terpusat pengguna — temukan, kenali, dan terhubung dengan anggota resmi maupun peserta komunitas."
        chips={(statistik
          ? [
              { label: "Total pengguna", value: statistik.totalPengguna },
              { label: "Anggota resmi", value: statistik.anggotaResmi },
              { label: "Peserta komunitas", value: statistik.pesertaKomunitas },
              { label: "Aktif 30 hari", value: statistik.aktif30Hari },
            ]
          : []
        ).map((chip) => (
          <HeroStat key={chip.label} label={chip.label} value={chip.value} icon={<Users size={13} aria-hidden />} />
        ))}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <WorkspaceTabs items={tabs} ariaLabel="Saring daftar anggota" />

          <DirektoriControls
            nilai={nilai}
            opsi={{
              provinsi: opsiWilayah?.provinsi ?? [],
              minat: opsiWilayah?.minat ?? [],
              keterampilan: opsiWilayah?.keterampilan ?? [],
            }}
            jumlah={items.length}
          />

          <DirektoriGrid items={items} tampilan={tampilan} />
        </div>

        <div className="space-y-4">
          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <ShieldCheck size={15} className="text-primary-700" aria-hidden /> Status keanggotaan
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              <span className="font-semibold text-ink2">Anggota resmi</span> diaktifkan otomatis setelah
              verifikasi email — nomor anggota (KWT-YYYY-NNNN) terbit sendiri, tanpa persetujuan
              perorangan.{" "}
              <span className="font-semibold text-ink2">Peserta komunitas</span> adalah pengguna terdaftar
              yang dapat berinteraksi di komunitas — keduanya satu akun yang sama, berbeda status. Jalur
              Mitra &amp; Pemangku Kepentingan terpisah.
            </p>
            <Link href="/app/profil" className="sb-btn sb-btn-outline mt-3 !h-9 w-full text-[11.5px]">
              <HeartHandshake size={13} aria-hidden /> Lihat status keanggotaan saya
            </Link>
          </section>

          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <Users size={15} className="text-primary-700" aria-hidden /> Ikuti &amp; diikuti
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Tombol <span className="font-semibold text-ink2">Ikuti</span> mengikuti aktivitas publik
              pengguna — berbeda dengan <span className="font-semibold text-ink2">Bergabung</span> yang
              berarti keanggotaan organisasi.
            </p>
          </section>

          <section className="rounded-2xl border border-primary-200 bg-primary-50 p-4">
            <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-primary-900">
              <CircleCheck size={15} aria-hidden /> Tentang Data Minat &amp; Keterampilan
            </h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-primary-800">
              <span className="font-semibold">Minat</span> adalah bidang yang ingin ditekuni atau
              dikembangkan (mis. budidaya tanaman, pemasaran, kewirausahaan), sedangkan{" "}
              <span className="font-semibold">keterampilan</span> adalah kemampuan atau keahlian yang
              sudah dimiliki (mis. pembibitan, pengolahan hasil, digital marketing).
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
