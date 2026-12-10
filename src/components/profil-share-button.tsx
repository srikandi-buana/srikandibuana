"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

/** Tombol Bagikan profil — menyalin tautan halaman ke papan klip. */
export function ProfilShareButton({ label = "Bagikan" }: { label?: string }) {
  const [status, setStatus] = useState<string | null>(null);
  return (
    <button
      type="button"
      onClick={() => {
        const url = window.location.href;
        void navigator.clipboard?.writeText(url).then(() => {
          setStatus("Tautan disalin ✓");
          setTimeout(() => setStatus(null), 2200);
        });
      }}
      className="sb-btn sb-btn-outline !h-9 px-3 text-[11.5px]"
    >
      {status ? <Check size={13} aria-hidden /> : <Share2 size={13} aria-hidden />} {status ?? label}
    </button>
  );
}

/** Widget salin teks kecil (mis. nomor anggota, email, telepon). */
export function SalinTeks({ teks, label }: { teks: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(teks).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        });
      }}
      aria-label={`Salin ${label}`}
      title={ok ? "Tersalin ✓" : `Salin ${label}`}
      className="sb-btn sb-btn-ghost !h-6 !min-h-0 w-6 !rounded-md !px-0 text-muted"
    >
      {ok ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
    </button>
  );
}
