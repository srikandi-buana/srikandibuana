"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle, Pencil, X } from "lucide-react";
import { renameDocumentMetadata } from "@/app/actions/document-metadata";

function SubmitRenameButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="sb-btn sb-btn-primary">
      {pending ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <Pencil size={14} aria-hidden />}
      {pending ? "Menyimpan…" : "Simpan judul"}
    </button>
  );
}

/**
 * Dialog untuk JUDUL metadata saja. Tombol tidak dirender bila migration
 * metadata belum aktif atau pengguna tidak memiliki guard yang sesuai.
 */
export function DocumentRenameDialog({
  fileId,
  fileName,
  currentTitle,
}: {
  fileId: string;
  fileName: string;
  currentTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ) ?? []).filter((element) => element.offsetParent !== null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        panelRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === panelRef.current)) {
        event.preventDefault();
        first.focus();
      } else if (!panelRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="sb-btn sb-btn-outline"
      >
        <Pencil size={14} aria-hidden /> Ubah judul
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-document-title"
            tabIndex={-1}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-white p-5 shadow-2xl outline-none sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="rename-document-title" className="text-[15px] font-bold text-ink">Ubah judul dokumen</h2>
                <p className="mt-1 break-words text-[11px] leading-relaxed text-muted">Berkas: {fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup dialog ubah judul"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-ink2 transition hover:bg-paper"
              >
                <X size={14} />
              </button>
            </div>
            <form action={renameDocumentMetadata} className="mt-4 space-y-3">
              <input type="hidden" name="fileId" value={fileId} />
              <div>
                <label htmlFor={`document-title-${fileId}`} className="sb-label mb-1">Judul dokumen</label>
                <input
                  id={`document-title-${fileId}`}
                  name="title"
                  type="text"
                  required
                  minLength={1}
                  maxLength={200}
                  defaultValue={currentTitle}
                  placeholder="Judul yang mudah ditemukan"
                  className="sb-input w-full"
                />
              </div>
              <p className="rounded-lg border border-line bg-paper px-3 py-2 text-[10.5px] leading-relaxed text-muted2">
                Hanya judul metadata yang diubah. Nama berkas, isi, klasifikasi, dan hak akses tetap tidak berubah.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="sb-btn sb-btn-ghost">Batal</button>
                <SubmitRenameButton />
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
