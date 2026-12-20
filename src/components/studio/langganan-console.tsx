"use client";

import { useState } from "react";
import { setLanggananOrganisasi } from "@/app/actions/langganan";
import {
  PREMIUM_MODULES,
  SUBSCRIPTION_PLANS,
  TIER_URUT,
  type PremiumModuleKey,
  type TierKey,
} from "@/config/subscription-plans";
import type { BarisLanggananOrganisasi } from "@/lib/subscription";

type HasilSimpan = { ok: boolean; message: string };

const LABEL_STATUS: Record<string, string> = {
  aktif: "Aktif",
  masa_tenggang: "Masa tenggang",
  berakhir: "Berakhir",
};

function labelModul(keys: readonly PremiumModuleKey[]): string {
  if (keys.length === 0) return "— (tanpa modul premium)";
  return keys.map((key) => PREMIUM_MODULES[key].label).join(", ");
}

export function LanggananConsole({
  daftar,
  bisaUbah,
}: {
  daftar: BarisLanggananOrganisasi[];
  bisaUbah: boolean;
}) {
  const [hasil, setHasil] = useState<Record<string, HasilSimpan>>({});

  return (
    <div className="space-y-4">
      <div className="rounded-sb-sm border border-line bg-white p-4">
        <h1 className="text-[15px] font-semibold text-ink">Langganan &amp; Paket</h1>
        <p className="mt-1 text-[12px] leading-5 text-muted">
          Model langganan bertingkat (Dasar → Pro → Lembaga) dengan paywall modul premium
          (AI, integrasi bank, aplikasi mobile). <strong>Penagihan uang dikelola manual di luar platform</strong> —
          perubahan di halaman ini mencatat KEPUTUSAN langganan, bukan pembayaran; setiap perubahan
          tercatat permanen di audit (<code>subscription.changed</code>). Paywall adalah batas komersial;
          batas keamanan tetap hak akses per peran.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                <th className="py-1.5 pr-3 font-semibold">Paket</th>
                <th className="py-1.5 pr-3 font-semibold">Posisi</th>
                <th className="py-1.5 pr-3 font-semibold">Modul premium terbuka</th>
              </tr>
            </thead>
            <tbody>
              {TIER_URUT.map((tier) => (
                <tr key={tier} className="border-b border-line last:border-0">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{SUBSCRIPTION_PLANS[tier].label}</td>
                  <td className="py-1.5 pr-3 text-muted">{SUBSCRIPTION_PLANS[tier].tagline}</td>
                  <td className="py-1.5 pr-3 text-ink2">{labelModul(SUBSCRIPTION_PLANS[tier].modules)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!bisaUbah ? (
        <div className="rounded-sb-sm border border-line bg-white p-4 text-[12px] text-muted">
          Anda dapat melihat status langganan seluruh organisasi. Perubahan hanya dapat dilakukan
          oleh <strong>super admin platform</strong>.
        </div>
      ) : null}

      <div className="space-y-3">
        {daftar.map((org) => {
          const kunci = org.organizationId;
          const hasilOrg = hasil[kunci];
          return (
            <div key={kunci} className="rounded-sb-sm border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold text-ink">{org.nama}</div>
                  <div className="text-[11px] text-muted">
                    <code>{org.slug}</code> · organisasi: {org.statusOrganisasi}
                  </div>
                </div>
                <div className="text-right text-[11.5px]">
                  <div className="font-semibold text-ink">
                    Paket {SUBSCRIPTION_PLANS[org.tier].label} · {LABEL_STATUS[org.status] ?? org.status}
                  </div>
                  <div className="text-muted">
                    Berlaku {org.validFrom ?? "—"} s.d. {org.validUntil ?? "tanpa batas"}
                  </div>
                  {org.grantReason ? (
                    <div className="max-w-[42ch] text-muted">
                      {org.grantReason}
                      {org.grantedByName ? ` — ${org.grantedByName}` : ""}
                    </div>
                  ) : null}
                </div>
              </div>

              {bisaUbah ? (
                <form
                  className="mt-3 grid gap-2 border-t border-line pt-3 md:grid-cols-[1fr_1fr_1fr_auto]"
                  action={async (formData: FormData) => {
                    const res = await setLanggananOrganisasi({
                      organizationId: String(formData.get("organization_id") ?? ""),
                      tier: String(formData.get("tier") ?? ""),
                      status: String(formData.get("status") ?? ""),
                      validUntil: String(formData.get("valid_until") ?? "") || null,
                      alasan: String(formData.get("alasan") ?? ""),
                    });
                    setHasil((prev) => ({ ...prev, [kunci]: res }));
                  }}
                >
                  <input type="hidden" name="organization_id" value={kunci} />
                  <label className="text-[11px] text-muted">
                    Paket
                    <select
                      name="tier"
                      defaultValue={org.tier}
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    >
                      {TIER_URUT.map((tier) => (
                        <option key={tier} value={tier}>
                          {SUBSCRIPTION_PLANS[tier].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-muted">
                    Status
                    <select
                      name="status"
                      defaultValue={org.status}
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    >
                      {(["aktif", "masa_tenggang", "berakhir"] as const).map((status) => (
                        <option key={status} value={status}>
                          {LABEL_STATUS[status]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-muted">
                    Berakhir (kosong = tanpa batas)
                    <input
                      type="date"
                      name="valid_until"
                      defaultValue={org.validUntil ?? ""}
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    />
                  </label>
                  <label className="text-[11px] md:col-span-3 text-muted">
                    Alasan keputusan (3–500 karakter, wajib)
                    <textarea
                      name="alasan"
                      rows={2}
                      required
                      placeholder="Mis.: perpanjangan paket Pro tahun 2027, kuitansi diterima bendahara."
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    />
                  </label>
                  <button
                    type="submit"
                    className="h-9 self-end rounded-sb-sm bg-ink px-4 text-[12px] font-semibold text-white"
                  >
                    Simpan keputusan
                  </button>
                </form>
              ) : null}

              {hasilOrg ? (
                <p
                  className={`mt-2 text-[11.5px] ${hasilOrg.ok ? "text-success" : "text-danger"}`}
                  role="status"
                >
                  {hasilOrg.message}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
