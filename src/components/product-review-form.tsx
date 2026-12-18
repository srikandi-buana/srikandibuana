"use client";

import { useActionState } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { submitProductReview, type ProductReviewState } from "@/app/actions/public-product-reviews";

const initial: ProductReviewState = { ok: false, message: "" };

/**
 * Formulir ulasan publik untuk halaman produk: tanpa login, honeypot
 * anti-bot, dan status kirim mengikuti hasil moderasi (belum tayang dulu).
 */
export function ProductReviewForm({ slug, productName }: { slug: string; productName: string }) {
  const [state, action, pending] = useActionState(submitProductReview, initial);

  if (state.ok) {
    return (
      <div>
        <CheckCircle2 className="text-[var(--sb-success)]" size={26} />
        <h3 className="mt-2 font-display text-[18px] font-semibold text-ink">
          Terima kasih, {state.nama}.
        </h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink2">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="relative space-y-3.5">
      <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <input type="hidden" name="slug" value={slug} />
      {state.message && !state.ok ? (
        <p role="alert" className="rounded-sb-sm border border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12px] text-[var(--sb-danger)]">
          {state.message}
        </p>
      ) : null}
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="ulasan-nama" className="mb-1 block text-[12px] font-semibold text-ink2">
            Nama <span className="text-[var(--sb-danger)]">*</span>
          </label>
          <input id="ulasan-nama" name="nama" required minLength={2} maxLength={80} className="sb-input" placeholder="Nama Anda" autoComplete="name" />
        </div>
        <div>
          <label htmlFor="ulasan-kontak" className="mb-1 block text-[12px] font-semibold text-ink2">
            Kontak (opsional)
          </label>
          <input id="ulasan-kontak" name="kontak" maxLength={200} className="sb-input" placeholder="Email atau nomor WhatsApp" />
        </div>
      </div>
      <div>
        <span className="mb-1 block text-[12px] font-semibold text-ink2">
          Penilaian <span className="text-[var(--sb-danger)]">*</span>
        </span>
        <div className="flex items-center gap-1.5">
          <Star size={15} className="text-muted" aria-hidden="true" />
          <select name="rating" required defaultValue="" className="sb-input max-w-[140px]" aria-label="Penilaian bintang">
            <option value="" disabled>
              Pilih…
            </option>
            {[5, 4, 3, 2, 1].map((bintang) => (
              <option key={bintang} value={bintang}>
                {bintang} dari 5
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="ulasan-isi" className="mb-1 block text-[12px] font-semibold text-ink2">
          Ulasan untuk {productName} <span className="text-[var(--sb-danger)]">*</span>
        </label>
        <textarea
          id="ulasan-isi"
          name="isi"
          required
          minLength={2}
          maxLength={1000}
          rows={4}
          className="sb-input"
          placeholder="Ceritakan pengalaman Anda membeli atau memakai produk ini…"
        />
        <p className="mt-1 text-[11px] text-muted2">
          Ulasan tayang setelah dimoderasi. Maksimal 1.000 karakter.
        </p>
      </div>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-11">
        {pending ? "Mengirim…" : "Kirim ulasan"}
      </button>
    </form>
  );
}
