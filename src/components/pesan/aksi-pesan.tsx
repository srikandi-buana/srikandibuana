"use client";

/**
 * Aksi per-pesan: reaksi emoji, balas, teruskan, sematkan, salin, edit,
 * tarik, hapus untuk diri sendiri. Muncul pada hover/klik bubble.
 */
import { useState } from "react";
import {
  SmilePlus, Reply, Forward, Pin, PinOff, Copy, Pencil, Trash2, EyeOff, MoreHorizontal,
} from "lucide-react";
import type { PesanChatItem, ReaksiItem } from "@/lib/pesan";

export const EMOJI_REAKSI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

interface Props {
  pesan: PesanChatItem;
  onReaksi: (emoji: string | null) => void;
  onBalas: () => void;
  onTeruskan: () => void;
  onSematkan: () => void;
  onLepasSematan: () => void;
  onSalin: () => void;
  onEdit: () => void;
  onTarik: () => void;
  onHapusSaya: () => void;
  bolehEdit: boolean;
  bolehTarik: boolean;
  bolehLepasSematan: boolean;
  gelap: boolean;
}

export function BarisReaksi({
  reaksi, onReaksi, gelap,
}: { reaksi: ReaksiItem[]; onReaksi: (emoji: string | null) => void; gelap: boolean }) {
  return (
    <div className={`mt-1 flex flex-wrap items-center gap-1 ${gelap ? "justify-end" : ""}`}>
      {reaksi.map((r) => (
        <button
          key={r.emoji}
          type="button"
          onClick={() => onReaksi(r.olehSaya ? null : r.emoji)}
          title={`${r.jumlah} reaksi`}
          className={`flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[11px] transition ${
            r.olehSaya
              ? "border-[var(--sb-primary)] bg-[var(--sb-primary-50)]"
              : gelap
                ? "border-white/30 bg-white/15 text-white"
                : "border-line bg-white text-ink"
          }`}
        >
          <span>{r.emoji}</span>
          <span className="tabular-nums text-[10px] text-muted">{r.jumlah}</span>
        </button>
      ))}
    </div>
  );
}

export function AksiPesan(props: Props) {
  const [buka, setBuka] = useState(false);
  const [pilihEmoji, setPilihEmoji] = useState(false);
  const { pesan, gelap } = props;
  if (pesan.ditarik || pesan.jenis === "sistem") return null;

  const tombol = (aksi: () => void, label: string, Ikon: typeof Reply) => (
    <button
      type="button"
      onClick={() => {
        aksi();
        setBuka(false);
        setPilihEmoji(false);
      }}
      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] font-medium text-ink hover:bg-primary-50"
    >
      <Ikon size={13} /> {label}
    </button>
  );

  return (
    <div className={`relative flex items-center gap-1 ${gelap ? "flex-row-reverse" : ""}`}>
      {pilihEmoji && (
        <div className={`absolute z-20 ${gelap ? "right-0" : "left-0"} top-7 flex gap-1 rounded-full border border-line bg-white px-2 py-1.5 shadow-lg`}>
          {EMOJI_REAKSI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                props.onReaksi(e);
                setPilihEmoji(false);
              }}
              className="text-[16px] transition hover:scale-125"
              aria-label={`Reaksi ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setPilihEmoji((v) => !v)}
        aria-label="Beri reaksi"
        className={`grid h-6 w-6 place-items-center rounded-full transition ${gelap ? "text-white/80 hover:bg-white/15" : "text-muted hover:bg-white hover:text-ink"}`}
      >
        <SmilePlus size={13} />
      </button>
      <button
        type="button"
        onClick={() => setBuka((v) => !v)}
        aria-label="Aksi pesan lainnya"
        aria-expanded={buka}
        className={`grid h-6 w-6 place-items-center rounded-full transition ${gelap ? "text-white/80 hover:bg-white/15" : "text-muted hover:bg-white hover:text-ink"}`}
      >
        <MoreHorizontal size={13} />
      </button>
      {buka && (
        <>
          <button type="button" className="fixed inset-0 z-10 cursor-default" aria-hidden tabIndex={-1} onClick={() => setBuka(false)} />
          <div className={`absolute z-20 top-7 w-48 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-xl ${gelap ? "right-0" : "left-0"}`}>
            {tombol(props.onBalas, "Balas", Reply)}
            {tombol(props.onTeruskan, "Teruskan", Forward)}
            {pesan.dipin
              ? tombol(props.onLepasSematan, props.bolehLepasSematan ? "Lepas sematan" : "Lepas sematan (admin)", PinOff)
              : tombol(props.onSematkan, "Sematkan", Pin)}
            {!pesan.lampiran.length && tombol(props.onSalin, "Salin teks", Copy)}
            {props.bolehEdit && tombol(props.onEdit, "Edit", Pencil)}
            {props.bolehTarik && tombol(props.onTarik, "Tarik untuk semua", Trash2)}
            {tombol(props.onHapusSaya, "Hapus untuk saya", EyeOff)}
          </div>
        </>
      )}
    </div>
  );
}
