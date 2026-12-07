"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { changeOwnPassword } from "@/app/actions/account-settings";

/**
 * Kartu "Keamanan akun" — ganti kata sandi. Dipakai halaman Pengaturan
 * pengguna (`/app/pengaturan`); diekstrak dari profil-client agar pengaturan
 * akun terpisah dari halaman Profil.
 */
export function AccountSecurityCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function savePassword() {
    if (pending) return;
    setError(null);
    setMessage(null);
    setPending(true);
    try {
      const result = await changeOwnPassword({ currentPassword, newPassword, confirmPassword });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage(result.message);
    } catch {
      setError("Pengaturan keamanan belum dapat disimpan. Periksa koneksi lalu coba kembali.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Keamanan akun" subtitle="Ganti kata sandi akun Anda. Perubahan akan mencabut sesi pada perangkat lain." action={<ShieldCheck size={14} className="text-muted2" />} />
      <form onSubmit={(event) => { event.preventDefault(); void savePassword(); }} className="space-y-3 p-4">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink2" htmlFor="current-account-password">Kata sandi saat ini</label>
          <input id="current-account-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required maxLength={256} className="sb-input w-full" />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink2" htmlFor="new-account-password">Kata sandi baru</label>
          <input id="new-account-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required minLength={12} maxLength={256} className="sb-input w-full" />
          <p className="mt-1 text-[10px] text-muted2">Minimal 12 karakter.</p>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-ink2" htmlFor="confirm-account-password">Ulangi kata sandi baru</label>
          <input id="confirm-account-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} maxLength={256} className="sb-input w-full" />
        </div>
        {error ? <p className="rounded-sb-sm border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[11.5px] text-[var(--sb-danger)]" role="alert">{error}</p> : null}
        {message ? <p className="rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-3 py-2 text-[11.5px] text-[var(--sb-success)]" role="status">{message}</p> : null}
        <button type="submit" disabled={pending || !currentPassword || !newPassword || !confirmPassword} className="sb-btn sb-btn-primary w-full justify-center disabled:cursor-wait disabled:opacity-60">
          {pending ? "Memperbarui…" : "Perbarui kata sandi"}
        </button>
      </form>
    </Card>
  );
}
