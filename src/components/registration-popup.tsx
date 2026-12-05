"use client";

import { useState } from "react";
import { ChevronLeft, GraduationCap, Handshake, IdCard } from "lucide-react";
import { Modal } from "@/components/act";
import { JoinForm } from "@/components/join-form";
import {
  CommunityInterestForm,
  StakeholderInterestForm,
} from "@/components/registration-pathway-forms";

export type PathwayKey = "keanggotaan" | "komunitas" | "mitra";

const PATHWAYS: Array<{
  key: PathwayKey;
  eyebrow: string;
  title: string;
  audience: string;
  process: string;
  cta: string;
  icon: typeof IdCard;
}> = [
  {
    key: "keanggotaan",
    eyebrow: "JALUR 1",
    title: "Keanggotaan Resmi",
    audience: "Warga yang ingin menjadi anggota organisasi secara formal.",
    process:
      "Jalur formal — verifikasi identitas, persetujuan, dan status keanggotaan mengikuti proses pengesahan yang berlaku. Status keanggotaan hanya berlaku pada jalur ini.",
    cta: "Ajukan keanggotaan resmi",
    icon: IdCard,
  },
  {
    key: "komunitas",
    eyebrow: "JALUR 2",
    title: "Komunitas & Partisipasi",
    audience: "Masyarakat atau individu yang ingin ikut kegiatan, belajar, berkontribusi, atau terlibat komunitas.",
    process:
      "Sederhana, tanpa proses pengesahan. Peserta komunitas tidak otomatis menjadi anggota resmi — Anda dapat memulai dari sini tanpa harus langsung menjadi anggota.",
    cta: "Ikut komunitas & kegiatan",
    icon: GraduationCap,
  },
  {
    key: "mitra",
    eyebrow: "JALUR 3",
    title: "Mitra & Pemangku Kepentingan",
    audience:
      "NGO, yayasan internasional, perusahaan, kementerian, pemerintah daerah, lembaga, maupun pihak pendukung.",
    process:
      "Jalur kelembagaan yang dicatat terpisah: bentuk keterlibatan, wilayah kerja, kewenangan, dan komitmen didokumentasikan untuk setiap mitra.",
    cta: "Ajukan kemitraan lembaga",
    icon: Handshake,
  },
];

function PathwayChooser({ onPick }: { onPick: (key: PathwayKey) => void }) {
  return (
    <div>
      <p className="text-[12px] leading-relaxed text-muted">
        Satu mekanisme pendaftaran tidak dipaksakan kepada semua pihak. Pilih jalur yang sesuai
        dengan peran Anda — semuanya dari formulir yang sama.
      </p>
      <div className="mt-3 space-y-2">
        {PATHWAYS.map((pathway) => {
          const Icon = pathway.icon;
          return (
            <button
              key={pathway.key}
              type="button"
              onClick={() => onPick(pathway.key)}
              className="flex w-full items-start gap-3 rounded-sb-sm border border-line bg-paper px-3.5 py-3 text-left transition hover:border-[var(--sb-success)] hover:bg-white"
            >
              <Icon size={18} className="mt-0.5 shrink-0 text-primary-700" />
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-ink">{pathway.title}</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{pathway.audience}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PathwayForm({ pathway, onBack }: { pathway: PathwayKey; onBack: () => void }) {
  const meta = PATHWAYS.find((item) => item.key === pathway)!;
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:underline"
      >
        <ChevronLeft size={13} /> Ganti jalur
      </button>
      <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted2">{meta.eyebrow}</p>
      <h3 className="mt-1 font-display text-[17px] font-semibold text-ink">{meta.title}</h3>
      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{meta.process}</p>
      <div className="mt-4">
        {pathway === "keanggotaan" ? <JoinForm /> : null}
        {pathway === "komunitas" ? <CommunityInterestForm /> : null}
        {pathway === "mitra" ? <StakeholderInterestForm /> : null}
      </div>
    </div>
  );
}

/**
 * PendaftaranPanel — daftar ringkas tiga jalur + SATU Popup Pendaftaran.
 * Semua formulir hidup di dalam popup ini (jangan sebarkan formulir ke halaman
 * terpisah); tombol per jalur membuka popup yang sama dengan jalur terpilih.
 */
export function PendaftaranPanel() {
  const [open, setOpen] = useState(false);
  const [pathway, setPathway] = useState<PathwayKey | null>(null);

  const openWith = (key: PathwayKey | null) => {
    setPathway(key);
    setOpen(true);
  };

  return (
    <>
      <div className="mt-6 rounded-2xl border border-line bg-white">
        {PATHWAYS.map((pathwayItem) => {
          const Icon = pathwayItem.icon;
          return (
            <article
              key={pathwayItem.key}
              className="flex flex-wrap items-start gap-x-4 gap-y-2.5 border-b border-line px-5 py-4 last:border-b-0"
            >
              <Icon size={18} className="mt-1 shrink-0 text-primary-700" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted2">{pathwayItem.eyebrow}</p>
                <h2 className="mt-0.5 font-display text-[16px] font-semibold text-ink">{pathwayItem.title}</h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  <span className="font-semibold text-ink2">Untuk siapa:</span> {pathwayItem.audience}{" "}
                  <span className="font-semibold text-ink2">Prosesnya:</span> {pathwayItem.process}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openWith(pathwayItem.key)}
                className="sb-btn sb-btn-outline min-h-10 shrink-0 text-[12px]"
              >
                {pathwayItem.cta}
              </button>
            </article>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => openWith(null)} className="sb-btn sb-btn-primary min-h-11">
          Buka formulir pendaftaran
        </button>
        <p className="text-[11px] leading-relaxed text-muted">
          Satu popup untuk semua jalur — pilih jalurnya di dalam formulir.
        </p>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Pendaftaran"
        description="Satu formulir untuk tiga jalur keterlibatan. Pilih jalur yang sesuai dengan peran Anda."
        width={640}
      >
        {pathway === null ? (
          <PathwayChooser onPick={(key) => setPathway(key)} />
        ) : (
          <PathwayForm pathway={pathway} onBack={() => setPathway(null)} />
        )}
      </Modal>
    </>
  );
}
