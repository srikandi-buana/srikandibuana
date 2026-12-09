"use client";

import { RichTextEditor } from "@/components/rich-text-editor";
import { ModalForm } from "@/components/modal-form";

import { useActionState } from "react";
import { PencilLine, Plus } from "lucide-react";
import { buatTopik, type ForumActionState } from "@/app/actions/forum";

/**
 * Formulir topik baru — dipakai popup "Mulai Diskusi" (pola baku ModalForm).
 * Sukses = redirect ke halaman topik (membuka feed kembali segar); galat
 * ditampilkan di dalam dialog.
 */
export function ForumTulisForm({
  kategori,
}: {
  kategori: { slug: string; nama: string }[];
}) {
  const [state, action, pending] = useActionState<ForumActionState, FormData>(buatTopik, {
    ok: false,
    message: "",
  });

  return (
    <form action={action} aria-busy={pending} className="space-y-4">
      {state.message ? (
        <p role="status" className="rounded-xl border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-4 py-2.5 text-[12.5px] font-semibold text-[var(--sb-danger)]">
          {state.message}
        </p>
      ) : null}
      <div>
        <label htmlFor="kategori" className="mb-1.5 block text-[12.5px] font-bold text-ink">Kategori</label>
        <select
          id="kategori"
          name="kategori"
          required
          className="sb-input"
        >
          {kategori.map((k) => (
            <option key={k.slug} value={k.slug}>{k.nama}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="jenis" className="mb-1.5 block text-[12.5px] font-bold text-ink">Jenis topik</label>
        <select id="jenis" name="jenis" required className="sb-input">
          <option value="diskusi">Diskusi — tanya jawab dan pengalaman</option>
          <option value="pengetahuan">Pengetahuan — berbagi ilmu dan praktik</option>
          <option value="kolaborasi">Kolaborasi — ajakan kerja bersama</option>
        </select>
      </div>
      <div>
        <label htmlFor="judul" className="mb-1.5 block text-[12.5px] font-bold text-ink">Judul diskusi</label>
        <input
          id="judul"
          name="judul"
          type="text"
          required
          minLength={8}
          maxLength={160}
          placeholder="Contoh: Cara membuat pupuk organik cair dari limbah dapur?"
          className="sb-input"
        />
      </div>
      <div>
        <label htmlFor="isi" className="mb-1.5 block text-[12.5px] font-bold text-ink">Isi diskusi</label>
        <RichTextEditor
          id="isi"
          name="isi"
          required
          minLength={10}
          maxLength={8000}
          rows={7}
          placeholder="Ceritakan pertanyaan atau pengalaman Anda…"
          className="w-full"
         />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="sb-btn sb-btn-primary"
      >
        {pending ? "Mengirim…" : "Kirim Diskusi"}
      </button>
    </form>
  );
}

/**
 * ForumTulisPopup — popup "Mulai Diskusi" (2026-12-09): satu pintu input topik
 * baru di atas dialog global ModalForm. Dua bentuk pemicu:
 * - `button` (bawaan): tombol standar sb-btn;
 * - `composer`: bar komposer gaya feed (input pemantik + tombol Posting).
 */
export function ForumTulisPopup({
  kategori,
  variant = "button",
  triggerLabel,
  triggerIcon,
  triggerTone = "primary",
  triggerClassName,
  nama,
}: {
  kategori: { slug: string; nama: string }[];
  variant?: "button" | "composer";
  triggerLabel?: string;
  triggerIcon?: React.ReactNode;
  triggerTone?: "primary" | "accent" | "outline" | "ghost";
  triggerClassName?: string;
  /** Nama pengguna untuk bar komposer. */
  nama?: string;
}) {
  return (
    <ModalForm
      title="Mulai Diskusi"
      subtitle={
        nama
          ? `Anda berdiskusi sebagai ${nama}. Sampaikan pertanyaan atau pengalaman Anda untuk komunitas.`
          : "Diskusi terbuka untuk Kontributor (anggota komunitas). Setelah mengirim, Anda otomatis tercatat sebagai Anggota Komunitas."
      }
      renderTrigger={(open) =>
        variant === "composer" ? (
          <>
            <button
              type="button"
              onClick={open}
              className="sb-input flex min-h-[42px] flex-1 cursor-text items-center px-3.5 text-left text-[12.5px] text-muted"
            >
              {triggerLabel ?? "Mulai topik diskusi baru…"}
            </button>
            <span className="rounded-full border border-line px-2.5 py-1 text-[10.5px] font-semibold text-muted">
              Publik
            </span>
            <button type="button" onClick={open} className="sb-btn sb-btn-primary min-h-9">
              <PencilLine size={14} aria-hidden /> Posting
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={open}
            className={triggerClassName ?? `sb-btn sb-btn-${triggerTone}`}
          >
            {triggerIcon ?? <Plus size={14} aria-hidden />} {triggerLabel ?? "Tulis Topik"}
          </button>
        )
      }
    >
      <ForumTulisForm kategori={kategori} />
    </ModalForm>
  );
}
