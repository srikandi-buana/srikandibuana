"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, Send, XCircle } from "lucide-react";

/**
 * Aksi review dokumen publik (mandat Document Center T3). Tombol HANYA dirender
 * bila pengguna memegang kewenangan yang cocok dan bukan pengunggahnya sendiri;
 * server tetap memvalidasi ulang semuanya (klien bukan penjaga keamanan).
 */
export function FileReviewActions({ fileId, reviewStatus }: { fileId: string; reviewStatus: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function act(action: "setujui" | "tolak" | "terbitkan") {
    setBusy(action);
    setMessage("");
    setError(false);
    try {
      const response = await fetch(`/api/files/${fileId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
        cache: "no-store",
      });
      const payload = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(payload.error || "Aksi review gagal.");
      setMessage(payload.message || "Status diperbarui.");
      setNote("");
      router.refresh();
    } catch (cause) {
      setError(true);
      setMessage(cause instanceof Error ? cause.message : "Aksi review gagal.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mt-2 space-y-1.5 rounded-[10px] border border-line bg-paper p-2.5">
      <input
        type="text"
        value={note}
        maxLength={1000}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Catatan review (wajib bila menolak)"
        className="sb-input w-full text-[10.5px]"
        disabled={!!busy}
      />
      <div className="flex flex-wrap gap-1.5">
        {reviewStatus === "menunggu" ? (
          <button type="button" onClick={() => void act("setujui")} disabled={!!busy} className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50">
            {busy === "setujui" ? <LoaderCircle size={11} className="animate-spin" /> : <CheckCircle2 size={11} />} Setujui
          </button>
        ) : null}
        {reviewStatus === "menunggu" || reviewStatus === "disetujui" ? (
          <button type="button" onClick={() => void act("tolak")} disabled={!!busy} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50">
            {busy === "tolak" ? <LoaderCircle size={11} className="animate-spin" /> : <XCircle size={11} />} Tolak
          </button>
        ) : null}
        {reviewStatus === "disetujui" ? (
          <button type="button" onClick={() => void act("terbitkan")} disabled={!!busy} className="inline-flex items-center gap-1 rounded-lg border border-[var(--sb-primary-300)] px-2 py-1 text-[10px] font-semibold text-primary-800 transition hover:bg-[var(--sb-primary-50)] disabled:opacity-50">
            {busy === "terbitkan" ? <LoaderCircle size={11} className="animate-spin" /> : <Send size={11} />} Terbitkan
          </button>
        ) : null}
      </div>
      {message ? <p className={`text-[10px] ${error ? "text-rose-700" : "text-emerald-700"}`}>{message}</p> : null}
    </div>
  );
}
