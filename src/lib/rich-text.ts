import sanitizeHtmlLib from "sanitize-html";

/**
 * Format WYSIWYG (Tiptap) disimpan sebagai HTML ringan yang sudah disanitasi.
 * Prinsip lama "tanpa HTML mentah" tetap berlaku: satu-satunya lintasan render
 * HTML ada di komponen RichTextContent yang selalu menyaring lewat daftar izin
 * di bawah ini. Tidak ada atribut gaya/kelas, tidak ada gambar, tidak ada skrip.
 */
export const RICH_TEXT_SANITIZE_OPTIONS: sanitizeHtmlLib.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "strike",
    "h2",
    "h3",
    "h4",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "hr",
    "a",
  ],
  allowedAttributes: {
    a: ["href"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtmlLib.simpleTransform("a", {
      rel: "noopener noreferrer",
      target: "_blank",
    }),
  },
  disallowedTagsMode: "discard",
  enforceHtmlBoundary: true,
};

/** Bersihkan HTML editor dari apa pun yang tidak ada di daftar izin. */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtmlLib(html, RICH_TEXT_SANITIZE_OPTIONS);
}

/** Deteksi kasar apakah nilai berupa HTML hasil editor (bukan teks biasa lama). */
export function looksLikeRichHtml(value: string | null | undefined): boolean {
  if (!value) return false;
  return /<[a-z][\s\S]*>/i.test(value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Konversi teks biasa (konten lama) menjadi HTML paragraf:
 * blok dipisah baris kosong, baris di dalam blok menjadi <br>.
 */
export function plainTextToRichHtml(text: string | null | undefined): string {
  if (!text) return "";
  const blok = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return blok
    .map((bagian) => {
      const baris = bagian
        .split("\n")
        .map((b) => escapeHtml(b))
        .join("<br>");
      return `<p>${baris}</p>`;
    })
    .join("");
}

/** Migrasi aman dua arah: HTML dibiarkan, teks biasa dikonversi. */
export function toRichHtml(value: string | null | undefined): string {
  if (!value) return "";
  return looksLikeRichHtml(value) ? sanitizeRichHtml(value) : plainTextToRichHtml(value);
}

/** Potongan teks polos dari HTML — untuk kartu, tabel, dan email. */
export function excerptFromRichHtml(
  value: string | null | undefined,
  panjangMaks = 160,
): string {
  if (!value) return "";
  const polos = looksLikeRichHtml(value)
    ? sanitizeRichHtml(value)
        .replace(/<\/(p|h2|h3|h4|li|blockquote|pre)>/g, "\n")
        .replace(/<br\s*\/?>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/\n+/g, " ")
        .trim()
    : value.replace(/\s+/g, " ").trim();
  return polos.length > panjangMaks ? `${polos.slice(0, panjangMaks - 1).trimEnd()}…` : polos;
}
