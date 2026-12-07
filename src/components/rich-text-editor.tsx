"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { RICH_TEXT_PROSE_CLASS } from "@/components/rich-text-content";
import { toRichHtml } from "@/lib/rich-text";

/**
 * Editor WYSIWYG (Tiptap) pengganti textarea untuk kolom teks panjang.
 *
 * Dua mode:
 * - Form: `name` + `defaultValue` → nilai HTML dikirim lewat input tersembunyi,
 *   aksi server tetap menerima FormData dengan nama field yang sama.
 * - Terkontrol: `value` + `onChange` (untuk editor Studio yang memakai state).
 *
 * Tombol toolbar selalu `type="button"` supaya tidak pernah men-submit form.
 */
export function RichTextEditor({
  name,
  id,
  defaultValue = "",
  value,
  onChange,
  required = false,
  minLength,
  maxLength,
  placeholder,
  className = "",
  rows = 6,
}: {
  name?: string;
  id?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (html: string) => void;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  className?: string;
  rows?: number;
}) {
  const terkontrol = typeof value === "string" && typeof onChange === "function";
  const awal = useRef(toRichHtml(terkontrol ? (value ?? "") : (defaultValue ?? "")));
  const [html, setHtml] = useState(awal.current === "<p></p>" ? "" : awal.current);
  const [galat, setGalat] = useState<string | null>(null);
  const [siklus, setSiklus] = useState(0);
  const sinkronNilai = useRef(value ?? "");

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true },
      }),
    ],
    content: awal.current,
    editorProps: {
      attributes: {
        class: `${RICH_TEXT_PROSE_CLASS} px-3 py-2.5 focus:outline-none`,
        style: `min-height: ${Math.max(80, rows * 22)}px`,
        "aria-label": placeholder ?? "Isi teks",
      },
    },
    onUpdate: ({ editor: e }) => {
      const keluaran = e.isEmpty ? "" : e.getHTML();
      setHtml(keluaran);
      if (terkontrol) {
        sinkronNilai.current = keluaran;
        onChange!(keluaran);
      }
      setGalat(null);
      setSiklus((n) => n + 1);
    },
    onSelectionUpdate: () => setSiklus((n) => n + 1),
    onTransaction: () => setSiklus((n) => n + 1),
  });

  // Sinkron nilai terkontrol dari luar (mis. reset/konten awal Studio).
  useEffect(() => {
    if (!editor || !terkontrol) return;
    if (value !== sinkronNilai.current) {
      sinkronNilai.current = value ?? "";
      editor.commands.setContent(toRichHtml(value ?? ""), { emitUpdate: false });
      setHtml(value ?? "");
    }
  }, [editor, terkontrol, value]);

  // Validasi required/minLength saat form disubmit (input tersembunyi tidak
  // memicu validasi bawaan browser, jadi kita lakukan sendiri di sini).
  useEffect(() => {
    if (!editor || !name || (!required && !minLength)) return;
    const form = editor.view.dom.closest("form");
    if (!form) return;
    const onSubmit = (event: Event) => {
      const isi = editor.isEmpty ? "" : editor.getText().trim();
      const pesan =
        required && !isi
          ? "Bagian ini wajib diisi."
          : minLength && isi.length > 0 && isi.length < minLength
            ? `Isi minimal ${minLength} karakter.`
            : maxLength && isi.length > maxLength
              ? `Isi maksimal ${maxLength} karakter.`
              : null;
      if (pesan) {
        event.preventDefault();
        event.stopPropagation();
        setGalat(pesan);
        editor.commands.focus();
      }
    };
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, [editor, name, required, minLength, maxLength]);

  if (!editor) {
    return (
      <div
        className={`sb-input animate-pulse border border-line bg-paper ${className}`}
        style={{ minHeight: Math.max(80, rows * 22) }}
        aria-hidden="true"
      />
    );
  }

  const tombol = (
    label: string,
    aktif: boolean,
    jalan: () => void,
    isi: React.ReactNode,
  ) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      aria-pressed={aktif}
      onClick={(event) => {
        event.preventDefault();
        jalan();
      }}
      className={`inline-flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-[11px] font-semibold transition-colors ${
        aktif ? "bg-primary-700 text-white" : "text-ink2 hover:bg-white hover:text-ink"
      }`}
    >
      {isi}
    </button>
  );

  const panjangTeks = editor.getText().length;
  const lewatBatas = Boolean(maxLength && panjangTeks > maxLength);

  return (
    <div className={className}>
      <div
        className={`overflow-hidden rounded-lg border bg-white transition-colors ${
          galat ? "border-red-400" : "border-line focus-within:border-primary-700"
        }`}
      >
        <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-paper/60 px-1.5 py-1">
          {tombol("Tebal", editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), <span className="font-bold">B</span>)}
          {tombol("Miring", editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), <span className="italic">I</span>)}
          {tombol("Coret", editor.isActive("strike"), () => editor.chain().focus().toggleStrike().run(), <span className="line-through">S</span>)}
          {tombol("Garis bawah", editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run(), <span className="underline">U</span>)}
          <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
          {tombol("Judul besar", editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), "H2")}
          {tombol("Judul kecil", editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), "H3")}
          <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
          {tombol("Daftar butir", editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), "••")}
          {tombol("Daftar nomor", editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), "1.")}
          {tombol("Kutipan", editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), "❝")}
          {tombol("Kode", editor.isActive("code"), () => editor.chain().focus().toggleCode().run(), "</>")}
          {tombol("Garis pemisah", false, () => editor.chain().focus().setHorizontalRule().run(), "—")}
          <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
          {tombol("Urungkan", false, () => editor.chain().focus().undo().run(), "↶")}
          {tombol("Ulangi", false, () => editor.chain().focus().redo().run(), "↷")}
        </div>
        <div className="relative">
          {editor.isEmpty && placeholder ? (
            <p className="pointer-events-none absolute left-3 top-2.5 text-[13.5px] text-muted2">
              {placeholder}
            </p>
          ) : null}
          <EditorContent editor={editor} />
        </div>
      </div>
      <div className="mt-1 flex items-start justify-between gap-2">
        {galat ? (
          <p role="alert" className="text-[11px] font-semibold text-danger">
            {galat}
          </p>
        ) : (
          <span />
        )}
        {maxLength ? (
          <p className={`text-[10px] ${lewatBatas ? "font-semibold text-danger" : "text-muted"}`}>
            {panjangTeks}/{maxLength}
          </p>
        ) : null}
      </div>
      {name ? <input type="hidden" name={name} value={html} readOnly data-rich-text="true" /> : null}
    </div>
  );
}
