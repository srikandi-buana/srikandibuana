"use client";

import { useState } from "react";
import {
  setujuiPengajuanOrganisasi,
  tolakPengajuanOrganisasi,
} from "@/app/actions/onboarding-organisasi";
import { LABEL_STATUS_PENGAJUAN } from "@/lib/onboarding-organisasi";

export interface BarisPengajuanOrganisasi {
  id: string;
  referenceNo: string;
  legalName: string;
  shortName: string;
  requestedSlug: string;
  adminFullName: string;
  adminEmail: string;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  reviewedByName: string | null;
  organizationSlug: string | null;
}

type HasilKeputusan = { ok: boolean; message: string };

function labelStatus(status: string): string {
  return LABEL_STATUS_PENGAJUAN[status] ?? status;
}

export function PengajuanOrganisasiConsole({
  daftar,
  bisaUbah,
}: {
  daftar: BarisPengajuanOrganisasi[];
  bisaUbah: boolean;
}) {
  const [hasil, setHasil] = useState<Record<string, HasilKeputusan>>({});

  return (
    <div className="space-y-4">
      <div className="rounded-sb-sm border border-line bg-white p-4">
        <h1 className="text-[15px] font-semibold text-ink">Pengajuan Organisasi</h1>
        <p className="mt-1 text-[12px] leading-5 text-muted">
          Onboarding mandiri organisasi baru (self-serve): pengajuan datang dari halaman publik{" "}
          <code>/organisasi-baru</code>. <strong>Keputusan di tangan manusia</strong> — persetujuan
          memprovision organisasi lengkap (unit, bidang, administrator pertama, langganan Dasar) dengan
          audit <code>organization.provisioned</code>; penolakan wajib beralasan dan menghapus hash kata
          sandi pendaftar.
        </p>
      </div>

      {daftar.length === 0 ? (
        <div className="rounded-sb-sm border border-line bg-white p-4 text-[12px] text-muted">
          Belum ada pengajuan organisasi.
        </div>
      ) : null}

      {daftar.map((app) => {
        const kunci = app.id;
        return (
          <div key={kunci} className="rounded-sb-sm border border-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-ink">
                  {app.legalName}{" "}
                  <span className="font-normal text-muted">({app.shortName})</span>
                </p>
                <p className="mt-0.5 text-[12px] text-muted">
                  <code>{app.referenceNo}</code> · tautan <code>/{app.requestedSlug}</code> · diajukan{" "}
                  {app.createdAt}
                </p>
                <p className="mt-0.5 text-[12px] text-muted">
                  Administrator: {app.adminFullName} — {app.adminEmail}
                </p>
              </div>
              <div className="text-right">
                <span
                  className={
                    app.status === "menunggu"
                      ? "rounded-sb-sm border border-warning px-2 py-0.5 text-[11px] text-ink"
                      : app.status === "disetujui"
                        ? "rounded-sb-sm border border-success px-2 py-0.5 text-[11px] text-success"
                        : "rounded-sb-sm border border-danger px-2 py-0.5 text-[11px] text-danger"
                  }
                >
                  {labelStatus(app.status)}
                </span>
                {app.status !== "menunggu" ? (
                  <p className="mt-1 max-w-[36ch] text-[11px] text-muted">
                    {app.reviewedByName ?? "—"}
                    {app.reviewedAt ? ` · ${app.reviewedAt}` : ""}
                    {app.reviewNote ? ` — ${app.reviewNote}` : ""}
                    {app.organizationSlug ? ` · org /${app.organizationSlug}` : ""}
                  </p>
                ) : null}
              </div>
            </div>

            {bisaUbah && app.status === "menunggu" ? (
              <div className="mt-3 grid gap-2 border-t border-line pt-3 md:grid-cols-2">
                <form
                  action={async (formData: FormData) => {
                    const res = await setujuiPengajuanOrganisasi({
                      applicationId: String(formData.get("application_id") ?? ""),
                      catatan: String(formData.get("catatan") ?? ""),
                    });
                    setHasil((prev) => ({ ...prev, [kunci]: res }));
                  }}
                >
                  <input type="hidden" name="application_id" value={kunci} />
                  <label className="text-[11px] text-muted">
                    Catatan persetujuan (opsional)
                    <input
                      name="catatan"
                      maxLength={500}
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    />
                  </label>
                  <button
                    type="submit"
                    className="mt-1.5 rounded-sb-sm bg-primary px-3 py-1.5 text-[12px] font-semibold text-white"
                  >
                    Setujui &amp; provision organisasi
                  </button>
                </form>
                <form
                  action={async (formData: FormData) => {
                    const res = await tolakPengajuanOrganisasi({
                      applicationId: String(formData.get("application_id") ?? ""),
                      alasan: String(formData.get("alasan") ?? ""),
                    });
                    setHasil((prev) => ({ ...prev, [kunci]: res }));
                  }}
                >
                  <input type="hidden" name="application_id" value={kunci} />
                  <label className="text-[11px] text-muted">
                    Alasan penolakan (wajib, 3–500 karakter)
                    <input
                      name="alasan"
                      maxLength={500}
                      className="mt-0.5 w-full rounded-sb-sm border border-line px-2 py-1.5 text-[12px] text-ink"
                    />
                  </label>
                  <button
                    type="submit"
                    className="mt-1.5 rounded-sb-sm border border-danger px-3 py-1.5 text-[12px] font-semibold text-danger"
                  >
                    Tolak pengajuan
                  </button>
                </form>
              </div>
            ) : null}

            {hasil[kunci] ? (
              <p
                className={
                  hasil[kunci].ok
                    ? "mt-2 rounded-sb-sm border border-success p-2 text-[12px] text-success"
                    : "mt-2 rounded-sb-sm border border-danger p-2 text-[12px] text-danger"
                }
              >
                {hasil[kunci].message}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
