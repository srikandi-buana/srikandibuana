"use client";

/**
 * Perekam pesan suara (voice note) — MediaRecorder nyata di browser.
 * Alur: mulai → berhenti → pratinjau (putar/ulang) → kirim/buang.
 * Data dikirim sebagai berkas audio melalui komposer yang sama.
 */
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Send } from "lucide-react";

interface Props {
  onKirim: (file: File) => void | Promise<void>;
  onBatal: () => void;
  disabled?: boolean;
}

const MIME_BOLEH = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function RekamSuara({ onKirim, onBatal, disabled }: Props) {
  const [fase, setFase] = useState<"siap" | "merekam" | "pratinjau" | "galat">("siap");
  const [detik, setDetik] = useState(0);
  const [hasil, setHasil] = useState<Blob | null>(null);
  const [mime, setMime] = useState("audio/webm");
  const perekamRef = useRef<MediaRecorder | null>(null);
  const potonganRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      perekamRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function mulai() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipe = MIME_BOLEH.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const rec = new MediaRecorder(stream, tipe ? { mimeType: tipe } : undefined);
      setMime(rec.mimeType || "audio/webm");
      potonganRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) potonganRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(potonganRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 1) {
          setFase("galat");
          return;
        }
        setHasil(blob);
        setFase("pratinjau");
      };
      rec.start(250);
      perekamRef.current = rec;
      setDetik(0);
      setFase("merekam");
      timerRef.current = setInterval(() => setDetik((d) => d + 1), 1000);
    } catch {
      setFase("galat");
    }
  }

  function berhenti() {
    if (timerRef.current) clearInterval(timerRef.current);
    perekamRef.current?.stop();
    setFase("pratinjau");
  }

  if (disabled) return null;

  return (
    <div className="flex items-center gap-2">
      {fase === "siap" && (
        <button
          type="button"
          onClick={() => void mulai()}
          aria-label="Rekam pesan suara"
          className="grid h-9 w-9 place-items-center rounded-full text-[var(--sb-primary)] transition hover:bg-[var(--sb-primary-50)]"
        >
          <Mic size={19} />
        </button>
      )}
      {fase === "merekam" && (
        <>
          <button
            type="button"
            onClick={berhenti}
            aria-label="Akhiri rekaman"
            className="grid h-9 w-9 place-items-center rounded-full bg-red-600 text-white"
          >
            <Square size={15} />
          </button>
          <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-red-700">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
            Merekam {Math.floor(detik / 60)}:{String(detik % 60).padStart(2, "0")}
          </span>
        </>
      )}
      {fase === "pratinjau" && hasil && (
        <>
          {/* biome-ignore lint/a11y/useMediaCaption: rekaman suara pengguna */}
          <audio ref={audioRef} src={URL.createObjectURL(hasil)} controls className="h-8 max-w-[200px]" />
          <button
            type="button"
            onClick={() => {
              setHasil(null);
              setFase("siap");
              onBatal();
            }}
            aria-label="Buang rekaman"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 size={17} />
          </button>
          <button
            type="button"
            onClick={() => {
              const ekstensi = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
              const file = new File([hasil], `pesan-suara-${Date.now()}.${ekstensi}`, { type: mime });
              setHasil(null);
              setFase("siap");
              void onKirim(file);
            }}
            aria-label="Kirim pesan suara"
            className="grid h-9 w-9 place-items-center rounded-full bg-[var(--sb-primary)] text-white"
          >
            <Send size={16} />
          </button>
        </>
      )}
      {fase === "galat" && (
        <span className="text-[11px] text-red-700">
          Mikrofon tidak tersedia.{" "}
          <button type="button" className="underline" onClick={() => setFase("siap")}>
            Coba lagi
          </button>
        </span>
      )}
    </div>
  );
}
