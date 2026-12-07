"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, GraduationCap, Handshake, MailCheck, UserPlus } from "lucide-react";
import { Modal } from "@/components/act";
import { JoinForm } from "@/components/join-form";
import { StakeholderInterestForm } from "@/components/registration-pathway-forms";

export type RegistrationStep = "daftar" | "keanggotaan" | "mitra";

const STEP_TITLES: Record<RegistrationStep, string> = {
  daftar: "Daftar Kontributor",
  keanggotaan: "Ajukan Keanggotaan Resmi",
  mitra: "Mitra & Pemangku Kepentingan",
};

const STEP_DESCRIPTIONS: Record<RegistrationStep, string> = {
  daftar:
    "Langkah 1 — pendaftaran akun + Kontributor (dengan persetujuan S&K) ada di halaman Daftar. Setelah verifikasi email Anda tercatat sebagai Kontributor.",
  keanggotaan:
    "Langkah lanjutan — pengajuan formal keanggotaan resmi. Verifikasi identitas, persetujuan, dan status keanggotaan mengikuti proses pengesahan yang berlaku.",
  mitra:
    "Langkah lanjutan — keterlibatan kelembagaan. Bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen dicatat terpisah untuk setiap mitra.",
};

/**
 * PendaftaranPanel — formulir berjenjang dalam SATU popup: daftar komunitas
 * (+ S&K, verifikasi email otomatis) → setelah terdaftar sebagai Kontributor memilih
 * Keanggotaan Resmi atau Mitra & Pemangku Kepentingan. Pemisahan jalur di
 * sistem hanya untuk keperluan administrasi.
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
          Satu formulir di halaman Daftar: akun + setujui S&amp;K → verifikasi email → tercatat
          sebagai Kontributor → pilih langkah lanjutan bila diperlukan.
        </p>
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-[11px] font-semibold text-ink2">Sudah terdaftar sebagai Kontributor?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => openAt("keanggotaan")} className="sb-btn sb-btn-outline min-h-10 text-[12px]">
              <GraduationCap size={15} /> Ajukan Keanggotaan Resmi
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
              Pendaftaran (akun + Kontributor, dengan persetujuan S&amp;K) berada di halaman
              Daftar — satu formulir, satu alur.
            </p>
            <Link href="/gabung" className="sb-btn sb-btn-primary mt-3 min-h-11">
              <UserPlus size={16} /> Buka halaman Daftar
            </Link>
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
              {step === "keanggotaan" ? <JoinForm /> : null}
              {step === "mitra" ? <StakeholderInterestForm /> : null}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/** Peta langkah berjenjang untuk halaman (dibaca server): daftar → verifikasi → lanjutan. */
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
          title: "2. Verifikasi email — otomatis tercatat sebagai Kontributor",
          body: "Tautan verifikasi dikirim otomatis (berlaku 48 jam, sekali pakai). Setelah diverifikasi, Anda tercatat sebagai Kontributor Srikandi Buana.",
        },
        {
          icon: Handshake,
          title: "3. Pilih langkah lanjutan (opsional)",
          body: "Setelah terdaftar, Anda dapat mengajukan Keanggotaan Resmi (proses formal) atau mendaftar sebagai Mitra & Pemangku Kepentingan — kapan saja, tidak harus sekarang.",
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
