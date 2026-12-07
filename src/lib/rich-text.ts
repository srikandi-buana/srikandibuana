import sanitizeHtmlLib from "sanitize-html";

/**
 * Format WYSIWYG (Tiptap) disimpan sebagai HTML ringan yang sudah disanitasi.
 * Prinsip lama "tanpa HTML mentah" tetap berlaku: satu-satunya lintasan render
 * HTML ada di komponen RichTextContent yang selalu menyaring lewat daftar izin
 * di bawah ini. Tidak ada atribut gaya/kelas, tidak ada gambar, tidak ada skrip.
 */
const KELAS_GAMBAR = [
  "sb-fig",
  "sb-img-left",
  "sb-img-center",
  "sb-img-right",
  "sb-img-sm",
  "sb-img-md",
  "sb-img-lg",
];

/** Sumber gambar yang diizinkan: hanya rute gambar konten milik sistem. */
const POLA_SUMBER_GAMBAR = /^\/api\/public-media\/[0-9a-f-]{36}$/i;

export const RICH_TEXT_SANITIZE_OPTIONS = {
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
    "img",
    "figure",
    "figcaption",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  allowedAttributes: {
    a: ["href"],
    img: ["src", "alt", "title", "class", "data-caption"],
    figure: ["class"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedClasses: {
    img: KELAS_GAMBAR,
    figure: KELAS_GAMBAR,
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtmlLib.simpleTransform("a", {
      rel: "noopener noreferrer",
      target: "_blank",
    }),
    img: (_tagName: string, attribs: Record<string, string>) => {
      // Gambar hanya boleh dari rute media konten sistem — selain itu dibuang.
      if (!POLA_SUMBER_GAMBAR.test(attribs.src ?? "")) return { text: "" };
      return { tagName: "img", attribs };
    },
  },
  disallowedTagsMode: "discard",
  enforceHtmlBoundary: true,
} as unknown as sanitizeHtmlLib.IOptions;

/** Bersihkan HTML editor dari apa pun yang tidak ada di daftar izin. */
export function sanitizeRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  const bersih = sanitizeHtmlLib(html, RICH_TEXT_SANITIZE_OPTIONS);
  // Keterangan gambar (data-caption) diubah menjadi figure/figcaption
  // terstruktur; kelas tata letak dipindah ke figure supaya ikut membungkus.
  return bersih.replace(
    /<img\b([^>]*?)\sdata-caption="([^"]*)"([^>]*)>/gi,
    (_sel, a, keterangan, b) => {
      const atribut = `${a ?? ""}${b ?? ""}`.replace(/\s+/g, " ").trim();
      const kelasMatch = /\sclass="([^"]*)"/.exec(atribut);
      const kelas = kelasMatch ? ` ${kelasMatch[1]}` : "";
      const atributImg = kelasMatch ? atribut.replace(/\sclass="[^"]*"/, "") : atribut;
      return `<figure class="sb-fig${kelas}"><img ${atributImg}><figcaption>${keterangan}</figcaption></figure>`;
    },
  );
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
