"use client";

import { useState, type ReactNode } from "react";
import { Modal } from "@/components/act";

/**
 * ModalForm — pola baku input data dashboard: tombol pemicu membuka dialog
 * berisi formulir (children dapat dirender server dengan server action).
 * Satu pintu untuk semua kasus serupa; jangan menambah formulir inline panjang
 * di dalam daftar.
 *
 * Dialognya sendiri kini dibangun di atas Modal (act.tsx) — satu sumber
 * perilaku dialog: focus trap keyboard, Escape, kunci scroll, dan pemulihan
 * fokus — sehingga tidak ada dua implementasi dialog yang bisa berbeda gaya.
 */
export function ModalForm({
  title,
  subtitle,
  triggerLabel,
  triggerIcon,
  triggerTone = "outline",
  triggerClassName,
  size = "lg",
  children,
}: {
  title: string;
  subtitle?: string;
  triggerLabel: string;
  triggerIcon?: ReactNode;
  triggerTone?: "primary" | "outline" | "ghost";
  triggerClassName?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={triggerClassName ?? `sb-btn sb-btn-${triggerTone}`}
      >
        {triggerIcon} {triggerLabel}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={subtitle}
        width={size === "lg" ? 768 : 512}
      >
        {children}
      </Modal>
    </>
  );
}
