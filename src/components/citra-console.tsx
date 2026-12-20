"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { hapusAnotasiCitra, hapusCitraCapture, registerCitraCapture, simpanAnotasiCitra } from "@/app/actions/citra-lahan";
import { ringkasanPerubahan, type TitikAnotasi } from "@/lib/citra-lahan";
import type { CaptureCitra } from "@/lib/citra-data";

const waktu = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

const angka = (nilai: number) => (Math.round(nilai * 1000) / 1000).toString().replace(".", ",");

type PlotOption = { id: string; plotCode: string };

function StatistikChip({ capture }: { capture: CaptureCitra }) {
  return (
    <div className="flex flex-wrap gap-1">
      {capture.annotations.map((anotasi) => (
        <span key={anotasi.id} className="rounded-full bg-white px-2 py-0.5 text-[10.5px]">
          {anotasi.label}: hijau {angka(anotasi.greenness)} ({anotasi.pixelCount} px)
        </span>
      ))}
    </div>
  );
}

export function CitraConsole({
  fieldSlug,
  canWrite,
  canManage,
  initialCaptures,
  plotOptions,
}: {
  fieldSlug: string;
  canWrite: boolean;
  canManage: boolean;
  initialCaptures: CaptureCitra[];
  plotOptions: PlotOption[];
}) {
  const [captures, setCaptures] = useState<CaptureCitra[]>(initialCaptures);
  const [pesan, setPesan] = useState("");
  const [sedangKirim, setSedangKirim] = useState(false);
  const [captureAktif, setCaptureAktif] = useState<string | null>(null);
  const [titik, setTitik] = useState<TitikAnotasi[]>([]);
  const [labelAnotasi, setLabelAnotasi] = useState("");
  const [gambarSiap, setGambarSiap] = useState<{ lebar: number; tinggi: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const kanvasRef = useRef<HTMLCanvasElement | null>(null);

  const perubahan = useMemo(() => {
    const items = captures.flatMap((capture) =>
      capture.annotations.map((anotasi) => ({
        label: anotasi.label,
        plotCode: capture.plotCode,
        capturedAt: capture.capturedAt,
        greenness: anotasi.greenness,
      })),
    );
    return ringkasanPerubahan(items);
  }, [captures]);

  const gambarUlang = useCallback(() => {
    const kanvas = kanvasRef.current;
    if (!kanvas || !gambarSiap) return;
    const ctx = kanvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, kanvas.width, kanvas.height);
    if (titik.length === 0) return;
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = Math.max(2, kanvas.width / 400);
    ctx.beginPath();
    titik.forEach((p, index) => {
      const x = p.x * kanvas.width;
      const y = p.y * kanvas.height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (titik.length >= 3) ctx.closePath();
    ctx.stroke();
  }, [titik, gambarSiap]);

  async function aksi<T extends { ok: boolean; message: string }>(kerja: Promise<T>): Promise<T | null> {
    setSedangKirim(true);
    try {
      const hasil = await kerja;
      setPesan(hasil.message);
      return hasil;
    } finally {
      setSedangKirim(false);
    }
  }

  async function muatUlang() {
    // Muat ulang sederhana: segarkan halaman penuh agar konsol selalu sama
    // dengan basis (konsol citra jarang dibuka berbarengan banyak orang).
    if (typeof window !== "undefined") window.location.reload();
  }

  function hitungStatistikDariKanvas(): { meanR: number; meanG: number; meanB: number; pixelCount: number } | null {
    const img = imgRef.current;
    if (!img || titik.length < 3) return null;
    const lebar = img.naturalWidth;
    const tinggi = img.naturalHeight;
    const offscreen = document.createElement("canvas");
    offscreen.width = lebar;
    offscreen.height = tinggi;
    const ctx = offscreen.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, lebar, tinggi).data;
    const poligon = titik.map((p) => ({ x: p.x * lebar, y: p.y * tinggi }));
    const dalamPoligon = (x: number, y: number) => {
      let interior = false;
      for (let i = 0, j = poligon.length - 1; i < poligon.length; j = i++) {
        const xi = poligon[i].x;
        const yi = poligon[i].y;
        const xj = poligon[j].x;
        const yj = poligon[j].y;
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) interior = !interior;
      }
      return interior;
    };
    let totalR = 0;
    let totalG = 0;
    let totalB = 0;
    let jumlah = 0;
    for (let y = 0; y < tinggi; y += 1) {
      for (let x = 0; x < lebar; x += 1) {
        if (!dalamPoligon(x, y)) continue;
        const indeks = (y * lebar + x) * 4;
        totalR += data[indeks];
        totalG += data[indeks + 1];
        totalB += data[indeks + 2];
        jumlah += 1;
      }
    }
    if (jumlah === 0) return null;
    return { meanR: totalR / jumlah, meanG: totalG / jumlah, meanB: totalB / jumlah, pixelCount: jumlah };
  }

  async function simpanAnotasi() {
    const capture = captures.find((c) => c.id === captureAktif);
    if (!capture) return;
    const statistik = hitungStatistikDariKanvas();
    if (!statistik) {
      setPesan("Poligon belum memuat piksel apa pun — tandai minimal 3 titik di atas gambar.");
      return;
    }
    const hasil = await aksi(simpanAnotasiCitra({
      captureId: capture.id,
      label: labelAnotasi,
      points: titik,
      stats: statistik,
    }));
    if (hasil?.ok) {
      setTitik([]);
      setLabelAnotasi("");
      await muatUlang();
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        Citra lahan (drone/manual) dengan anotasi petak. Statistik warna diukur dari piksel nyata di peramban —
        <strong> angka warna, bukan diagnosis kesehatan tanaman</strong>. Indeks kehijauan kasar = (2G − R − B) / (2 × 255).
      </p>
      {pesan ? <p className="rounded border border-border bg-paper px-3 py-2 text-xs text-ink">{pesan}</p> : null}

      {canWrite ? (
        <details className="rounded border border-border bg-paper">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
            <ImagePlus className="mr-1 inline h-3 w-3" aria-hidden /> Unggah citra baru
          </summary>
          <form
            className="grid gap-2 px-3 pb-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const berkas = form.get("file");
              if (!(berkas instanceof File) || berkas.size === 0) {
                setPesan("Pilih satu berkas gambar (PNG/JPEG/WebP, maksimum 3 MiB).");
                return;
              }
              setSedangKirim(true);
              try {
                const unggah = await fetch("/api/files", {
                  method: "POST",
                  body: (() => {
                    const data = new FormData();
                    data.set("file", berkas);
                    data.set("category", "citra-lahan");
                    data.set("scope_kind", "self");
                    return data;
                  })(),
                });
                const hasilUnggah = (await unggah.json()) as { id?: string; error?: string };
                if (!unggah.ok || !hasilUnggah.id) {
                  setPesan(hasilUnggah.error ?? "Unggah berkas gagal.");
                  return;
                }
                const hasil = await registerCitraCapture({
                  fieldKey: fieldSlug,
                  assetId: hasilUnggah.id,
                  plotId: String(form.get("plotId") ?? "") || null,
                  capturedAt: String(form.get("capturedAt") ?? ""),
                  altitudeM: String(form.get("altitudeM") ?? "") === "" ? null : Number(form.get("altitudeM")),
                  source: String(form.get("source") ?? "drone"),
                  note: String(form.get("note") ?? ""),
                });
                setPesan(hasil.message);
                if (hasil.ok) await muatUlang();
              } finally {
                setSedangKirim(false);
              }
            }}
          >
            <label className="text-[11px] font-semibold">Berkas gambar
              <input name="file" type="file" accept="image/png,image/jpeg,image/webp" required className="mt-1 w-full text-xs" />
            </label>
            <label className="text-[11px] font-semibold">Waktu pengambilan
              <input name="capturedAt" type="datetime-local" required className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Petak (opsional)
              <select name="plotId" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                <option value="">— tanpa petak —</option>
                {plotOptions.map((plot) => <option key={plot.id} value={plot.id}>{plot.plotCode}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold">Ketinggian (meter, opsional)
              <input name="altitudeM" type="number" min={0} max={10000} step="0.1" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Sumber
              <select name="source" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                <option value="drone">Drone</option>
                <option value="manual">Manual (HP/kamera)</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </label>
            <label className="text-[11px] font-semibold">Catatan (opsional)
              <input name="note" maxLength={500} className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <button type="submit" disabled={sedangKirim} className="rounded bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
              Simpan capture
            </button>
          </form>
        </details>
      ) : null}

      {perubahan.length > 0 ? (
        <section className="rounded border border-border bg-paper p-3">
          <h3 className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Perubahan indeks warna antar waktu</h3>
          <ul className="mt-2 space-y-1 text-xs">
            {perubahan.map((deret) => (
              <li key={`${deret.plotCode ?? "—"}-${deret.label}`}>
                <strong>{deret.label}</strong>
                {deret.plotCode ? ` · ${deret.plotCode}` : ""} — {deret.keterangan}
                {deret.titik.length > 0 ? (
                  <span className="text-muted"> ({deret.titik.map((t) => `${waktu(t.capturedAt)}: ${angka(t.greenness)}`).join(" → ")})</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {captures.length === 0 ? (
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-sm text-muted">
          Belum ada citra lahan tercatat untuk bidang ini.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {captures.map((capture) => (
            <section key={capture.id} className="rounded border border-border bg-paper p-3">
              <header className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">{capture.fileName}</h3>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold">
                  {capture.source === "drone" ? "Drone" : capture.source === "manual" ? "Manual" : "Lainnya"}
                  {capture.plotCode ? ` · ${capture.plotCode}` : ""}
                </span>
                <span className="text-[10.5px] text-muted">
                  {waktu(capture.capturedAt)}
                  {capture.altitudeM !== null ? ` · ${capture.altitudeM} m` : ""}
                </span>
                {canManage ? (
                  <button
                    type="button"
                    disabled={sedangKirim}
                    onClick={() => {
                      if (typeof window !== "undefined" && !window.confirm("Hapus capture beserta anotasi? Aset berkas tetap di arsip.")) return;
                      void aksi(hapusCitraCapture(capture.id, "Dihapus dari konsol citra lahan")).then((hasil) => {
                        if (hasil?.ok) void muatUlang();
                      });
                    }}
                    className="ml-auto rounded border border-border p-1 text-muted hover:bg-white"
                    aria-label="Hapus capture"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden />
                  </button>
                ) : null}
              </header>
              {capture.note ? <p className="mt-1 text-[11px] text-muted">{capture.note}</p> : null}

              <div className="relative mt-2">
                <img
                  ref={captureAktif === capture.id ? imgRef : undefined}
                  src={`/api/files/${capture.assetId}`}
                  alt={`Citra ${capture.fileName}`}
                  className="w-full rounded border border-border"
                  onLoad={(event) => {
                    if (captureAktif !== capture.id) return;
                    const img = event.currentTarget;
                    setGambarSiap({ lebar: img.naturalWidth, tinggi: img.naturalHeight });
                    requestAnimationFrame(gambarUlang);
                  }}
                />
                {captureAktif === capture.id ? (
                  <canvas
                    ref={kanvasRef}
                    width={gambarSiap?.lebar ?? 1}
                    height={gambarSiap?.tinggi ?? 1}
                    className="absolute inset-0 h-full w-full cursor-crosshair"
                    onClick={(event) => {
                      const kanvas = event.currentTarget;
                      const kotak = kanvas.getBoundingClientRect();
                      const x = (event.clientX - kotak.left) / kotak.width;
                      const y = (event.clientY - kotak.top) / kotak.height;
                      if (x < 0 || x > 1 || y < 0 || y > 1) return;
                      setTitik((lama) => [...lama, { x, y }]);
                    }}
                  />
                ) : null}
              </div>

              {capture.annotations.length > 0 ? (
                <div className="mt-2 space-y-1">
                  <StatistikChip capture={capture} />
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-muted">
                        <th className="py-1">Label</th>
                        <th className="py-1">R / G / B</th>
                        <th className="py-1">Indeks hijau</th>
                        <th className="py-1">Piksel</th>
                        {canWrite ? <th className="py-1" /> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {capture.annotations.map((anotasi) => (
                        <tr key={anotasi.id} className="border-t border-border/60">
                          <td className="py-1">{anotasi.label}</td>
                          <td className="py-1 text-muted">{angka(anotasi.meanR)} / {angka(anotasi.meanG)} / {angka(anotasi.meanB)}</td>
                          <td className="py-1 font-semibold">{angka(anotasi.greenness)}</td>
                          <td className="py-1 text-muted">{anotasi.pixelCount}</td>
                          {canWrite ? (
                            <td className="py-1 text-right">
                              <button
                                type="button"
                                disabled={sedangKirim}
                                onClick={() => {
                                  if (typeof window !== "undefined" && !window.confirm("Hapus anotasi ini?")) return;
                                  void aksi(hapusAnotasiCitra(anotasi.id, "Dihapus dari konsol citra lahan")).then((hasil) => {
                                    if (hasil?.ok) void muatUlang();
                                  });
                                }}
                                className="rounded p-1 text-muted hover:bg-white"
                                aria-label="Hapus anotasi"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden />
                              </button>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {canWrite ? (
                <div className="mt-2 border-t border-border/60 pt-2">
                  {captureAktif === capture.id ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-muted">
                        Klik pada gambar untuk menambah titik poligon (minimal 3). Statistik dihitung dari piksel di dalam poligon.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={labelAnotasi}
                          onChange={(event) => setLabelAnotasi(event.target.value)}
                          placeholder="Label area (mis.: petak timur)"
                          className="min-w-[160px] flex-1 rounded border border-border px-2 py-1 text-[11px]"
                        />
                        <button type="button" onClick={() => setTitik((lama) => lama.slice(0, -1))} className="rounded border border-border px-2 py-1 text-[11px] font-semibold">
                          Titik terakhir
                        </button>
                        <button type="button" onClick={() => setTitik([])} className="rounded border border-border px-2 py-1 text-[11px] font-semibold">
                          Bersihkan
                        </button>
                        <button
                          type="button"
                          disabled={sedangKirim || titik.length < 3 || labelAnotasi.trim().length < 2}
                          onClick={() => void simpanAnotasi()}
                          className="rounded bg-ink px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
                        >
                          Hitung &amp; simpan anotasi
                        </button>
                        <button type="button" onClick={() => { setCaptureAktif(null); setTitik([]); }} className="rounded border border-border px-2 py-1 text-[11px] font-semibold">
                          Selesai
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setCaptureAktif(capture.id); setTitik([]); setGambarSiap(null); }}
                      className="rounded border border-border px-2 py-1 text-[11px] font-semibold"
                    >
                      Anotasi gambar ini
                    </button>
                  )}
                </div>
              ) : null}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
