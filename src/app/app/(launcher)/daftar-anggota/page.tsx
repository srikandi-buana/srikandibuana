import type { Metadata } from "next";
import Link from "next/link";
import { Users, ShieldCheck, UserRoundSearch, HeartHandshake } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { WorkspaceHero, HeroStat } from "@/components/workspace-hero";
import { WorkspaceTabs, type WorkspaceTabItem } from "@/components/workspace-tabs";
import { DirektoriGrid } from "@/components/direktori-anggota-cards";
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

function opsi(list: string[], aktif: string, labelSemua: string) {
  return (
    <>
      <option value="">{labelSemua}</option>
      {list.map((value) => (
        <option key={value} value={value}>
          {value}
        </option>
      ))}
    </>
  );
}

/**
 * Daftar Anggota — direktori terpusat pengguna Srikandi Buana (keputusan
 * pengguna 2026-12-09). Satu identitas akun: "Anggota resmi" (keanggotaan
 * terverifikasi) dan "Peserta komunitas" dibedakan lewat status & relasi —
 * bukan akun terpisah. Follow pengguna terpisah dari Bergabung. Data pribadi
 * (telepon, email) tidak tampil. Angka statistik = data riil.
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

  const tab = satu(params.tab) || "semua";
  const filter = {
    q: satu(params.q),
    tab,
    provinsi: satu(params.provinsi),
    kabupaten: satu(params.kabupaten),
    kecamatan: satu(params.kecamatan),
    desa: satu(params.desa),
    minat: satu(params.minat),
    urutan: satu(params.urutan) || "nama",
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

  const qParams = (extra: Record<string, string>) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filter, ...extra })) {
      if (value && key !== "tab") search.set(key, value);
    }
    const text = search.toString();
    return text ? `?${text}` : "";
  };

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

          <form
            action="/app/daftar-anggota"
            className="space-y-2.5 rounded-2xl border border-line bg-white p-3.5"
          >
            {tab !== "semua" ? <input type="hidden" name="tab" value={tab} /> : null}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                name="q"
                defaultValue={filter.q}
                placeholder="Cari nama anggota atau nama pengguna…"
                className="sb-input min-h-9 min-w-[220px] flex-1 text-[12px]"
                aria-label="Cari nama"
              />
              <button type="submit" className="sb-btn sb-btn-primary !h-9 text-[12px]">
                <UserRoundSearch size={14} aria-hidden /> Cari
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <select name="provinsi" defaultValue={filter.provinsi} className="sb-input min-h-9 text-[11.5px]" aria-label="Filter provinsi">
                {opsi(opsiWilayah?.provinsi ?? [], filter.provinsi, "Semua provinsi")}
              </select>
              <select name="kabupaten" defaultValue={filter.kabupaten} className="sb-input min-h-9 text-[11.5px]" aria-label="Filter kabupaten">
                {opsi(opsiWilayah?.kabupaten ?? [], filter.kabupaten, "Semua kabupaten")}
              </select>
              <select name="kecamatan" defaultValue={filter.kecamatan} className="sb-input min-h-9 text-[11.5px]" aria-label="Filter kecamatan">
                {opsi(opsiWilayah?.kecamatan ?? [], filter.kecamatan, "Semua kecamatan")}
              </select>
              <select name="desa" defaultValue={filter.desa} className="sb-input min-h-9 text-[11.5px]" aria-label="Filter desa">
                {opsi(opsiWilayah?.desa ?? [], filter.desa, "Semua desa")}
              </select>
              <select name="minat" defaultValue={filter.minat} className="sb-input min-h-9 text-[11.5px]" aria-label="Filter bidang usaha dan keahlian">
                {opsi(opsiWilayah?.minat ?? [], filter.minat, "Semua bidang & keahlian")}
              </select>
              <select name="urutan" defaultValue={filter.urutan} className="sb-input min-h-9 text-[11.5px]" aria-label="Urutkan">
                <option value="nama">Urutkan: Nama</option>
                <option value="terbaru">Urutkan: Terbaru bergabung</option>
                <option value="aktivitas">Urutkan: Aktivitas</option>
              </select>
            </div>
            {(filter.q || filter.provinsi || filter.kabupaten || filter.kecamatan || filter.desa || filter.minat) ? (
              <p className="text-[11px] text-muted">
                Saringan aktif.{" "}
                <Link href={qParams({ q: "", provinsi: "", kabupaten: "", kecamatan: "", desa: "", minat: "" })} className="font-semibold text-primary-700 underline">
                  Bersihkan
                </Link>
              </p>
            ) : null}
          </form>

          <DirektoriGrid items={items} />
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
            <h2 className="text-[13px] font-bold text-ink">Ikuti & diikuti</h2>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Tombol <span className="font-semibold text-ink2">Ikuti</span> mengikuti aktivitas publik
              pengguna — berbeda dengan <span className="font-semibold text-ink2">Bergabung</span> yang
              berarti keanggotaan organisasi.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
