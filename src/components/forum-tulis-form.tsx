"use client";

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
          className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13.5px] text-ink focus:border-primary-600 focus:outline-none"
        >
          {kategori.map((k) => (
            <option key={k.slug} value={k.slug}>{k.nama}</option>
          ))}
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
          className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-muted focus:border-primary-600 focus:outline-none"
        />
      </div>
      <div>
        <label htmlFor="isi" className="mb-1.5 block text-[12.5px] font-bold text-ink">Isi diskusi</label>
        <textarea
          id="isi"
          name="isi"
          required
          minLength={10}
          maxLength={8000}
          rows={7}
          placeholder="Ceritakan pertanyaan atau pengalaman Anda…"
          className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink placeholder:text-muted focus:border-primary-600 focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-6 py-3 text-[13.5px] font-bold text-white hover:bg-[var(--sb-primary-800)] disabled:opacity-60"
      >
        {pending ? "Mengirim…" : "Kirim Diskusi"}
      </button>
    </form>
  );
}
