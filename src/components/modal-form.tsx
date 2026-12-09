"use client";

import { useState, type ReactNode } from "react";
import { Modal } from "@/components/act";

/**
 * ModalForm — pola baku input data dashboard: tombol pemicu membuka dialog
 * berisi formulir (children dapat dirender server dengan server action).
 * Satu pintu untuk semua kasus serupa; jangan menambah formulir inline panjang
 * di dalam daftar.
 *
 * Dialognya sendiri dibangun di atas Modal (act.tsx) — satu sumber perilaku
 * dialog: focus trap keyboard, Escape, kunci scroll, dan pemulihan fokus —
 * sehingga tidak ada dua implementasi dialog yang bisa berbeda gaya.
 *
 * 2026-12-09 (forum CRUD): dua perluasan kompatibel ke belakang —
 * - `renderTrigger(open)`: komposisi pemicu kustom (mis. bar komposer forum
 *   dengan dua tombol yang membuka dialog yang sama);
 * - `children` sebagai fungsi `(close) => ReactNode`: formulir dapat menutup
 *   dialog setelah aksi sukses (mis. `state.ok` dari useActionState).
 */
export function ModalForm({
  title,
  subtitle,
  triggerLabel,
  triggerIcon,
  triggerTone = "outline",
  triggerClassName,
  renderTrigger,
  size = "lg",
  children,
}: {
  title: string;
  subtitle?: string;
  triggerLabel?: string;
  triggerIcon?: ReactNode;
  triggerTone?: "primary" | "accent" | "outline" | "ghost";
  triggerClassName?: string;
  /** Pemicu kustom (mis. beberapa tombol dalam satu bar). Bertanggung jawab memanggil `open`. */
  renderTrigger?: (open: () => void) => ReactNode;
  size?: "md" | "lg";
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      {renderTrigger ? (
        renderTrigger(() => setOpen(true))
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={triggerClassName ?? `sb-btn sb-btn-${triggerTone}`}
        >
          {triggerIcon} {triggerLabel}
        </button>
      )}
      <Modal
        open={open}
        onClose={close}
        title={title}
        description={subtitle}
        width={size === "lg" ? 768 : 512}
      >
        {typeof children === "function" ? children(close) : children}
      </Modal>
    </>
  );
}
