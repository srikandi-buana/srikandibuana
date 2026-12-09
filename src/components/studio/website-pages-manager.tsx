"use client";

import { excerptFromRichHtml } from "@/lib/rich-text";
import { RichTextEditor } from "@/components/rich-text-editor";

import { useActionState, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, FileText, History, Pencil, Plus, Trash2 } from "lucide-react";
import { Btn, Modal } from "@/components/act";
import { Badge, EmptyState } from "@/components/ui";
import {
  saveWebsitePage,
  restoreWebsitePageRevision,
  deleteWebsitePage,
  type WebsitePagesState,
} from "@/app/actions/website-pages";

export interface WebsiteRevisionRow {
  revision: number;
  title: string;
  status: "draft" | "published";
  changeNote: string | null;
  restoredFrom: number | null;
  author: string | null;
  createdAt: string;
  preview: string;
}

export interface WebsitePageRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  content: string;
  status: "draft" | "published";
  revision: number;
  updatedAt: string;
  revisions: WebsiteRevisionRow[];
}

const emptyState: WebsitePagesState = { ok: false, message: "" };

function waktu(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }) + " WIB";
}

function FieldLabel({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-[11px] font-semibold text-ink2">
      {label}
      {hint ? <span className="ml-1 font-normal text-muted2">{hint}</span> : null}
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function WebsitePagesManager({ pages }: { pages: WebsitePageRow[] }) {
  const router = useRouter();
  const search = useSearchParams();
  const [mode, setMode] = useState<"create" | "edit" | null>(() => (search.get("baru") === "1" ? "create" : null));
  const [editing, setEditing] = useState<WebsitePageRow | null>(null);
  const [revisionsFor, setRevisionsFor] = useState<WebsitePageRow | null>(null);
  const [deleteFor, setDeleteFor] = useState<WebsitePageRow | null>(null);
  const [result, setResult] = useState<WebsitePagesState | null>(null);

  const [saveState, saveAction, savePending] = useActionState(saveWebsitePage, emptyState);
  const [restoreState, restoreAction, restorePending] = useActionState(restoreWebsitePageRevision, emptyState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteWebsitePage, emptyState);

  useEffect(() => {
    if (!saveState.message) return;
    setResult(saveState);
    if (saveState.ok) {
      setMode(null);
      setEditing(null);
      router.refresh();
    }
  }, [saveState, router]);
  useEffect(() => {
    if (!restoreState.message) return;
    setResult(restoreState);
    if (restoreState.ok) {
      setRevisionsFor(null);
      router.refresh();
    }
  }, [restoreState, router]);
  useEffect(() => {
    if (!deleteState.message) return;
    setResult(deleteState);
    if (deleteState.ok) {
      setDeleteFor(null);
      router.refresh();
    }
  }, [deleteState, router]);

  const openCreate = () => { setEditing(null); setMode("create"); };
  const openEdit = (page: WebsitePageRow) => { setEditing(page); setMode("edit"); };

  return (
    <div>
      {result?.message ? (
        <p role="status" className={`mb-3 rounded-xl border px-3 py-2 text-[11.5px] ${result.ok ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          {result.message}
        </p>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] leading-relaxed text-muted">
          Halaman terbit dapat dibaca publik di <span className="font-semibold text-ink2">/alamat-halaman</span>. Setiap penyimpanan menciptakan satu revisi; pemulihan revisi lama tidak menghapus riwayat.
        </p>
        <Btn type="button" variant="primary" size="sm" icon={<Plus size={13} />} onClick={openCreate}>Halaman baru</Btn>
      </div>

      {pages.length === 0 ? (
        <EmptyState icon={<FileText size={22} />} title="Belum ada halaman CMS" body="Buat halaman khusus situs publik (profil panjang, pengumuman, panduan, dll.) beserta riwayat revisinya." />
      ) : (
        <ul className="space-y-2">
          {pages.map((page) => (
            <li key={page.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] font-semibold text-ink">{page.title}</span>
                  <Badge tone={page.status === "published" ? "success" : "warning"}>{page.status === "published" ? "Terbit" : "Draf"}</Badge>
                  <span className="text-[10.5px] text-muted2">#{page.revision} revisi</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted2">
                  <span>/{page.slug}</span>
                  <span>·</span>
                  <span>Diperbarui {waktu(page.updatedAt)}</span>
                  {page.status === "published" ? (
                    <a href={`/${page.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline">
                      Lihat <ExternalLink size={10} />
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Btn type="button" size="sm" icon={<Pencil size={12} />} onClick={() => openEdit(page)}>Ubah</Btn>
                <Btn type="button" size="sm" icon={<History size={12} />} onClick={() => setRevisionsFor(page)}>Revisi</Btn>
                <Btn type="button" size="sm" variant="danger" icon={<Trash2 size={12} />} onClick={() => setDeleteFor(page)}>Hapus</Btn>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Form halaman (baru / ubah) — popup sesuai aturan formulir interaksi. */}
      <Modal
        open={mode !== null}
        onClose={() => { setMode(null); setEditing(null); }}
        title={mode === "edit" ? "Ubah halaman" : "Halaman baru"}
        description={mode === "edit" ? "Setiap kali disimpan, versi baru halaman ini tercatat dalam riwayat." : "Lengkapi judul, alamat, dan isi halaman. Versi pertama tercatat saat Anda menyimpan."}
        width={640}
      >
        <form key={editing?.id ?? "baru"} action={saveAction} className="grid gap-3 sm:grid-cols-2">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <FieldLabel label="Judul halaman (wajib)">
            <input name="judul" required minLength={3} maxLength={160} defaultValue={editing?.title ?? ""} className="sb-input w-full !h-9 text-[11.5px]" placeholder="mis. Sejarah Organisasi" />
          </FieldLabel>
          <FieldLabel label="Alamat halaman (wajib)" hint="huruf kecil, angka, tanda hubung">
            <input name="slug" required minLength={2} maxLength={80} defaultValue={editing?.slug ?? ""} className="sb-input w-full !h-9 text-[11.5px]" placeholder="sejarah-organisasi" />
          </FieldLabel>
          <div className="sm:col-span-2">
            <FieldLabel label="Ringkasan" hint="maks. 300 karakter — tampil sebagai deskripsi halaman">
              <input name="ringkasan" maxLength={300} defaultValue={editing?.summary ?? ""} className="sb-input w-full !h-9 text-[11.5px]" />
            </FieldLabel>
          </div>
          <div className="sm:col-span-2">
            <FieldLabel label="Isi halaman (wajib)" hint="teks paragraf — baris kosong menjadi pemisah paragraf">
              <RichTextEditor name="isi" required rows={10} maxLength={50000} defaultValue={editing?.content ?? ""} className="w-full"  />
            </FieldLabel>
          </div>
          <FieldLabel label="Status">
            <select name="status" defaultValue={editing?.status ?? "draft"} className="sb-input w-full !h-9 text-[11.5px]">
              <option value="draft">Draf — belum tampil publik</option>
              <option value="published">Terbit — dapat dibaca publik</option>
            </select>
          </FieldLabel>
          <FieldLabel label="Catatan revisi" hint="maks. 200 karakter">
            <input name="catatan" maxLength={200} className="sb-input w-full !h-9 text-[11.5px]" placeholder="mis. perbarui bagian sejarah" />
          </FieldLabel>
          {saveState.message && !saveState.ok ? (
            <p className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{saveState.message}</p>
          ) : null}
          <div className="flex items-center justify-end gap-2 sm:col-span-2">
            <Btn type="button" variant="ghost" onClick={() => { setMode(null); setEditing(null); }}>Batal</Btn>
            <Btn type="submit" variant="primary" loading={savePending}>{mode === "edit" ? "Simpan revisi" : "Simpan halaman"}</Btn>
          </div>
        </form>
      </Modal>

      {/* Riwayat revisi + pemulihan. */}
      <Modal
        open={revisionsFor !== null}
        onClose={() => setRevisionsFor(null)}
        title={`Riwayat revisi — ${revisionsFor?.title ?? ""}`}
        description="Pemulihan mengembalikan isi halaman ke snapshot tersebut dan mencatat revisi baru. Riwayat tidak pernah dihapus."
        width={620}
      >
        {revisionsFor ? (
          <ul className="space-y-2">
            {revisionsFor.revisions.map((rev) => (
              <li key={rev.revision} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                    <span className="font-semibold text-ink">Revisi #{rev.revision}</span>
                    <Badge tone={rev.status === "published" ? "success" : "warning"}>{rev.status === "published" ? "Terbit" : "Draf"}</Badge>
                    {rev.restoredFrom !== null ? <span className="text-[10px] text-muted2">pemulihan dari #{rev.restoredFrom}</span> : null}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-muted2">
                    {waktu(rev.createdAt)} · {rev.author ?? "—"}
                    {rev.changeNote ? ` · ${rev.changeNote}` : ""}
                  </div>
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[10.5px] font-semibold text-primary-700">Lihat isi</summary>
                    <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-paper px-2.5 py-2 text-[10.5px] leading-relaxed text-ink2">{excerptFromRichHtml(rev.preview, 400)}</p>
                  </details>
                </div>
                {rev.revision !== revisionsFor.revision ? (
                  <form action={restoreAction}>
                    <input type="hidden" name="id" value={revisionsFor.id} />
                    <input type="hidden" name="revisi" value={String(rev.revision)} />
                    <Btn type="submit" size="sm" loading={restorePending}>Pulihkan</Btn>
                  </form>
                ) : (
                  <span className="text-[10.5px] font-semibold text-muted2">revisi berjalan</span>
                )}
              </li>
            ))}
            {restoreState.message && !restoreState.ok ? (
              <li className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{restoreState.message}</li>
            ) : null}
          </ul>
        ) : null}
      </Modal>

      {/* Konfirmasi hapus. */}
      <Modal
        open={deleteFor !== null}
        onClose={() => setDeleteFor(null)}
        title="Hapus halaman?"
        description="Tindakan ini menghapus halaman beserta seluruh riwayat revisinya dan tidak dapat dibatalkan."
        width={480}
        footer={
          <>
            <Btn type="button" variant="ghost" onClick={() => setDeleteFor(null)}>Batal</Btn>
            <form action={deleteAction}>
              <input type="hidden" name="id" value={deleteFor?.id ?? ""} />
              <input type="hidden" name="judul" value={deleteFor?.title ?? ""} />
              <Btn type="submit" variant="danger" loading={deletePending}>Hapus permanen</Btn>
            </form>
          </>
        }
      >
        {deleteFor ? (
          <p className="text-[12px] leading-relaxed text-ink2">
            Halaman <span className="font-semibold">{deleteFor.title}</span> (/{deleteFor.slug}) beserta {deleteFor.revision} revisi akan dihapus permanen.
          </p>
        ) : null}
        {deleteState.message && !deleteState.ok ? (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{deleteState.message}</p>
        ) : null}
      </Modal>
    </div>
  );
}
