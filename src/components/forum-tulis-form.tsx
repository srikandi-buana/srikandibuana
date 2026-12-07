"use client";

import { RichTextEditor } from "@/components/rich-text-editor";

import { useActionState } from "react";
import { buatTopik, type ForumActionState } from "@/app/actions/forum";

/** Formulir topik baru (halaman /forum/tulis). */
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
