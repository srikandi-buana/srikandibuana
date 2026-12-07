"use client";

import { RichTextEditor } from "@/components/rich-text-editor";

import { useActionState } from "react";
import {
  ubahTopik, tarikTopik, ubahBalasan, tarikBalasan, laporKonten,
  toggleSuka, moderasiTopik, moderasiBalasan, tindakLaporan,
  type ForumActionState,
} from "@/app/actions/forum";

/**
 * Aksi forum tunggal (unifikasi, migrasi 0069): sunting/tarik milik sendiri,
 * laporkan konten penulis lain, moderasi pengurus, tindak laporan, apresiasi.
 * Komponen kecil berbagi satu berkas; setiap aksi = satu <form> sendiri
 * (tidak ada form bersarang).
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
  const [state, action, pending] = useActionState<ForumActionState, FormData>(laporKonten, AWAL);
  return (
    <details className="inline-block">
      <summary className="cursor-pointer text-[11px] font-bold text-muted hover:text-primary-700">
        Laporkan konten
      </summary>
      <form action={action} className="mt-2 space-y-2 rounded-xl border border-[var(--sb-border)] bg-white px-3 py-2.5">
        <input type="hidden" name="target_type" value={tipe} />
        <input type="hidden" name="target_id" value={targetId} />
        <input type="hidden" name="topik_slug" value={topikSlug} />
        <label className="block text-[11px] font-bold text-ink">
          Alasan
          <select name="alasan" required className="sb-input mt-1">
            <option value="spam">Spam</option>
            <option value="pelecehan">Pelecehan</option>
            <option value="data_pribadi">Data pribadi</option>
            <option value="informasi_salah">Informasi menyesatkan</option>
            <option value="lainnya">Lainnya</option>
          </select>
        </label>
        <label className="block text-[11px] font-bold text-ink">
          Keterangan (opsional)
          <RichTextEditor name="detail" rows={2} maxLength={1500} className="w-full"  />
        </label>
        <button type="submit" disabled={pending} className="sb-btn sb-btn-outline !h-8 text-[11.5px]">
          {pending ? "Mengirim…" : "Kirim laporan"}
        </button>
        <Status state={state} />
      </form>
    </details>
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
  return (
    <form
      action={action}
      className="mt-2 space-y-2 rounded-xl border border-[var(--sb-accent)] bg-[var(--sb-accent-bg)] px-3 py-2.5"
    >
      <input type="hidden" name={tipe === "topik" ? "topik_id" : "balasan_id"} value={targetId} />
      <input type="hidden" name="topik_slug" value={topikSlug} />
      <p className="text-[11px] font-bold text-ink">Moderasi pengurus</p>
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
        <button type="submit" name="keputusan" value="dihapus" disabled={pending} className="sb-btn sb-btn-danger !h-8 text-[11.5px]">
          Hapus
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
  const [stateUbah, actionUbah, pendingUbah] = useActionState<ForumActionState, FormData>(ubahTopik, AWAL);
  const [stateTarik, actionTarik, pendingTarik] = useActionState<ForumActionState, FormData>(tarikTopik, AWAL);
  return (
    <div className="mt-3 space-y-3">
      <details>
        <summary className="cursor-pointer text-[11.5px] font-bold text-primary-700 hover:underline">
          Perbaiki &amp;{bisaAjukanUlang ? " ajukan ulang" : " sunting"} topik
        </summary>
        <form action={actionUbah} className="mt-2 space-y-2 rounded-xl border border-[var(--sb-border)] bg-white px-3 py-2.5">
          <input type="hidden" name="topik_id" value={topikId} />
          <input type="hidden" name="topik_slug" value={topikSlug} />
          {bisaAjukanUlang ? <input type="hidden" name="ajukan_ulang" value="1" /> : null}
          <label className="block text-[11px] font-bold text-ink">
            Judul
            <input name="judul" required minLength={8} maxLength={160} defaultValue={judul} className="sb-input mt-1" />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Isi
            <RichTextEditor name="isi" required minLength={10} maxLength={8000} rows={5} defaultValue={isi} className="w-full"  />
          </label>
          <button type="submit" disabled={pendingUbah} className="sb-btn sb-btn-primary !h-8 text-[11.5px]">
            {pendingUbah ? "Menyimpan…" : bisaAjukanUlang ? "Kirim ulang untuk tayang" : "Simpan perubahan"}
          </button>
          <Status state={stateUbah} />
        </form>
      </details>
      <form action={actionTarik}>
        <input type="hidden" name="topik_id" value={topikId} />
        <button type="submit" disabled={pendingTarik} className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted">
          {pendingTarik ? "Menarik…" : "Tarik topik"}
        </button>
        <Status state={stateTarik} />
      </form>
    </div>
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
  const [stateUbah, actionUbah, pendingUbah] = useActionState<ForumActionState, FormData>(ubahBalasan, AWAL);
  const [stateTarik, actionTarik, pendingTarik] = useActionState<ForumActionState, FormData>(tarikBalasan, AWAL);
  return (
    <div className="mt-2 space-y-1.5">
      <details>
        <summary className="cursor-pointer text-[11px] font-bold text-primary-700 hover:underline">
          Perbaiki &amp;{bisaAjukanUlang ? " ajukan ulang" : " sunting"}
        </summary>
        <form action={actionUbah} className="mt-2 space-y-2 rounded-xl border border-[var(--sb-border)] bg-white px-3 py-2.5">
          <input type="hidden" name="balasan_id" value={balasanId} />
          <input type="hidden" name="topik_slug" value={topikSlug} />
          {bisaAjukanUlang ? <input type="hidden" name="ajukan_ulang" value="1" /> : null}
          <RichTextEditor name="isi" required minLength={2} maxLength={8000} rows={3} defaultValue={isi} className="w-full"  />
          <button type="submit" disabled={pendingUbah} className="sb-btn sb-btn-primary !h-8 text-[11.5px]">
            {pendingUbah ? "Menyimpan…" : bisaAjukanUlang ? "Kirim ulang untuk tayang" : "Simpan perubahan"}
          </button>
          <Status state={stateUbah} />
        </form>
      </details>
      {status !== "ditarik" ? (
        <form action={actionTarik}>
          <input type="hidden" name="balasan_id" value={balasanId} />
          <input type="hidden" name="topik_slug" value={topikSlug} />
          <button type="submit" disabled={pendingTarik} className="sb-btn sb-btn-ghost !h-7 px-2 text-[11px] text-muted">
            {pendingTarik ? "Menarik…" : "Tarik balasan"}
          </button>
          <Status state={stateTarik} />
        </form>
      ) : null}
    </div>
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
