"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Filter,
  LayoutGrid,
  List,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";

export interface DirektoriFilterState {
  q: string;
  tab: string;
  wilayah: string;
  minat: string[];
  keterampilan: string[];
  urutan: string;
  tampilan: "grid" | "list";
}

export interface DirektoriOpsi {
  provinsi: string[];
  /** Pasangan kunci–label: kunci dikirim ke URL, label yang tampil di opsi/chip. */
  minat: Array<{ key: string; label: string }>;
  keterampilan: string[];
}

/**
 * Panel Filter Anggota + bilah alat direktori (desain 2026-12-30):
 * wilayah = provinsi (satu pilihan, bukan per-desa), Data Minat & Keterampilan
 * = multi-pilih kategori ganda, pencarian, tampilan kumpulan/daftar, urutan.
 * Semua perubahan langsung diterapkan ke parameter URL (dapat dibagikan).
 */
export function DirektoriControls({
  nilai,
  opsi,
  jumlah,
}: {
  nilai: DirektoriFilterState;
  opsi: DirektoriOpsi;
  jumlah: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tipe, setTipe] = useState<"minat" | "keterampilan">("minat");
  const [cari, setCari] = useState(nilai.q);

  const apply = (next: Partial<DirektoriFilterState>) => {
    const merged = { ...nilai, ...next };
    const params = new URLSearchParams();
    if (merged.tab && merged.tab !== "semua") params.set("tab", merged.tab);
    if (merged.q) params.set("q", merged.q);
    if (merged.wilayah) params.set("wilayah", merged.wilayah);
    for (const value of merged.minat) params.append("minat", value);
    for (const value of merged.keterampilan) params.append("keterampilan", value);
    if (merged.urutan && merged.urutan !== "relevansi") params.set("urutan", merged.urutan);
    if (merged.tampilan === "list") params.set("tampilan", "list");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const terpilih = [
    ...nilai.minat.map((value) => ({ tipe: "minat" as const, value })),
    ...nilai.keterampilan.map((value) => ({ tipe: "keterampilan" as const, value })),
  ];
  const labelChip = (tipeChip: "minat" | "keterampilan", value: string): string =>
    tipeChip === "minat" ? (opsi.minat.find((o) => o.key === value)?.label ?? value) : value;
  const opsiTipe = (tipe === "minat"
    ? opsi.minat.map((o) => ({ value: o.key, label: o.label }))
    : opsi.keterampilan.map((v) => ({ value: v, label: v }))
  ).filter((o) => !(tipe === "minat" ? nilai.minat : nilai.keterampilan).includes(o.value));

  const hapus = (tipeChip: "minat" | "keterampilan", value: string) =>
    apply(
      tipeChip === "minat"
        ? { minat: nilai.minat.filter((v) => v !== value) }
        : { keterampilan: nilai.keterampilan.filter((v) => v !== value) },
    );

  const pillTipe = (aktif: boolean) =>
    `min-h-[28px] rounded-full px-3 py-1 text-[11px] font-semibold transition ${
      aktif ? "sb-btn sb-btn-primary !h-7 !rounded-full !px-3 !text-[11px]" : "sb-btn sb-btn-ghost !h-7 !rounded-full !px-3 !text-[11px]"
    }`;

  return (
    <div className="space-y-3">
      {/* ── Filter Anggota ── */}
      <section className="rounded-2xl border border-line bg-white p-3.5">
        <div className="flex flex-wrap items-start gap-2">
          <Filter size={16} className="mt-0.5 text-primary-700" aria-hidden />
          <div className="min-w-0">
            <h2 className="text-[13px] font-bold text-ink">Filter Anggota</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              Saring anggota berdasarkan wilayah, minat, dan keterampilan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => apply({ q: "", wilayah: "", minat: [], keterampilan: [] })}
            className="sb-btn sb-btn-ghost ml-auto !h-8 px-2.5 text-[11px] text-primary-700"
          >
            <RotateCcw size={12} aria-hidden /> Reset filter
          </button>
        </div>

        <div className="mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          {/* Wilayah — satu tingkat provinsi (bukan per-desa) */}
          <div>
            <label htmlFor="filter-wilayah" className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink2">
              <MapPin size={12} className="text-primary-700" aria-hidden /> Wilayah
            </label>
            <select
              id="filter-wilayah"
              value={nilai.wilayah}
              onChange={(event) => apply({ wilayah: event.target.value })}
              className="sb-input mt-1.5 min-h-9 text-[12px]"
            >
              <option value="">Semua wilayah</option>
              {opsi.provinsi.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          {/* Data Minat & Keterampilan — multi-pilih kategori ganda */}
          <div>
            <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink2">
              <Sparkles size={12} className="text-primary-700" aria-hidden /> Data Minat &amp; Keterampilan
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Jenis saringan data diri">
              <button
                type="button"
                onClick={() => setTipe("minat")}
                aria-pressed={tipe === "minat"}
                className={pillTipe(tipe === "minat")}
              >
                Minat
              </button>
              <button
                type="button"
                onClick={() => setTipe("keterampilan")}
                aria-pressed={tipe === "keterampilan"}
                className={pillTipe(tipe === "keterampilan")}
              >
                Keterampilan
              </button>
            </div>
            <div className="mt-1.5 flex min-h-9 flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white px-2 py-1.5">
              {terpilih.map(({ tipe: tipeChip, value }) => (
                <span
                  key={`${tipeChip}:${value}`}
                  className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-[2px] text-[10.5px] font-semibold text-primary-800"
                >
                  {labelChip(tipeChip, value)}
                  <button
                    type="button"
                    onClick={() => hapus(tipeChip, value)}
                    aria-label={`Hapus ${labelChip(tipeChip, value)}`}
                    className="sb-btn sb-btn-ghost !h-4 !min-h-0 !rounded-full !px-1 text-primary-800"
                  >
                    <X size={10} aria-hidden />
                  </button>
                </span>
              ))}
              <span className="relative ml-auto">
                <select
                  value=""
                  onChange={(event) => {
                    const value = event.target.value;
                    if (!value) return;
                    apply(
                      tipe === "minat"
                        ? { minat: [...nilai.minat, value] }
                        : { keterampilan: [...nilai.keterampilan, value] },
                    );
                  }}
                  aria-label={`Tambah ${tipe}`}
                  className="sb-input !h-7 !min-h-0 appearance-none !rounded-sb-sm !border-0 !bg-transparent py-0 pl-2 pr-6 text-[11px] text-muted"
                >
                  <option value="">{tipe === "minat" ? "Tambah minat…" : "Tambah keterampilan…"}</option>
                  {opsiTipe.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={12} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-muted2" aria-hidden />
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Bilah alat: pencarian, jumlah, tampilan, urutan ── */}
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="relative min-w-[220px] flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            apply({ q: cari });
          }}
        >
          <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted2" aria-hidden />
          <input
            type="search"
            value={cari}
            onChange={(event) => setCari(event.target.value)}
            onBlur={() => cari !== nilai.q && apply({ q: cari })}
            placeholder="Cari nama anggota atau nama pengguna…"
            className="sb-input min-h-9 w-full pl-8 text-[12px]"
            aria-label="Cari nama anggota"
          />
        </form>
        <p className="text-[11.5px] text-muted">
          <span className="font-bold text-ink2">{jumlah}</span> anggota ditemukan
        </p>
        <div className="flex rounded-xl border border-line p-0.5" role="group" aria-label="Tampilan daftar">
          <button
            type="button"
            onClick={() => apply({ tampilan: "grid" })}
            aria-pressed={nilai.tampilan === "grid"}
            aria-label="Tampilan kumpulan"
            className={`sb-btn !h-8 !min-h-0 w-9 !rounded-lg !px-0 ${nilai.tampilan === "grid" ? "sb-btn-primary" : "sb-btn-ghost"}`}
          >
            <LayoutGrid size={13} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => apply({ tampilan: "list" })}
            aria-pressed={nilai.tampilan === "list"}
            aria-label="Tampilan daftar"
            className={`sb-btn !h-8 !min-h-0 w-9 !rounded-lg !px-0 ${nilai.tampilan === "list" ? "sb-btn-primary" : "sb-btn-ghost"}`}
          >
            <List size={13} aria-hidden />
          </button>
        </div>
        <select
          value={nilai.urutan}
          onChange={(event) => apply({ urutan: event.target.value })}
          aria-label="Urutkan hasil"
          className="sb-input !h-9 w-auto min-h-9 text-[11.5px]"
        >
          <option value="relevansi">Urutkan: Relevansi</option>
          <option value="nama">Urutkan: Nama</option>
          <option value="terbaru">Urutkan: Terbaru bergabung</option>
          <option value="aktivitas">Urutkan: Aktivitas komunitas</option>
        </select>
      </div>
    </div>
  );
}
