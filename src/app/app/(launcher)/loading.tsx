/**
 * Fallback streaming saat beranda aplikasi menunggu ringkasan — tetap di dalam
 * kerangka aplikasi, bukan bidang kosong.
 */
export default function LauncherLoading() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center">
      <p className="text-[12px] font-semibold text-muted">Memuat ringkasan…</p>
    </div>
  );
}
