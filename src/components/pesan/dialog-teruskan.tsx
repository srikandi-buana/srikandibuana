"use client";

/** Dialog pilih tujuan penerusan pesan (dari daftar percakapan aktif). */
import { useState } from "react";
import { X, Forward } from "lucide-react";
import type { PercakapanRingkas } from "@/lib/pesan";

interface Props {
  percakapan: PercakapanRingkas[];
  percakapanSekarang: string | null;
  onTutup: () => void;
  onPilih: (tujuanId: string) => void | Promise<void>;
}

export function DialogTeruskan({ percakapan, percakapanSekarang, onTutup, onPilih }: Props) {
  const [cari, setCari] = useState("");
  const [proses, setProses] = useState(false);
  const daftar = percakapan.filter(
    (p) =>
      p.id !== percakapanSekarang &&
      ((p.judul ?? p.lawanNama ?? "").toLowerCase().includes(cari.toLowerCase())),
  );
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/35 p-0 sm:p-4" role="dialog" aria-label="Teruskan pesan ke">
      <div className="flex h-dvh w-full max-w-none flex-col overflow-hidden rounded-none border border-line bg-white shadow-2xl sm:h-auto sm:max-h-[85dvh] sm:max-w-sm sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <Forward size={15} /> Teruskan pesan ke
          </h2>
          <button type="button" onClick={onTutup} aria-label="Tutup" className="text-muted hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <div className="border-b border-line p-3">
          <input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari percakapan…"
            className="w-full rounded-xl border border-line bg-paper px-3 py-2 text-[12px] outline-none focus:border-primary-400"
          />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto sm:max-h-64 sm:flex-none">
          {daftar.length === 0 ? (
            <li className="px-4 py-5 text-center text-[11.5px] text-muted">Tidak ada percakapan tujuan.</li>
          ) : (
            daftar.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={proses}
                  onClick={async () => {
                    setProses(true);
                    await onPilih(p.id);
                    setProses(false);
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-paper disabled:opacity-60"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--sb-primary-100)] text-[11px] font-bold text-primary-900">
                    {(p.judul ?? p.lawanNama ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">
                    {p.judul ?? p.lawanNama ?? "Percakapan"}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
