"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import {
  submitCommunityInterest,
  submitStakeholderInterest,
  type PathwayState,
} from "@/app/actions/registration-pathways";

const initial: PathwayState = { ok: false, message: "" };

function Honeypot() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
      <label htmlFor="website">Website</label>
      <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
    </div>
  );
}

function Done({ state, followUp }: { state: PathwayState; followUp: string }) {
  return (
    <div>
      <CheckCircle2 className="text-[var(--sb-success)]" size={28} />
      <h2 className="mt-3 font-display text-[20px] font-semibold text-ink">Terima kasih, {state.name}.</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink2">{state.message}</p>
      <div className="mt-4 rounded-sb-sm border border-line bg-paper px-3 py-2 text-[12px] text-muted">
        Nomor pencatatan: <span className="font-mono font-semibold text-ink2">{state.ref}</span>
      </div>
      <p className="mt-4 text-xs text-muted">{followUp}</p>
      <Link href="/kontak" className="sb-btn sb-btn-outline mt-4 min-h-11">Hubungi organisasi</Link>
    </div>
  );
}

const inputCls = "sb-input min-h-11 w-full";
const labelCls = "mb-1 block text-[12px] font-semibold text-ink2";

export function CommunityInterestForm() {
  const [state, action, pending] = useActionState(submitCommunityInterest, initial);
  if (state.ok) {
    return (
      <Done
        state={state}
        followUp="Simpan nomor pencatatan untuk komunikasi dengan petugas. Pencatatan ini tidak membuat akun — buat akun bila ingin mengikuti ruang komunitas dan ruang kerja. Pencatatan ini juga bukan keanggotaan resmi."
      />
    );
  }
  return (
    <form action={action} className="relative space-y-4">
      <Honeypot />
      {state.message ? (
        <p role="alert" className="rounded-sb-sm border border-[#ecc9c3] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--sb-danger)]">{state.message}</p>
      ) : null}
      <div>
        <label htmlFor="kom-nama" className={labelCls}>Nama lengkap</label>
        <input id="kom-nama" name="nama" required minLength={2} maxLength={160} className={inputCls} autoComplete="name" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="kom-email" className={labelCls}>Email</label>
          <input id="kom-email" name="email" type="email" required maxLength={254} className={inputCls} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="kom-telepon" className={labelCls}>WhatsApp (opsional)</label>
          <input id="kom-telepon" name="telepon" maxLength={20} className={inputCls} autoComplete="tel" />
        </div>
      </div>
      <div>
        <label htmlFor="kom-minat" className={labelCls}>Ingin terlibat sebagai</label>
        <select id="kom-minat" name="minat" required className={inputCls}>
          <option value="kegiatan">Peserta kegiatan</option>
          <option value="belajar">Pembelajar / pelatihan</option>
          <option value="kontribusi">Kontributor (tenaga / ide)</option>
          <option value="relawan">Relawan</option>
          <option value="komunitas">Anggota diskusi komunitas</option>
          <option value="lainnya">Lainnya</option>
        </select>
      </div>
      <div>
        <label htmlFor="kom-catatan" className={labelCls}>Catatan (opsional)</label>
        <textarea id="kom-catatan" name="catatan" rows={3} maxLength={1000} className={`${inputCls} h-auto resize-y py-2`} />
      </div>
      <label className="flex items-start gap-2 text-[12px] text-ink2">
        <input type="checkbox" name="setuju" required className="mt-0.5 size-4 accent-[var(--sb-success)]" />
        <span>Saya setuju data ini diproses untuk keperluan kegiatan dan komunitas Srikandi Buana.</span>
      </label>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-11 w-full">
        {pending ? "Menyimpan…" : "Catat minat partisipasi"}
      </button>
      <p className="text-[11px] leading-relaxed text-muted">
        Jalur ini sederhana dan tidak melalui pengesahan. Menjadi peserta komunitas tidak otomatis
        menjadikan Anda anggota resmi organisasi.
      </p>
    </form>
  );
}

export function StakeholderInterestForm() {
  const [state, action, pending] = useActionState(submitStakeholderInterest, initial);
  if (state.ok) {
    return (
      <Done
        state={state}
        followUp="Simpan nomor pencatatan untuk komunikasi dengan tim kemitraan. Bila butuh komunikasi cepat, gunakan kanal kontak organisasi."
      />
    );
  }
  return (
    <form action={action} className="relative space-y-4">
      <Honeypot />
      {state.message ? (
        <p role="alert" className="rounded-sb-sm border border-[#ecc9c3] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--sb-danger)]">{state.message}</p>
      ) : null}
      <div>
        <label htmlFor="mit-lembaga" className={labelCls}>Nama lembaga / institusi</label>
        <input id="mit-lembaga" name="lembaga" required minLength={2} maxLength={240} className={inputCls} />
      </div>
      <div>
        <label htmlFor="mit-jenis" className={labelCls}>Jenis lembaga</label>
        <select id="mit-jenis" name="jenis" required className={inputCls}>
          <option value="ngo">NGO / LSM</option>
          <option value="yayasan-internasional">Yayasan internasional</option>
          <option value="perusahaan">Perusahaan</option>
          <option value="kementerian">Kementerian</option>
          <option value="pemerintah-daerah">Pemerintah daerah</option>
          <option value="lembaga">Lembaga / institusi lain</option>
          <option value="pendukung">Pihak pendukung</option>
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="mit-kontak" className={labelCls}>Nama kontak person</label>
          <input id="mit-kontak" name="kontak" required minLength={2} maxLength={160} className={inputCls} />
        </div>
        <div>
          <label htmlFor="mit-jabatan" className={labelCls}>Jabatan (opsional)</label>
          <input id="mit-jabatan" name="jabatan" maxLength={160} className={inputCls} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="mit-email" className={labelCls}>Email resmi</label>
          <input id="mit-email" name="email" type="email" required maxLength={254} className={inputCls} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="mit-telepon" className={labelCls}>Telepon (opsional)</label>
          <input id="mit-telepon" name="telepon" maxLength={20} className={inputCls} autoComplete="tel" />
        </div>
      </div>
      <div>
        <label htmlFor="mit-keterlibatan" className={labelCls}>Bentuk keterlibatan yang diusulkan</label>
        <textarea id="mit-keterlibatan" name="keterlibatan" required rows={2} maxLength={500} className={`${inputCls} h-auto resize-y py-2`} placeholder="Mis. pendanaan program, pendampingan teknis, akses pasar, kolaborasi riset" />
      </div>
      <div>
        <label htmlFor="mit-wilayah" className={labelCls}>Wilayah kerja</label>
        <select id="mit-wilayah" name="wilayah" required className={inputCls}>
          <option value="nasional">Nasional</option>
          <option value="daerah">Daerah</option>
          <option value="internasional">Internasional</option>
        </select>
      </div>
      <div>
        <label htmlFor="mit-kewenangan" className={labelCls}>Kewenangan / mandat lembaga (opsional)</label>
        <textarea id="mit-kewenangan" name="kewenangan" rows={2} maxLength={1000} className={`${inputCls} h-auto resize-y py-2`} />
      </div>
      <div>
        <label htmlFor="mit-komitmen" className={labelCls}>Komitmen yang dapat diberikan (opsional)</label>
        <textarea id="mit-komitmen" name="komitmen" rows={2} maxLength={1000} className={`${inputCls} h-auto resize-y py-2`} />
      </div>
      <label className="flex items-start gap-2 text-[12px] text-ink2">
        <input type="checkbox" name="setuju" required className="mt-0.5 size-4 accent-[var(--sb-success)]" />
        <span>Saya setuju data ini diproses untuk penjajakan kemitraan dengan Srikandi Buana.</span>
      </label>
      <button type="submit" disabled={pending} className="sb-btn sb-btn-primary min-h-11 w-full">
        {pending ? "Menyimpan…" : "Catat keterlibatan lembaga"}
      </button>
      <p className="text-[11px] leading-relaxed text-muted">
        Keterlibatan lembaga dicatat secara terpisah dari keanggotaan. Bentuk keterlibatan, wilayah
        kerja, kewenangan, dan komitmen ditinjau tim sebelum ditindaklanjuti.
      </p>
    </form>
  );
}
