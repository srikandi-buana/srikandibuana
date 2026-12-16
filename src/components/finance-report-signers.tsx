"use client";

import { useState } from "react";
import { Badge, Card, CardHeader, Notice } from "@/components/ui";
import { configureFinanceReportSigners } from "@/app/actions/finance-report-ratification";

export interface SignerUserOption {
  id: string;
  name: string;
}

export interface SignerSeatValue {
  position: number;
  role_label: string;
  signer_user_id: string;
}

export function FinanceReportSigners({
  canConfigure,
  users,
  seats,
}: {
  canConfigure: boolean;
  users: SignerUserOption[];
  seats: SignerSeatValue[];
}) {
  const seatAt = (position: number): SignerSeatValue =>
    seats.find((seat) => seat.position === position) ?? { position, role_label: "", signer_user_id: "" };
  const [role1, setRole1] = useState(seatAt(1).role_label);
  const [user1, setUser1] = useState(seatAt(1).signer_user_id);
  const [role2, setRole2] = useState(seatAt(2).role_label);
  const [user2, setUser2] = useState(seatAt(2).signer_user_id);
  const [role3, setRole3] = useState(seatAt(3).role_label);
  const [user3, setUser3] = useState(seatAt(3).signer_user_id);

  const rows = [
    { position: 1, role: role1, setRole: setRole1, user: user1, setUser: setUser1, placeholder: "Contoh: Ketua" },
    { position: 2, role: role2, setRole: setRole2, user: user2, setUser: setUser2, placeholder: "Contoh: Bendahara" },
    { position: 3, role: role3, setRole: setRole3, user: user3, setUser: setUser3, placeholder: "Contoh: Penasihat / Donor" },
  ];

  return (
    <Card>
      <CardHeader
        title="Penandatangan laporan keuangan formal"
        subtitle="Konfigurasi mengikuti keputusan kebijakan Bab 28 — diisi oleh pengurus"
        action={<Badge tone={seats.length ? "success" : "warning"}>{seats.length ? `${seats.length} kursi aktif` : "Belum ditetapkan"}</Badge>}
      />
      <div className="px-4 pb-4">
        <Notice tone="info" title="Aplikasi tidak menetapkan kebijakan">
          Siapa yang berwenang menandatangani laporan keuangan (Ketua, Bendahara, donor, dsb.)
          adalah keputusan organisasi (Bab 28). Isi kursi di bawah sesuai keputusan pengurus;
          selama kosong, alur pengesahan formal tidak tersedia.
        </Notice>

        {canConfigure ? (
          <form action={configureFinanceReportSigners} className="mt-3 space-y-2.5">
            {rows.map((row) => (
              <div key={row.position} className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor={`signer-role-${row.position}`} className="mb-1 block text-[10px] font-semibold text-ink2">
                    Kursi {row.position} — label peran
                  </label>
                  <input
                    id={`signer-role-${row.position}`}
                    name={`role_label_${row.position}`}
                    maxLength={80}
                    value={row.role}
                    onChange={(event) => row.setRole(event.target.value)}
                    placeholder={row.placeholder}
                    className="sb-input !w-[180px] !py-1.5 text-[10.5px]"
                  />
                </div>
                <div>
                  <label htmlFor={`signer-user-${row.position}`} className="mb-1 block text-[10px] font-semibold text-ink2">
                    Akun penandatangan
                  </label>
                  <select
                    id={`signer-user-${row.position}`}
                    name={`signer_user_id_${row.position}`}
                    value={row.user}
                    onChange={(event) => row.setUser(event.target.value)}
                    className="sb-input !w-[220px] !py-1.5 text-[10.5px]"
                  >
                    <option value="">— kosong —</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.id}>{user.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" className="sb-btn-primary !px-3 !py-1.5 text-[10.5px]">Simpan konfigurasi</button>
              <button type="submit" name="clear" value="1" className="sb-btn-ghost !px-3 !py-1.5 text-[10.5px]">Kosongkan</button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-[11px] text-muted2">
            Hanya pengurus dengan kewenangan persetujuan yang dapat mengubah konfigurasi ini.
          </p>
        )}
      </div>
    </Card>
  );
}
