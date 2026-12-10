import { Crown, Wifi } from "lucide-react";

/**
 * Kartu anggota digital (gaya kartu pengenal premium) — identitas keanggotaan
 * Srikandi Buana. Level "Gold" adalah tingkat desain kartu, bukan angka
 * statistik. Semua teks berasal dari data keanggotaan nyata.
 */
export function KartuAnggotaVisual({
  nomor,
  nama,
  level = "Gold",
  compact = false,
}: {
  nomor: string;
  nama: string;
  level?: string;
  compact?: boolean;
}) {
  const nomorEmbos = nomor.replace(/-/g, " ");
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d3d20] via-[#12552c] to-[#0a2e18] p-4 text-white shadow-[0_18px_40px_-18px_rgba(10,46,24,0.75)] ${compact ? "max-w-[300px]" : "w-full max-w-[340px]"}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/5"
      />
      <div className="relative flex items-center justify-between gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-on-dark.png" alt="Srikandi Buana" className="h-6 w-auto" />
        <span className="rounded-full border border-[#e8c96a]/60 bg-[#e8c96a]/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.22em] text-[#f3d98a]">
          {level}
        </span>
      </div>
      <div className="relative mt-4 flex items-center gap-2 text-[#e8c96a]/90">
        <span className="grid h-6 w-8 place-items-center rounded-[5px] bg-gradient-to-br from-[#e8c96a] via-[#c9a44a] to-[#e8c96a] shadow-inner">
          <span aria-hidden className="block h-3.5 w-5 rounded-[3px] border border-[#8a6d22]/60" />
        </span>
        <Wifi size={15} className="rotate-90 opacity-80" aria-hidden />
      </div>
      <p className="relative mt-3 font-display text-[17px] font-semibold tracking-[.18em] text-white/95">
        {nomorEmbos}
      </p>
      <p className="relative mt-1 truncate text-[11px] font-semibold uppercase tracking-[.22em] text-white/80">
        {nama}
      </p>
      <Crown
        size={72}
        aria-hidden
        className="absolute -bottom-5 right-2 rotate-12 text-white/[.06]"
      />
    </div>
  );
}
