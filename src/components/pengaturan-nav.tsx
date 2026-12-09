"use client";

import { useEffect, useState } from "react";

const SECTIONS = [
  { id: "profil-pribadi", label: "01. Profil pribadi" },
  { id: "cv-pendidikan", label: "02. Pendidikan" },
  { id: "cv-pengalaman", label: "03. Pengalaman" },
  { id: "cv-keterampilan", label: "04. Keterampilan" },
  { id: "akun", label: "05. Akun" },
  { id: "keamanan", label: "06. Keamanan" },
  { id: "privasi", label: "07. Privasi" },
  { id: "sosial", label: "08. Sosial" },
  { id: "notifikasi", label: "09. Notifikasi" },
  { id: "komunikasi", label: "10. Komunikasi" },
];

/**
 * Navigasi bagian internal halaman Pengaturan — daftar bagian di sisi kiri
 * (deretan chip pada layar kecil). Tautan langsung bekerja tanpa JavaScript
 * (anchor murni); status aktif hanya penyempurnaan visual.
 */
export function PengaturanNav() {
  const [active, setActive] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (SECTIONS.some((section) => section.id === hash)) setActive(hash);
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <nav aria-label="Bagian pengaturan" className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:overflow-visible lg:pb-0">
      {SECTIONS.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          onClick={() => setActive(section.id)}
          aria-current={active === section.id}
          className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-[12px] font-semibold transition ${
            active === section.id
              ? "border-primary-600 bg-primary-600 text-white"
              : "border-line bg-white text-ink2 hover:border-primary-300"
          }`}
        >
          {section.label}
        </a>
      ))}
    </nav>
  );
}
