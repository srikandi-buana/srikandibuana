"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, GraduationCap, Handshake, MailCheck, UserPlus } from "lucide-react";
import { Modal } from "@/components/act";
import { StakeholderInterestForm } from "@/components/registration-pathway-forms";

export type RegistrationStep = "daftar" | "keanggotaan" | "mitra";

const STEP_TITLES: Record<RegistrationStep, string> = {
  daftar: "Daftar — akun & anggota",
  keanggotaan: "Keanggotaan otomatis",
  mitra: "Mitra & Pemangku Kepentingan",
};

const STEP_DESCRIPTIONS: Record<RegistrationStep, string> = {
  daftar:
    "Langkah 1 — pendaftaran akun (dengan persetujuan S&K) ada di halaman Daftar. Setelah verifikasi email, Anda menjadi anggota dengan No ID otomatis.",
  keanggotaan:
    "Keanggotaan individu kini otomatis — terbit setelah verifikasi email, tanpa pengajuan/pengesahan. Pengajuan hanya untuk institusi/mitra.",
  mitra:
    "Keterlibatan kelembagaan (NGO, pemerintah, yayasan, lembaga, mitra baru). Bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen dicatat terpisah untuk setiap mitra.",
};

/**
 * PendaftaranPanel — formulir berjenjang dalam SATU popup: daftar akun
 * (+ S&K, verifikasi email otomatis) → setelah email terverifikasi pendaftar
 * menjadi anggota dengan No ID otomatis (keputusan pengguna 2026-11-30).
 * Pengajuan hanya untuk institusi/mitra; peran pengurus teknis ditetapkan
 * Admin Organisasi melalui Penugasan Peran.
 */
export function PendaftaranPanel({ initialStep = "daftar" }: { initialStep?: RegistrationStep }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<RegistrationStep>(initialStep);

  const openAt = (next: RegistrationStep) => {
    setStep(next);
    setOpen(true);
  };

  return (
    <>
      <div className="mt-6 rounded-2xl border border-line bg-white p-5">
        <Link href="/gabung" className="sb-btn sb-btn-primary min-h-11 w-full sm:w-auto">
          <UserPlus size={16} /> Daftar sekarang
        </Link>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Satu formulir di halaman Daftar: akun + setujui S&amp;K → verifikasi email →
          menjadi anggota dengan No ID otomatis.
        </p>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[11px] font-semibold text-ink2">Informasi lanjutan</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => openAt("keanggotaan")} className="sb-btn sb-btn-outline min-h-10 text-[12px]">
              <GraduationCap size={15} /> Tentang Keanggotaan
            </button>
            <button type="button" onClick={() => openAt("mitra")} className="sb-btn sb-btn-outline min-h-10 text-[12px]">
              <Handshake size={15} /> Daftar Mitra &amp; Pemangku Kepentingan
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={STEP_TITLES[step]}
        description={STEP_DESCRIPTIONS[step]}
        width={640}
      >
        {step === "daftar" ? (
          <div>
            <p className="text-[13px] leading-relaxed text-ink2">
              Pendaftaran akun (dengan persetujuan S&amp;K) berada di halaman
              Daftar — satu formulir, satu alur.
            </p>
            <Link href="/gabung" className="sb-btn sb-btn-primary mt-3 min-h-11">
              <UserPlus size={16} /> Buka halaman Daftar
            </Link>
          </div>
        ) : step === "keanggotaan" ? (
          <div>
            <button
              type="button"
              onClick={() => setStep("daftar")}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:underline"
            >
              <ChevronLeft size={13} /> Informasi pendaftaran
            </button>
            <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-ink2">
              <p>
                Keanggotaan individu <strong>otomatis</strong>: setelah email diverifikasi,
                Anda langsung menjadi anggota dan memperoleh <strong>No ID (KWT-…)</strong> —
                tanpa pengajuan atau pengesahan.
              </p>
              <p>
                Yang tetap melalui <strong>pengajuan</strong> hanya keterlibatan kelembagaan:
                NGO, pemerintah, yayasan, lembaga, dan mitra baru (langkah Mitra).
                Peran pengurus teknis ditetapkan oleh Admin Organisasi melalui Penugasan Peran.
              </p>
              <Link href="/masuk?mode=daftar" className="sb-btn sb-btn-primary inline-flex min-h-11">
                <UserPlus size={16} /> Daftar sekarang
              </Link>
            </div>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setStep("daftar")}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:underline"
            >
              <ChevronLeft size={13} /> Informasi pendaftaran
            </button>
            <div className="mt-3">
              <StakeholderInterestForm />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/** Peta langkah berjenjang untuk halaman (dibaca server): daftar → verifikasi → anggota. */
export function StagedFlowSteps() {
  return (
    <ol className="mt-6 space-y-3">
      {[
        {
          icon: UserPlus,
          title: "1. Daftar — data, kata sandi, setujui S&K",
          body: "Satu formulir di halaman Daftar: data diri, kata sandi untuk akun (langsung aktif), dan persetujuan Syarat & Ketentuan. Tidak ada pemilihan jalur yang membingungkan — semua pendaftar mulai dari sini.",
        },
        {
          icon: MailCheck,
          title: "2. Verifikasi email — menjadi anggota dengan No ID otomatis",
          body: "Tautan verifikasi dikirim otomatis (berlaku 48 jam, sekali pakai). Setelah diverifikasi, Anda menjadi anggota Srikandi Buana dan memperoleh No ID otomatis — akses dasbor, komunitas, dan forum langsung terbuka.",
        },
        {
          icon: Handshake,
          title: "3. Lengkapi profil & langkah lanjutan",
          body: "Lengkapi profil lengkap Anda — tentang diri, pendidikan, pengalaman, foto profil, dan banner. Bila mewakili lembaga, NGO, pemerintah, yayasan, atau mitra baru, keterlibatannya diajukan lewat jalur Mitra — tidak wajib, kapan saja.",
        },
      ].map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.title} className="flex items-start gap-3 rounded-2xl border border-line bg-white px-4 py-3.5">
            <Icon size={18} className="mt-0.5 shrink-0 text-primary-700" />
            <div>
              <p className="text-[13px] font-semibold text-ink">{item.title}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{item.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
