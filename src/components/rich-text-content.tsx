import { looksLikeRichHtml, sanitizeRichHtml } from "@/lib/rich-text";

/** Kelas tipografi bersama — dipakai perender DAN area ketik editor
 *  supaya yang dilihat saat menulis sama dengan hasil cetak/tampil. */
export const RICH_TEXT_PROSE_CLASS =
  "[&_a]:text-primary-700 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-paper [&_code]:px-1 [&_h2]:mb-1.5 [&_h2]:mt-3 [&_h2]:text-[15px] [&_h2]:font-bold [&_h2]:text-ink [&_h3]:mb-1 [&_h3]:mt-2.5 [&_h3]:text-[13.5px] [&_h3]:font-bold [&_h3]:text-ink [&_h4]:mb-1 [&_h4]:mt-2 [&_h4]:text-[13px] [&_h4]:font-bold [&_h4]:text-ink [&_hr]:my-3 [&_hr]:border-line [&_li]:text-[13.5px] [&_li]:leading-relaxed [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_p]:text-[13.5px] [&_p]:leading-relaxed [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-paper [&_pre]:p-2.5 [&_pre]:text-[12px] [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5";

/**
 * Perender satu-satunya untuk konten WYSIWYG.
 *
 * Prinsip keamanan: HTML TIDAK PERNAH dirender mentah. Semua nilai disaring
 * lewat daftar izin di `src/lib/rich-text.ts` sebelum masuk DOM. Konten lama
 * yang masih teks biasa tetap tampil seperti dulu (paragraf pre-wrap).
 */
export function RichTextContent({
  value,
  className = "",
  emptyText,
  flat = false,
}: {
  value: string | null | undefined;
  className?: string;
  emptyText?: string;
  /** Tanpa kelas tipografi — untuk lembar cetak yang bergaya CSS sendiri. */
  flat?: boolean;
}) {
  if (!value || !value.trim()) {
    return emptyText ? (
      <p className={`whitespace-pre-wrap text-muted ${className}`}>{emptyText}</p>
    ) : null;
  }
  if (looksLikeRichHtml(value)) {
    return (
      <div
        className={`sb-rich-text ${flat ? "" : RICH_TEXT_PROSE_CLASS} ${className}`}
        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(value) }}
      />
    );
  }
  return (
    <p className={`whitespace-pre-wrap text-[13.5px] leading-relaxed ${className}`}>{value}</p>
  );
}
