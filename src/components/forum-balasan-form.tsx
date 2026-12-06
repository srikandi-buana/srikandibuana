"use client";

import { useActionState } from "react";
import { buatBalasan, type ForumActionState } from "@/app/actions/forum";

/** Formulir balasan topik (halaman /forum/topik/[slug]). */
export function ForumBalasanForm({ topikSlug }: { topikSlug: string }) {
  const [state, action, pending] = useActionState<ForumActionState, FormData>(buatBalasan, {
    ok: false,
    message: "",
  });

  return (
    <form action={action} aria-busy={pending} className="space-y-3">
      <input type="hidden" name="topik_slug" value={topikSlug} />
      {state.message ? (
        <p role="status" className={`rounded-xl border px-4 py-2.5 text-[12.5px] font-semibold ${
          state.ok
            ? "border-[var(--sb-success)] bg-[var(--sb-success-bg)] text-[var(--sb-success)]"
            : "border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"
        }`}>
          {state.message}
        </p>
      ) : null}
      <textarea
        name="isi"
        required
        minLength={2}
        maxLength={8000}
        rows={4}
        placeholder="Tulis balasan Anda…"
        className="w-full rounded-xl border border-[var(--sb-border-strong)] bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink placeholder:text-muted focus:border-primary-600 focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-full bg-[var(--sb-primary-700)] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[var(--sb-primary-800)] disabled:opacity-60"
      >
        {pending ? "Mengirim…" : "Kirim Balasan"}
      </button>
    </form>
  );
}
