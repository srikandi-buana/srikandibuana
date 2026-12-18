"use client";

import { RichTextEditor } from "@/components/rich-text-editor";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { saveTrainingTutorial, deleteTrainingTutorial, type TrainingTutorialState } from "@/app/actions/training-tutorials";

export interface TutorialRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  video_url: string | null;
  duration_label: string | null;
  category_label: string | null;
  status: string;
  updated_at: string;
}

const emptyState: TrainingTutorialState = { ok: false, message: "" };

const statusLabel: Record<string, string> = {
  draft: "Draf",
  published: "Tayang",
  archived: "Arsip",
};

/**
 * Pengelola tutorial & video pembelajaran (Studio). Daftar + formulir
 * buat/ubah + hapus; keputusan tayang mengikuti status tutorial.
 */
export function TutorialsManager({ tutorials }: { tutorials: TutorialRow[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<TutorialRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<TutorialRow | null>(null);
  const [saveState, saveAction, savePending] = useActionState(saveTrainingTutorial, emptyState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteTrainingTutorial, emptyState);

  const bukaBuat = () => {
    setEditing(null);
    setMode("create");
    setDeleteFor(null);
  };
  const bukaUbah = (row: TutorialRow) => {
    setEditing(row);
    setMode("edit");
    setDeleteFor(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[19px] font-semibold text-ink">Daftar tutorial</h2>
          <p className="mt-1 text-[12px] text-muted">
            {tutorials.length} tutorial tercatat · tayang = tampil di halaman publik /tutorial.
          </p>
        </div>
        <button type="button" onClick={bukaBuat} className="sb-btn sb-btn-primary min-h-11">
          Tutorial baru
        </button>
      </div>

      {saveState.message ? (
        <p role="status" className={`rounded-sb-sm border px-3 py-2 text-[12px] ${saveState.ok ? "border-line bg-paper text-ink2" : "border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"}`}>
          {saveState.message}
        </p>
      ) : null}
      {deleteState.message ? (
        <p role="status" className={`rounded-sb-sm border px-3 py-2 text-[12px] ${deleteState.ok ? "border-line bg-paper text-ink2" : "border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"}`}>
          {deleteState.message}
        </p>
      ) : null}

      {mode ? (
        <form action={saveAction} className="rounded-[14px] border border-line bg-white p-4 sm:p-5">
          <h3 className="font-display text-[16px] font-semibold text-ink">
            {mode === "create" ? "Tutorial baru" : `Ubah: ${editing?.title ?? ""}`}
          </h3>
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="tut-judul" className="mb-1 block text-[12px] font-semibold text-ink2">Judul <span className="text-[var(--sb-danger)]">*</span></label>
              <input id="tut-judul" name="judul" required minLength={3} maxLength={160} className="sb-input" defaultValue={editing?.title ?? ""} />
            </div>
            <div>
              <label htmlFor="tut-slug" className="mb-1 block text-[12px] font-semibold text-ink2">Alamat (slug) <span className="text-[var(--sb-danger)]">*</span></label>
              <input id="tut-slug" name="slug" required minLength={2} maxLength={80} className="sb-input" placeholder="panduan-menanam-bawang" defaultValue={editing?.slug ?? ""} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="tut-ringkasan" className="mb-1 block text-[12px] font-semibold text-ink2">Ringkasan</label>
              <input id="tut-ringkasan" name="ringkasan" maxLength={300} className="sb-input" defaultValue={editing?.summary ?? ""} />
            </div>
            <div>
              <label htmlFor="tut-video" className="mb-1 block text-[12px] font-semibold text-ink2">Tautan video (YouTube/Vimeo)</label>
              <input id="tut-video" name="video_url" maxLength={500} className="sb-input" placeholder="https://youtu.be/…" defaultValue={editing?.video_url ?? ""} />
            </div>
            <div>
              <label htmlFor="tut-durasi" className="mb-1 block text-[12px] font-semibold text-ink2">Durasi</label>
              <input id="tut-durasi" name="durasi" maxLength={40} className="sb-input" placeholder="12 menit" defaultValue={editing?.duration_label ?? ""} />
            </div>
            <div>
              <label htmlFor="tut-kategori" className="mb-1 block text-[12px] font-semibold text-ink2">Kategori</label>
              <input id="tut-kategori" name="kategori" maxLength={120} className="sb-input" placeholder="Pertanian" defaultValue={editing?.category_label ?? ""} />
            </div>
            <div>
              <label htmlFor="tut-status" className="mb-1 block text-[12px] font-semibold text-ink2">Status</label>
              <select id="tut-status" name="status" className="sb-input" defaultValue={editing?.status ?? "draft"}>
                <option value="draft">Draf</option>
                <option value="published">Tayang</option>
                <option value="archived">Arsip</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] font-semibold text-ink2">Isi tutorial <span className="text-[var(--sb-danger)]">*</span></label>
              <RichTextEditor name="isi" required rows={10} maxLength={50000} defaultValue={editing?.body ?? ""} className="w-full" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" disabled={savePending} className="sb-btn sb-btn-primary min-h-11">
              {savePending ? "Menyimpan…" : "Simpan tutorial"}
            </button>
            <button type="button" onClick={() => setMode(null)} className="sb-btn sb-btn-outline min-h-11">
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {deleteFor ? (
        <form action={deleteAction} className="rounded-[14px] border border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] p-4">
          <p className="text-[12.5px] text-[var(--sb-danger)]">
            Hapus tutorial “{deleteFor.title}”? Tindakan ini tidak dapat dibatalkan.
          </p>
          <input type="hidden" name="id" value={deleteFor.id} />
          <input type="hidden" name="judul" value={deleteFor.title} />
          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={deletePending} className="sb-btn sb-btn-primary min-h-11">
              {deletePending ? "Menghapus…" : "Ya, hapus"}
            </button>
            <button type="button" onClick={() => setDeleteFor(null)} className="sb-btn sb-btn-outline min-h-11">
              Batal
            </button>
          </div>
        </form>
      ) : null}

      <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
        <table className="min-w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-line bg-paper text-[10px] font-bold uppercase tracking-wide text-muted">
              <th className="px-4 py-3">Judul</th>
              <th className="px-4 py-3">Kategori</th>
              <th className="px-4 py-3">Video</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Tindakan</th>
            </tr>
          </thead>
          <tbody>
            {tutorials.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  Belum ada tutorial. Tekan “Tutorial baru” untuk membuat konten pertama.
                </td>
              </tr>
            ) : (
              tutorials.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-b-0">
                  <td className="max-w-[280px] px-4 py-3">
                    <div className="font-semibold text-ink">{row.title}</div>
                    <div className="mt-0.5 text-[10.5px] text-muted2">/tutorial/{row.slug}</div>
                  </td>
                  <td className="px-4 py-3">{row.category_label ?? "—"}</td>
                  <td className="px-4 py-3">{row.video_url ? "Ada" : "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${row.status === "published" ? "bg-[var(--sb-success-bg)] text-[var(--sb-success)]" : row.status === "archived" ? "bg-paper text-muted" : "bg-[var(--sb-warning-bg)] text-[var(--sb-warning)]"}`}>
                      {statusLabel[row.status] ?? row.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => bukaUbah(row)} className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[11px]">
                        Ubah
                      </button>
                      <a href={`/tutorial/${row.slug}`} target="_blank" rel="noopener noreferrer" className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[11px]">
                        Lihat
                      </a>
                      <button type="button" onClick={() => setDeleteFor(row)} className="sb-btn sb-btn-outline !h-8 !px-2.5 text-[11px] text-[var(--sb-danger)]">
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] leading-relaxed text-muted">
        Perubahan tersimpan dengan jejak audit. Tautan video yang didukung untuk sematan langsung:
        YouTube dan Vimeo; sumber lain ditampilkan sebagai tautan biasa.
        <button type="button" onClick={() => router.refresh()} className="ml-1 underline">
          Muat ulang daftar
        </button>
      </p>
    </div>
  );
}
