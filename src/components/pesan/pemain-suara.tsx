"use client";

/**
 * Pemain pesan suara (voice note) — kontrol nyata atas <audio>, durasi,
 * dan tombol putar/jeda. Tanpa gelombang palsu.
 */
import { useEffect, useRef, useState } from "react";
import { Play, Pause } from "lucide-react";

function formatDurasi(detik: number): string {
  if (!Number.isFinite(detik) || detik < 0) return "0:00";
  const m = Math.floor(detik / 60);
  const s = Math.floor(detik % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function PemainSuara({ src, milikSaya }: { src: string; milikSaya: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [putar, setPutar] = useState(false);
  const [posisi, setPosisi] = useState(0);
  const [durasi, setDurasi] = useState(0);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  return (
    <div className={`flex min-w-[180px] items-center gap-2 rounded-2xl px-3 py-2 ${milikSaya ? "bg-white/25" : "bg-[var(--sb-primary-50)]"}`}>
      <button
        type="button"
        onClick={() => {
          const a = audioRef.current;
          if (!a) return;
          if (putar) {
            a.pause();
          } else {
            void a.play().catch(() => setPutar(false));
          }
        }}
        aria-label={putar ? "Jeda pesan suara" : "Putar pesan suara"}
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${milikSaya ? "bg-white text-[var(--sb-primary)]" : "bg-[var(--sb-primary)] text-white"}`}
      >
        {putar ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={`h-1.5 overflow-hidden rounded-full ${milikSaya ? "bg-white/35" : "bg-[var(--sb-primary-100)]"}`}>
          <div
            className={`h-full rounded-full ${milikSaya ? "bg-white" : "bg-[var(--sb-primary)]"}`}
            style={{ width: durasi > 0 ? `${Math.min(100, (posisi / durasi) * 100)}%` : "0%" }}
          />
        </div>
        <div className={`mt-1 text-[10px] tabular-nums ${milikSaya ? "text-white/85" : "text-muted"}`}>
          {formatDurasi(posisi)} / {formatDurasi(durasi)}
        </div>
      </div>
      {/* biome-ignore lint/a11y/useMediaCaption: konten pengguna tanpa teks */}
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPutar(true)}
        onPause={() => setPutar(false)}
        onEnded={() => {
          setPutar(false);
          setPosisi(0);
        }}
        onTimeUpdate={(e) => setPosisi(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDurasi(e.currentTarget.duration || 0)}
        className="hidden"
      />
    </div>
  );
}
