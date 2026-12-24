"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, X } from "lucide-react";
import { FileUploadField } from "@/components/file-upload-field";

/**
 * Dialog Unggah Dokumen — mandat Document Center §D & arahan redesign §3C:
 * formulir unggah TIDAK lagi menjadi elemen visual terbesar sepanjang waktu;
 * unggahan dilakukan lewat dialog yang jelas alurnya. Validasi tipe/ukuran/
 * keamanan sepenuhnya tetap di server (/api/files) — komponen ini hanya kulit.
 */
export function DocumentUploadDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sb-primary)] px-4 text-[12px] font-bold text-white shadow-[0_10px_24px_-14px_rgba(12,49,27,.7)] transition hover:brightness-110"
      >
        <CloudUpload size={15} aria-hidden /> Unggah Dokumen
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
            aria-label="Unggah dokumen"
            tabIndex={-1}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-white p-5 shadow-2xl outline-none sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-bold text-ink">Unggah dokumen</h2>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  Empat langkah singkat — validasi jenis, ukuran, dan keamanan dilakukan server.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup dialog unggah"
                className="grid h-8 w-8 place-items-center rounded-lg border border-line text-ink2 transition hover:bg-paper"
              >
                <X size={14} />
              </button>
            </div>
            <ol className="mt-3 grid grid-cols-2 gap-1.5 text-[10px] font-semibold text-muted2 sm:grid-cols-4">
              <li className="rounded-lg bg-[var(--sb-primary-50)] px-2 py-1.5 text-primary-800">1 · Pilih berkas</li>
              <li className="rounded-lg bg-paper px-2 py-1.5">2 · Judul & deskripsi</li>
              <li className="rounded-lg bg-paper px-2 py-1.5">3 · Klasifikasi & lingkup</li>
              <li className="rounded-lg bg-paper px-2 py-1.5">4 · Simpan (validasi server)</li>
            </ol>
            <div className="mt-4">
              <FileUploadField
                name="asset_id"
                label="Pilih dokumen"
                scopeKind="self"
                category="document"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.odt,.ods,.odp,.zip"
                documentCenter
                refreshOnSuccess
                onUploaded={() => router.refresh()}
              />
            </div>
            <p className="mt-3 rounded-lg border border-line bg-paper px-3 py-2 text-[10px] leading-relaxed text-muted2">
              Maksimal 3 MiB · dokumen PDF/Office/ODF/CSV/ZIP · gambar & video dikelola melalui Galeri ·
              kontainer ZIP divalidasi strukturnya (validasi struktur, bukan antivirus) · berkas identik
              (sha256) terdeteksi sebagai duplikat · tersimpan privat di ruang Anda.
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
