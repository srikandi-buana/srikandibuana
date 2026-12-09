"use client";

import { RichTextEditor } from "@/components/rich-text-editor";
import { ModalForm } from "@/components/modal-form";
import { ConfirmButton } from "@/components/confirm-button";

import { useEffect, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  ubahTopik, tarikTopik, hapusTopik, ubahBalasan, tarikBalasan, hapusBalasan, laporKonten,
  toggleSuka, moderasiTopik, moderasiBalasan, tindakLaporan,
  type ForumActionState,
} from "@/app/actions/forum";

/**
 * Aksi forum tunggal (unifikasi, migrasi 0069): sunting/tarik milik sendiri,
 * laporkan konten penulis lain, moderasi pengurus, tindak laporan, apresiasi.
 * Komponen kecil berbagi satu berkas; setiap aksi = satu <form> sendiri
 * (tidak ada form bersarang).
 *
 * 2026-12-09 (forum CRUD popup): seluruh input aksi (sunting topik/balasan,
 * laporan) memakai pola baku ModalForm, dan aksi tarik/hapus memakai
 * ConfirmButton — satu sumber elemen CRUD global (act.tsx Modal), konsisten
 * dengan dashboard. Galat tampil di dialog; sukses menutup dialog + refresh.
 */

const AWAL: ForumActionState = { ok: false, message: "" };

function Status({ state }: { state: ForumActionState }) {
  if (!state.message) return null;
  return (
    <p
      role="status"
      className={`mt-2 rounded-xl border px-3 py-2 text-[11.5px] font-semibold ${
        state.ok
          ? "border-[var(--sb-success)] bg-[var(--sb-success-bg)] text-[var(--sb-success)]"
          : "border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"
      }`}
    >
      {state.message}
    </p>
  );
}

/** Tutup dialog + muat ulang data saat aksi sukses. */
function useTutupSetelahSukses(state: ForumActionState, close: () => void) {
  const router = useRouter();
  const sukses = state.ok;
  useEffect(() => {
    if (!sukses) return;
    close();
    router.refresh();
  }, [sukses, close, router]);
}

export function ForumSukaForm({
  tipe, targetId, topikSlug, jumlah, disukai,
}: {
  tipe: "topik" | "balasan";
  targetId: string;
  topikSlug: string;
  jumlah: number;
  disukai: boolean;
}) {
  const [, action, pending] = useActionState<ForumActionState, FormData>(toggleSuka, AWAL);
  return (
    <form action={action} className="inline-flex">
      <input type="hidden" name="target_type" value={tipe} />
      <input type="hidden" name="target_id" value={targetId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={disukai}
        className={`sb-btn sb-btn-ghost !h-7 px-2 text-[11px] ${disukai ? "!text-primary-700 font-bold" : ""}`}
      >
        ★ {jumlah}
      </button>
    </form>
  );
}

export function ForumLaporForm({
  tipe, targetId, topikSlug,
}: {
  tipe: "topik" | "balasan";
  targetId: string;
  topikSlug: string;
}) {
  return (
    <ModalForm
      title="Laporkan konten"
      subtitle="Laporan diteruskan ke pengurus untuk ditinjau. Laporan diri sendiri tidak diterima."
      size="md"
      renderTrigger={(open) => (
        <button
          type="button"
          onClick={open}
          className="cursor-pointer text-[11px] font-bold text-muted hover:text-primary-700"
        >
          Laporkan konten
        </button>
      )}
    >
      {(close) => <FormLapor tipe={tipe} targetId={targetId} topikSlug={topikSlug} close={close} />}
    </ModalForm>
  );
}

function FormLapor({
  tipe, targetId, topikSlug, close,
}: {
  tipe: "topik" | "balasan";
  targetId: string;
  topikSlug: string;
  close: () => void;
}) {
  const [state, action, pending] = useActionState<ForumActionState, FormData>(laporKonten, AWAL);
  useTutupSetelahSukses(state, close);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="target_type" value={tipe} />
      <input type="hidden" name="target_id" value={targetId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <label className="block text-[11.5px] font-bold text-ink">
        Alasan
        <select name="alasan" required className="sb-input mt-1">
          <option value="spam">Spam</option>
          <option value="pelecehan">Pelecehan</option>
          <option value="data_pribadi">Data pribadi</option>
          <option value="informasi_salah">Informasi menyesatkan</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </label>
      <label className="block text-[11.5px] font-bold text-ink">
        Keterangan (opsional)
        <RichTextEditor name="detail" rows={2} maxLength={1500} className="w-full"  />
      </label>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary">
        {pending ? "Mengirim…" : "Kirim laporan"}
      </button>
      <Status state={state} />
    </form>
  );
}

export function ForumModerasiForm({
  tipe, targetId, topikSlug,
}: {
  tipe: "topik" | "balasan";
  targetId: string;
  topikSlug: string;
}) {
  const [state, action, pending] = useActionState<ForumActionState, FormData>(
    tipe === "topik" ? moderasiTopik : moderasiBalasan,
    AWAL,
  );
  const [stateHapus, actionHapus, pendingHapus] = useActionState<ForumActionState, FormData>(
    tipe === "topik" ? moderasiTopik : moderasiBalasan,
    AWAL,
  );
  return (
    <div className="mt-2 space-y-2 rounded-xl border border-[var(--sb-accent)] bg-[var(--sb-accent-bg)] px-3 py-2.5">
      <p className="text-[11px] font-bold text-ink">Moderasi pengurus</p>
      <form action={action} className="space-y-2">
        <input type="hidden" name={tipe === "topik" ? "topik_id" : "balasan_id"} value={targetId} />
        <input type="hidden" name="topik_slug" value={topikSlug} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" name="keputusan" value="aktif" disabled={pending} className="sb-btn sb-btn-outline !h-8 text-[11.5px]">
            Terbitkan
          </button>
          <button type="submit" name="keputusan" value="disembunyikan" disabled={pending} className="sb-btn sb-btn-outline !h-8 text-[11.5px]">
            Sembunyikan
          </button>
          <button type="submit" name="keputusan" value="ditolak" disabled={pending} className="sb-btn sb-btn-outline !h-8 text-[11.5px]">
            Tolak
          </button>
        </div>
        <input
          name="catatan_moderasi"
          maxLength={1000}
          placeholder="Catatan moderasi (tampak untuk penulis)"
          className="sb-input"
        />
        <Status state={state} />
      </form>
      {/* Aksi destruktif = form sendiri + konfirmasi dialog (pola global ConfirmButton). */}
      <form action={actionHapus} className="border-t border-[var(--sb-accent)]/40 pt-2">
        <input type="hidden" name={tipe === "topik" ? "topik_id" : "balasan_id"} value={targetId} />
        <input type="hidden" name="topik_slug" value={topikSlug} />
        <input type="hidden" name="keputusan" value="dihapus" />
        <ConfirmButton
          title="Hapus permanen?"
          body="Konten akan dihapus dari forum dan tidak dapat dipulihkan. Lanjutkan?"
          confirmLabel="Ya, hapus"
          className="sb-btn sb-btn-danger !h-8 text-[11.5px]"
          disabled={pendingHapus}
        >
          {pendingHapus ? "Menghapus…" : "Hapus"}
        </ConfirmButton>
        <Status state={stateHapus} />
      </form>
    </div>
  );
}

export function ForumUbahTopikForm({
  topikId, topikSlug, judul, isi, bisaAjukanUlang,
}: {
  topikId: string;
  topikSlug: string;
  judul: string;
  isi: string;
  bisaAjukanUlang: boolean;
}) {
  return (
    <div className="mt-3 space-y-3">
      <ModalForm
        title={bisaAjukanUlang ? "Perbaiki & ajukan ulang topik" : "Sunting topik"}
        subtitle="Perubahan tersimpan untuk pembaca berikutnya."
        size="md"
        renderTrigger={(open) => (
          <button
            type="button"
            onClick={open}
            className="cursor-pointer text-[11.5px] font-bold text-primary-700 hover:underline"
          >
            Perbaiki &amp;{bisaAjukanUlang ? " ajukan ulang" : " sunting"} topik
          </button>
        )}
      >
        {(close) => (
          <FormUbahTopik
            topikId={topikId}
            topikSlug={topikSlug}
            judul={judul}
            isi={isi}
            bisaAjukanUlang={bisaAjukanUlang}
            close={close}
          />
        )}
      </ModalForm>
      <FormTarikTopik topikId={topikId} topikSlug={topikSlug} />
      <FormHapusTopik topikId={topikId} topikSlug={topikSlug} />
    </div>
  );
}

function FormUbahTopik({
  topikId, topikSlug, judul, isi, bisaAjukanUlang, close,
}: {
  topikId: string;
  topikSlug: string;
  judul: string;
  isi: string;
  bisaAjukanUlang: boolean;
  close: () => void;
}) {
  const [stateUbah, actionUbah, pendingUbah] = useActionState<ForumActionState, FormData>(ubahTopik, AWAL);
  useTutupSetelahSukses(stateUbah, close);
  return (
    <form action={actionUbah} className="space-y-3">
      <input type="hidden" name="topik_id" value={topikId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      {bisaAjukanUlang ? <input type="hidden" name="ajukan_ulang" value="1" /> : null}
      <label className="block text-[11.5px] font-bold text-ink">
        Judul
        <input name="judul" required minLength={8} maxLength={160} defaultValue={judul} className="sb-input mt-1" />
      </label>
      <label className="block text-[11.5px] font-bold text-ink">
        Isi
        <RichTextEditor name="isi" required minLength={10} maxLength={8000} rows={5} defaultValue={isi} className="w-full"  />
      </label>
      <button type="submit" disabled={pendingUbah} className="sb-btn sb-btn-primary">
        {pendingUbah ? "Menyimpan…" : bisaAjukanUlang ? "Kirim ulang untuk tayang" : "Simpan perubahan"}
      </button>
      <Status state={stateUbah} />
    </form>
  );
}

function FormHapusTopik({ topikId, topikSlug }: { topikId: string; topikSlug: string }) {
  const [stateHapus, actionHapus, pendingHapus] = useActionState<ForumActionState, FormData>(hapusTopik, AWAL);
  return (
    <form action={actionHapus}>
      <input type="hidden" name="topik_id" value={topikId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <ConfirmButton
        title="Hapus topik permanen?"
        body="Topik beserta isinya akan dihapus dari forum dan tidak dapat dipulihkan. Lanjutkan?"
        confirmLabel="Ya, hapus"
        className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted"
        disabled={pendingHapus}
      >
        {pendingHapus ? "Menghapus…" : "Hapus topik"}
      </ConfirmButton>
      <Status state={stateHapus} />
    </form>
  );
}

function FormTarikTopik({ topikId, topikSlug }: { topikId: string; topikSlug: string }) {
  const [stateTarik, actionTarik, pendingTarik] = useActionState<ForumActionState, FormData>(tarikTopik, AWAL);
  return (
    <form action={actionTarik}>
      <input type="hidden" name="topik_id" value={topikId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <ConfirmButton
        title="Tarik topik dari forum?"
        body="Topik akan ditarik dari peredaran dan tidak tampil di daftar. Anda masih dapat memperbaikinya dan mengajukan ulang."
        confirmLabel="Ya, tarik"
        className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted"
        disabled={pendingTarik}
      >
        {pendingTarik ? "Menarik…" : "Tarik topik"}
      </ConfirmButton>
      <Status state={stateTarik} />
    </form>
  );
}

export function ForumAksiBalasan({
  balasanId, topikSlug, isi, status, bisaAjukanUlang,
}: {
  balasanId: string;
  topikSlug: string;
  isi: string;
  status: string;
  bisaAjukanUlang: boolean;
}) {
  return (
    <div className="mt-2 space-y-1.5">
      <ModalForm
        title={bisaAjukanUlang ? "Perbaiki & ajukan ulang balasan" : "Sunting balasan"}
        subtitle="Perubahan tersimpan untuk pembaca berikutnya."
        size="md"
        renderTrigger={(open) => (
          <button
            type="button"
            onClick={open}
            className="cursor-pointer text-[11px] font-bold text-primary-700 hover:underline"
          >
            Perbaiki &amp;{bisaAjukanUlang ? " ajukan ulang" : " sunting"}
          </button>
        )}
      >
        {(close) => (
          <FormUbahBalasan
            balasanId={balasanId}
            topikSlug={topikSlug}
            isi={isi}
            bisaAjukanUlang={bisaAjukanUlang}
            close={close}
          />
        )}
      </ModalForm>
      {status !== "ditarik" ? <FormTarikBalasan balasanId={balasanId} topikSlug={topikSlug} /> : null}
      {status !== "dihapus" ? <FormHapusBalasan balasanId={balasanId} topikSlug={topikSlug} /> : null}
    </div>
  );
}

function FormUbahBalasan({
  balasanId, topikSlug, isi, bisaAjukanUlang, close,
}: {
  balasanId: string;
  topikSlug: string;
  isi: string;
  bisaAjukanUlang: boolean;
  close: () => void;
}) {
  const [stateUbah, actionUbah, pendingUbah] = useActionState<ForumActionState, FormData>(ubahBalasan, AWAL);
  useTutupSetelahSukses(stateUbah, close);
  return (
    <form action={actionUbah} className="space-y-3">
      <input type="hidden" name="balasan_id" value={balasanId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      {bisaAjukanUlang ? <input type="hidden" name="ajukan_ulang" value="1" /> : null}
      <RichTextEditor name="isi" required minLength={2} maxLength={8000} rows={3} defaultValue={isi} className="w-full"  />
      <button type="submit" disabled={pendingUbah} className="sb-btn sb-btn-primary">
        {pendingUbah ? "Menyimpan…" : bisaAjukanUlang ? "Kirim ulang untuk tayang" : "Simpan perubahan"}
      </button>
      <Status state={stateUbah} />
    </form>
  );
}

function FormHapusBalasan({ balasanId, topikSlug }: { balasanId: string; topikSlug: string }) {
  const [stateHapus, actionHapus, pendingHapus] = useActionState<ForumActionState, FormData>(hapusBalasan, AWAL);
  return (
    <form action={actionHapus}>
      <input type="hidden" name="balasan_id" value={balasanId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <ConfirmButton
        title="Hapus balasan permanen?"
        body="Balasan akan dihapus dari forum dan tidak dapat dipulihkan. Lanjutkan?"
        confirmLabel="Ya, hapus"
        className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted"
        disabled={pendingHapus}
      >
        {pendingHapus ? "Menghapus…" : "Hapus balasan"}
      </ConfirmButton>
      <Status state={stateHapus} />
    </form>
  );
}

function FormTarikBalasan({ balasanId, topikSlug }: { balasanId: string; topikSlug: string }) {
  const [stateTarik, actionTarik, pendingTarik] = useActionState<ForumActionState, FormData>(tarikBalasan, AWAL);
  return (
    <form action={actionTarik}>
      <input type="hidden" name="balasan_id" value={balasanId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <ConfirmButton
        title="Tarik balasan?"
        body="Balasan akan ditarik dari peredaran. Anda masih dapat memperbaikinya dan mengajukan ulang."
        confirmLabel="Ya, tarik"
        className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted"
        disabled={pendingTarik}
      >
        {pendingTarik ? "Menarik…" : "Tarik balasan"}
      </ConfirmButton>
      <Status state={stateTarik} />
    </form>
  );
}

export function ForumTindakLaporanForm({ laporanId }: { laporanId: string }) {
  const [state, action, pending] = useActionState<ForumActionState, FormData>(tindakLaporan, AWAL);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="laporan_id" value={laporanId} />
      <button type="submit" name="status" value="diproses" disabled={pending} className="sb-btn sb-btn-outline !h-8 text-[11.5px]">
        Proses
      </button>
      <button type="submit" name="status" value="selesai" disabled={pending} className="sb-btn sb-btn-primary !h-8 text-[11.5px]">
        Selesaikan
      </button>
      <Status state={state} />
    </form>
  );
}
