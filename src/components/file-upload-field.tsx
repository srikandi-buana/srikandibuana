"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CloudUpload, LoaderCircle, XCircle } from "lucide-react";

interface FileUploadFieldProps {
  name: string;
  label?: string;
  required?: boolean;
  scopeKind?: "self" | "field" | "organization";
  category?: string;
  accept?: string;
  refreshOnSuccess?: boolean;
  onUploaded?: (assetId: string) => void;
  /**
   * Mandat Document Center T1: mode Pusat Dokumen — hanya berkas dokumen
   * (PDF/DOCX/XLSX/PPTX), plus input klasifikasi + judul + deskripsi. Server
   * tetap memvalidasi ulang (klien bukan penjaga keamanan).
   */
  documentCenter?: boolean;
}

export function FileUploadField({
  name,
  label = "Pilih berkas",
  required = false,
  scopeKind = "organization",
  category = "document",
  accept = ".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx,.mp4",
  refreshOnSuccess = false,
  onUploaded,
  documentCenter = false,
}: FileUploadFieldProps) {
  const router = useRouter();
  const [assetId, setAssetId] = useState("");
  const [documentClass, setDocumentClass] = useState("anggota");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [state, setState] = useState<"idle" | "uploading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleChange(file?: File) {
    setAssetId("");
    setMessage("");
    if (!file) { setState("idle"); return; }
    const form = new FormData();
    form.set("file", file);
    form.set("scope_kind", scopeKind);
    form.set("category", category);
    if (documentCenter) {
      form.set("context", "dokumen");
      form.set("document_class", documentClass);
      form.set("title", title);
      form.set("description", description);
    }
    setState("uploading");
    try {
      const readinessResponse = await fetch("/api/files", { method: "GET", cache: "no-store" });
      const readiness = await readinessResponse.json() as { ready?: boolean; error?: string };
      if (!readinessResponse.ok || readiness.ready !== true) {
        throw new Error(readiness.error || "Layanan penyimpanan belum siap.");
      }

      const response = await fetch("/api/files", { method: "POST", body: form, cache: "no-store" });
      const payload = await response.json() as { id?: string; error?: string; message?: string };
      if (!response.ok || !payload.id) throw new Error(payload.error || "Unggahan gagal.");
      setAssetId(payload.id);
      onUploaded?.(payload.id);
      setState("success");
      setMessage(payload.message || "Berkas berhasil diunggah.");
      if (refreshOnSuccess) router.refresh();
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Unggahan gagal.");
    }
  }

  const fieldId = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-[11.5px] font-semibold text-ink2">{label}</label>
      <input
        id={fieldId}
        type="file"
        accept={accept}
        required={required}
        disabled={state === "uploading"}
        onChange={(event) => void handleChange(event.target.files?.[0])}
        className="sb-input !h-auto py-2 text-[10.5px]"
      />
      <input type="hidden" name={name} value={assetId} />
      {documentCenter ? (
        <div className="space-y-2 rounded-[10px] border border-line bg-paper p-2.5">
          <div>
            <label htmlFor={fieldId + "-kelas"} className="mb-1 block text-[10.5px] font-semibold text-ink2">Klasifikasi dokumen</label>
            <select id={fieldId + "-kelas"} value={documentClass} onChange={(event) => setDocumentClass(event.target.value)} disabled={state === "uploading"} className="sb-input w-full text-[11px]">
              <option value="anggota">Anggota — dapat diakses anggota sesuai hak</option>
              <option value="internal">Arsip Internal — pengurus/petugas berwenang</option>
              <option value="publik">Publik — baru tampil setelah alur persetujuan (T3)</option>
            </select>
            <p className="mt-1 text-[9.5px] leading-relaxed text-muted2">Kelas Mitra menyusul setelah ruang kerja mitra ditetapkan. Klasifikasi adalah label; hak akses tetap ditegakkan server.</p>
          </div>
          <div>
            <label htmlFor={fieldId + "-judul"} className="mb-1 block text-[10.5px] font-semibold text-ink2">Judul dokumen (opsional)</label>
            <input id={fieldId + "-judul"} type="text" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} disabled={state === "uploading"} placeholder="Judul yang mudah ditemukan" className="sb-input w-full text-[11px]" />
          </div>
          <div>
            <label htmlFor={fieldId + "-deskripsi"} className="mb-1 block text-[10.5px] font-semibold text-ink2">Deskripsi singkat (opsional)</label>
            <textarea id={fieldId + "-deskripsi"} value={description} maxLength={2000} rows={2} onChange={(event) => setDescription(event.target.value)} disabled={state === "uploading"} className="sb-input w-full text-[11px]" />
          </div>
        </div>
      ) : null}
      {state === "uploading" ? (
        <p className="flex items-center gap-1.5 text-[10px] text-muted"><LoaderCircle size={12} className="animate-spin" /> Mengunggah ke penyimpanan aman…</p>
      ) : null}
      {state === "success" ? (
        <p className="flex items-center gap-1.5 text-[10px] text-emerald-700"><CheckCircle2 size={12} /> {message}</p>
      ) : null}
      {state === "error" ? (
        <p className="flex items-center gap-1.5 text-[10px] text-rose-700"><XCircle size={12} /> {message}</p>
      ) : null}
      <p className="text-[10px] text-muted2">{documentCenter
        ? "Maksimal 3 MiB · dokumen PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ODT/ODS/ODP, CSV, atau ZIP · gambar & video melalui Galeri · kontainer ZIP divalidasi strukturnya · disimpan privat."
        : "Maksimal 3 MiB · PDF, gambar, Office, atau MP4 · disimpan privat di Cloudinary."}</p>
    </div>
  );
}
