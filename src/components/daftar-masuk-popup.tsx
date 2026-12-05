"use client";

import { useState } from "react";
import { LogIn, UserPlus } from "lucide-react";
import { Modal } from "@/components/act";
import { GabungForm } from "@/components/gabung-form";
import { LoginForm } from "@/components/login-form";
import type { LoginPageContent } from "@/lib/login-page-content";

type AuthMode = "daftar" | "masuk";

/**
 * Popup daftar/masuk dengan sakelar mode — satu dialog, dua mode.
 * Daftar: formulir gabungan (akun + komunitas + S&K). Masuk: login akun.
 */
export function DaftarMasukPopup({
  initialMode = "daftar",
  autoOpen = false,
  loginContent,
}: {
  initialMode?: AuthMode;
  autoOpen?: boolean;
  loginContent: LoginPageContent;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [open, setOpen] = useState(autoOpen);

  const openWith = (next: AuthMode) => {
    setMode(next);
    setOpen(true);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className="sb-btn sb-btn-primary min-h-11" onClick={() => openWith("daftar")}>
          <UserPlus size={16} /> Daftar
        </button>
        <button type="button" className="sb-btn sb-btn-outline min-h-11" onClick={() => openWith("masuk")}>
          <LogIn size={16} /> Masuk
        </button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={mode === "daftar" ? "Daftar" : "Masuk"}
        width={480}
      >
        <div role="tablist" aria-label="Daftar atau masuk" className="grid grid-cols-2 gap-1 rounded-full border border-line bg-paper p-1">
          {(["daftar", "masuk"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold capitalize transition ${
                mode === m ? "bg-white text-ink shadow-[var(--sb-shadow-sm)]" : "text-muted hover:text-ink"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="mt-4">
          {mode === "daftar" ? <GabungForm /> : <LoginForm content={loginContent} />}
        </div>
      </Modal>
    </>
  );
}
