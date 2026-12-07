/**
 * Fallback streaming saat halaman masuk menunggu data server — layar gelap
 * bermerek, bukan halaman putih kosong (pengalaman saat kueri melambat).
 */
export default function MasukLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--sb-primary-950)]">
      <div className="flex flex-col items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/wordmark-on-dark.png"
          alt="Srikandi Buana"
          width={900}
          height={329}
          className="h-[30px] w-auto sm:h-[36px]"
        />
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70">Memuat…</p>
      </div>
    </div>
  );
}
