"use client";

import { useState } from "react";
import { MessageCircle, Eye } from "lucide-react";
import { FORUM_DISKUSI_CONTOH, type ForumDiskusiContoh } from "@/lib/forum-landing-data";

/**
 * Tab daftar diskusi landing page forum (Terbaru / Terpopuler / Belum Terjawab)
 * mengikuti referensi desain. Sumber data masih DATA CONTOH
 * (src/lib/forum-landing-data.ts) — akan diganti data komunitas nyata.
 */

const TABS = [
  { key: "terbaru", label: "Terbaru" },
  { key: "terpopuler", label: "Terpopuler" },
  { key: "belum", label: "Belum Terjawab" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function urutkan(items: ForumDiskusiContoh[], tab: TabKey): ForumDiskusiContoh[] {
  const salinan = [...items];
  if (tab === "terpopuler") return salinan.sort((a, b) => b.dilihat - a.dilihat);
  if (tab === "belum") return salinan.sort((a, b) => a.balasan - b.balasan);
  return salinan;
}

export function ForumDiskusiTabs() {
  const [tab, setTab] = useState<TabKey>("terbaru");
  const items = urutkan(FORUM_DISKUSI_CONTOH, tab);

  return (
    <section id="diskusi" aria-labelledby="diskusi-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="diskusi-heading" className="text-[22px] font-extrabold text-[var(--sb-ink)]">
          Diskusi Terbaru
        </h2>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Urutan diskusi">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-4 py-2 text-[12.5px] font-bold transition ${
                tab === t.key
                  ? "bg-[var(--sb-primary-700)] text-white"
                  : "bg-white text-[var(--sb-ink-2)] border border-[var(--sb-border-strong)] hover:bg-[var(--sb-surface-2)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 divide-y divide-[var(--sb-border)] rounded-2xl border border-[var(--sb-border)] bg-white">
        {items.map((d) => (
          <article key={d.judul} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--sb-primary-100)] text-[11px] font-bold text-[var(--sb-primary-800)]"
            >
              {d.inisialPenulis}
            </span>
            <div className="min-w-[200px] flex-1">
              <h3 className="text-[14px] font-bold leading-snug text-[var(--sb-ink)]">{d.judul}</h3>
              <p className="mt-0.5 text-[11.5px] text-[var(--sb-muted-2)]">
                {d.penulis} · {d.kategori} · {d.waktu}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11.5px] text-[var(--sb-muted-2)]">
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                <b className="text-[var(--sb-ink-2)]">{d.balasan}</b> Balasan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5" aria-hidden />
                <b className="text-[var(--sb-ink-2)]">{d.dilihat}</b> Dilihat
              </span>
            </div>
            <div className="flex items-center gap-2 border-l border-[var(--sb-border)] pl-4">
              <span
                aria-hidden
                className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--sb-accent-100)] text-[10px] font-bold text-[var(--sb-accent-700)]"
              >
                {d.inisialTerakhir}
              </span>
              <div className="leading-tight">
                <p className="text-[11px] font-semibold text-[var(--sb-ink-2)]">{d.penulisTerakhir}</p>
                <p className="text-[10.5px] text-[var(--sb-muted-2)]">{d.aktivitasTerakhir}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
