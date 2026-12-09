"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/**
 * WorkspaceTabs — satu-satunya widget tab/penyaring pill ruang kerja
 * (2026-12-09). Dipakai Komunitas (tab direktori), Forum (tab topik), Produk
 * (penyaring kategori), dan Dokumen (penyaring kategori) agar ukuran & posisi
 * pill konsisten dari satu sumber yang sama.
 */
export interface WorkspaceTabItem {
  key: string;
  label: string;
  icon?: ReactNode;
  /** Navigasi (server) — dipakai halaman berbasis URL. */
  href?: string;
  /** Status aktif (kontrol dari pemanggil). */
  active?: boolean;
  /** Aksi (client state) — dipakai direktori komunitas. */
  onSelect?: () => void;
}

export function WorkspaceTabs({
  items,
  ariaLabel,
}: {
  items: WorkspaceTabItem[];
  ariaLabel: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {items.map((item) => {
        const className = `inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12px] font-semibold transition ${
          item.active
            ? "border-primary-700 bg-primary-700 text-white"
            : "border-line bg-white text-ink2 hover:border-primary-300"
        }`;
        if (item.href) {
          return (
            <Link key={item.key} href={item.href} aria-current={item.active} className={className}>
              {item.icon}
              {item.label}
            </Link>
          );
        }
        return (
          <button key={item.key} type="button" onClick={item.onSelect} aria-pressed={item.active} className={className}>
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
