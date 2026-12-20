"use client";

import { useState } from "react";
import { BadgeCheck, CreditCard, ImagePlus, XCircle } from "lucide-react";
import {
  ajukanKlaimPembayaran,
  createPaymentChannel,
  setPaymentChannelActive,
  verifikasiKlaimPembayaran,
} from "@/app/actions/pembayaran-digital";
import type { KanalBayar, KlaimBayar } from "@/lib/pembayaran-data";

const waktu = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
const rupiah = (nilai: number) => `Rp ${new Intl.NumberFormat("id-ID").format(nilai)}`;

const SEBUTAN_STATUS: Record<string, string> = {
  menunggu_verifikasi: "Menunggu verifikasi",
  diterima: "Diterima",
  ditolak: "Ditolak",
};

type OrderOption = { id: string; referenceNo: string; total: number; paid: number };
type RegisterOption = { id: string; name: string };

async function unggahBerkas(file: File, category: string): Promise<{ ok: boolean; id?: string; pesan: string }> {
  const data = new FormData();
  data.set("file", file);
  data.set("category", category);
  data.set("scope_kind", "self");
  const res = await fetch("/api/files", { method: "POST", body: data });
  const hasil = (await res.json()) as { id?: string; error?: string; message?: string };
  if (!res.ok || !hasil.id) return { ok: false, pesan: hasil.error ?? "Unggah berkas gagal." };
  return { ok: true, id: hasil.id, pesan: hasil.message ?? "Berkas terunggah." };
}

export function PembayaranConsole({
  canManage,
  canVerify,
  canClaim,
  initialChannels,
  initialClaims,
  orderOptions,
  registerOptions,
}: {
  canManage: boolean;
  canVerify: boolean;
  canClaim: boolean;
  initialChannels: KanalBayar[];
  initialClaims: KlaimBayar[];
  orderOptions: OrderOption[];
  registerOptions: RegisterOption[];
}) {
  const [pesan, setPesan] = useState("");
  const [sedangKirim, setSedangKirim] = useState(false);
  const [registerPerKlaim, setRegisterPerKlaim] = useState<Record<string, string>>({});

  async function aksi<T extends { ok: boolean; message: string }>(kerja: Promise<T>) {
    setSedangKirim(true);
    try {
      const hasil = await kerja;
      setPesan(hasil.message);
      if (hasil.ok && typeof window !== "undefined") window.location.reload();
    } finally {
      setSedangKirim(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        Kanal pembayaran digital (QRIS / VA) milik organisasi — pelanggan membayar lewat kanal ini lalu mengajukan
        klaim beserta bukti. <strong>Klaim bukan pembayaran</strong>: pengurus memverifikasi bukti terhadap mutasi
        bank/e-wallet nyata sebelum uang dicatatkan. Penerima klaim tidak boleh memverifikasi klaimnya sendiri.
      </p>
      {pesan ? <p className="rounded border border-border bg-paper px-3 py-2 text-xs text-ink">{pesan}</p> : null}

      {canManage ? (
        <details className="rounded border border-border bg-paper">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
            <ImagePlus className="mr-1 inline h-3 w-3" aria-hidden /> Tambah kanal pembayaran
          </summary>
          <form
            className="grid gap-2 px-3 pb-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const berkas = form.get("qrFile");
              let qrAssetId: string | null = null;
              setSedangKirim(true);
              try {
                if (berkas instanceof File && berkas.size > 0) {
                  const unggah = await unggahBerkas(berkas, "qris");
                  if (!unggah.ok || !unggah.id) {
                    setPesan(unggah.pesan);
                    return;
                  }
                  qrAssetId = unggah.id;
                }
                const hasil = await createPaymentChannel({
                  kind: String(form.get("kind") ?? ""),
                  label: String(form.get("label") ?? ""),
                  provider: String(form.get("provider") ?? ""),
                  accountNumber: String(form.get("accountNumber") ?? ""),
                  holderName: String(form.get("holderName") ?? ""),
                  instructions: String(form.get("instructions") ?? ""),
                  qrAssetId,
                });
                setPesan(hasil.message);
                if (hasil.ok && typeof window !== "undefined") window.location.reload();
              } finally {
                setSedangKirim(false);
              }
            }}
          >
            <label className="text-[11px] font-semibold">Jenis
              <select name="kind" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                <option value="qris">QRIS</option>
                <option value="va">Virtual Account / transfer bank</option>
              </select>
            </label>
            <label className="text-[11px] font-semibold">Label
              <input name="label" required placeholder="QRIS KWT Srikandi Buana" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Bank / e-wallet
              <input name="provider" placeholder="BSI" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Nomor rekening / VA / merchant
              <input name="accountNumber" placeholder="7123456789" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Nama pemegang
              <input name="holderName" placeholder="KWT Srikandi Buana" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Gambar QRIS (opsional)
              <input name="qrFile" type="file" accept="image/png,image/jpeg,image/webp" className="mt-1 w-full text-xs" />
            </label>
            <label className="text-[11px] font-semibold sm:col-span-2">Petunjuk pembayaran (opsional)
              <input name="instructions" maxLength={1000} placeholder="Bayar sesuai nominal, unggah bukti transfer." className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <button type="submit" disabled={sedangKirim} className="rounded bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
              Simpan kanal
            </button>
          </form>
        </details>
      ) : null}

      <section className="grid gap-3 lg:grid-cols-2">
        {initialChannels.map((kanal) => (
          <article key={kanal.id} className="rounded border border-border bg-paper p-3">
            <header className="flex flex-wrap items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted" aria-hidden />
              <h3 className="text-sm font-semibold">{kanal.label}</h3>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold">{kanal.kind === "qris" ? "QRIS" : "VA / Transfer"}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${kanal.isActive ? "bg-[#dcfce7] text-[#166534]" : "bg-white text-muted"}`}>
                {kanal.isActive ? "Aktif" : "Nonaktif"}
              </span>
              {canManage ? (
                <button
                  type="button"
                  disabled={sedangKirim}
                  onClick={() => void aksi(setPaymentChannelActive(kanal.id, !kanal.isActive, kanal.isActive ? "Dinonaktifkan dari konsol pembayaran" : "Diaktifkan kembali dari konsol pembayaran"))}
                  className="ml-auto rounded border border-border px-2 py-0.5 text-[10.5px] font-semibold disabled:opacity-60"
                >
                  {kanal.isActive ? "Nonaktifkan" : "Aktifkan"}
                </button>
              ) : null}
            </header>
            <dl className="mt-2 space-y-0.5 text-[11px]">
              {kanal.provider ? <div><dt className="inline text-muted">Bank/e-wallet: </dt><dd className="inline">{kanal.provider}</dd></div> : null}
              {kanal.accountNumber ? <div><dt className="inline text-muted">Nomor: </dt><dd className="inline font-mono">{kanal.accountNumber}</dd></div> : null}
              {kanal.holderName ? <div><dt className="inline text-muted">Pemegang: </dt><dd className="inline">{kanal.holderName}</dd></div> : null}
            </dl>
            {kanal.instructions ? <p className="mt-1 text-[11px] text-muted">{kanal.instructions}</p> : null}
            {kanal.qrAssetId ? (
              <img src={`/api/files/${kanal.qrAssetId}`} alt={`QRIS ${kanal.label}`} className="mt-2 h-40 w-40 rounded border border-border bg-white object-contain p-1" />
            ) : null}
          </article>
        ))}
      </section>

      {canClaim ? (
        <details className="rounded border border-border bg-paper">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
            <BadgeCheck className="mr-1 inline h-3 w-3" aria-hidden /> Ajukan klaim "sudah bayar"
          </summary>
          <form
            className="grid gap-2 px-3 pb-3 sm:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const berkas = form.get("proofFile");
              if (!(berkas instanceof File) || berkas.size === 0) {
                setPesan("Pilih bukti transfer (gambar/PDF, maksimum 3 MiB).");
                return;
              }
              setSedangKirim(true);
              try {
                const unggah = await unggahBerkas(berkas, "bukti-bayar");
                if (!unggah.ok || !unggah.id) {
                  setPesan(unggah.pesan);
                  return;
                }
                const hasil = await ajukanKlaimPembayaran({
                  orderId: String(form.get("orderId") ?? ""),
                  channelId: String(form.get("channelId") ?? ""),
                  amount: Number(form.get("amount") ?? 0),
                  payerNote: String(form.get("payerNote") ?? ""),
                  proofAssetId: unggah.id,
                });
                setPesan(hasil.message);
                if (hasil.ok && typeof window !== "undefined") window.location.reload();
              } finally {
                setSedangKirim(false);
              }
            }}
          >
            <label className="text-[11px] font-semibold">Pesanan
              <select name="orderId" required className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                <option value="">— pilih pesanan —</option>
                {orderOptions.map((pesanan) => (
                  <option key={pesanan.id} value={pesanan.id}>
                    {pesanan.referenceNo} · sisa {rupiah(Math.max(0, pesanan.total - pesanan.paid))}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold">Kanal pembayaran
              <select name="channelId" required className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                <option value="">— pilih kanal aktif —</option>
                {initialChannels.filter((kanal) => kanal.isActive).map((kanal) => (
                  <option key={kanal.id} value={kanal.id}>{kanal.label}</option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold">Nominal dibayar (Rp)
              <input name="amount" type="number" min={1} step="0.01" required className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Bukti transfer
              <input name="proofFile" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required className="mt-1 w-full text-xs" />
            </label>
            <label className="text-[11px] font-semibold sm:col-span-2">Catatan pembeli (opsional)
              <input name="payerNote" maxLength={300} className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <button type="submit" disabled={sedangKirim} className="rounded bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
              Ajukan klaim
            </button>
          </form>
        </details>
      ) : null}

      <section className="rounded border border-border bg-paper">
        <h3 className="border-b border-border/60 px-3 py-2 text-[10.5px] font-bold uppercase tracking-wide text-muted">
          Antrean klaim pembayaran
        </h3>
        {initialClaims.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted">Belum ada klaim pembayaran digital.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {initialClaims.map((klaim) => (
              <li key={klaim.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                <span className="font-semibold">{klaim.orderRef}</span>
                <span>{rupiah(klaim.amount)}</span>
                <span className="text-muted">{klaim.channelLabel}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  klaim.status === "diterima" ? "bg-[#dcfce7] text-[#166534]"
                    : klaim.status === "ditolak" ? "bg-[#fee2e2] text-[#b91c1c]"
                      : "bg-[#fef9c3] text-[#854d0e]"
                }`}>
                  {SEBUTAN_STATUS[klaim.status] ?? klaim.status}
                </span>
                <a href={`/api/files/${klaim.proofAssetId}`} target="_blank" rel="noreferrer" className="underline">
                  bukti
                </a>
                <span className="text-muted">{waktu(klaim.createdAt)}{klaim.creatorName ? ` · ${klaim.creatorName}` : ""}</span>
                {klaim.payerNote ? <span className="w-full text-[11px] text-muted">"{klaim.payerNote}"</span> : null}
                {klaim.status === "ditolak" && klaim.rejectReason ? (
                  <span className="w-full text-[11px] text-[#b91c1c]">Alasan: {klaim.rejectReason}</span>
                ) : null}
                {canVerify && klaim.status === "menunggu_verifikasi" ? (
                  <span className="ml-auto flex flex-wrap items-center gap-1">
                    <select
                      value={registerPerKlaim[klaim.id] ?? ""}
                      onChange={(event) => setRegisterPerKlaim((lama) => ({ ...lama, [klaim.id]: event.target.value }))}
                      className="rounded border border-border px-1 py-0.5 text-[11px]"
                    >
                      <option value="">register tujuan…</option>
                      {registerOptions.map((register) => <option key={register.id} value={register.id}>{register.name}</option>)}
                    </select>
                    <button
                      type="button"
                      disabled={sedangKirim || !(registerPerKlaim[klaim.id] ?? "")}
                      onClick={() => void aksi(verifikasiKlaimPembayaran({
                        claimId: klaim.id, accept: true, cashAccountId: registerPerKlaim[klaim.id] ?? "",
                      }))}
                      className="inline-flex items-center gap-1 rounded bg-ink px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-60"
                    >
                      <BadgeCheck className="h-3 w-3" aria-hidden /> Terima &amp; catat
                    </button>
                    <button
                      type="button"
                      disabled={sedangKirim}
                      onClick={() => {
                        const alasan = typeof window !== "undefined" ? window.prompt("Alasan penolakan (wajib, 3–500 karakter):") : null;
                        if (!alasan || alasan.trim().length < 3) {
                          setPesan("Penolakan butuh alasan minimal 3 karakter.");
                          return;
                        }
                        void aksi(verifikasiKlaimPembayaran({ claimId: klaim.id, accept: false, reason: alasan }));
                      }}
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] font-semibold"
                    >
                      <XCircle className="h-3 w-3" aria-hidden /> Tolak
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
