"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  createSensorDevice,
  rotateSensorSecret,
  updateSensorDeviceStatus,
  updateSensorThresholds,
} from "@/app/actions/sensor";
import { METRIK, evaluasiAmbang, type PetaAmbang } from "@/lib/sensor";
import type { PerangkatSensor, PeringatanTerbuka } from "@/lib/sensor-data";

const waktu = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso))
    : "—";

const SEBUTAN_STATUS: Record<string, string> = { active: "Aktif", paused: "Dijeda", retired: "Pensiun" };
const SEBUTAN_SASARAN: Record<string, string> = { lahan: "Lahan", kolam: "Kolam", kandang: "Kandang", lainnya: "Lainnya" };
const SEBUTAN_PERINGATAN: Record<string, string> = { di_batas_atas: "Melewati ambang atas", di_batas_bawah: "Di bawah ambang bawah" };

type BarisAmbang = { metric: string; min: string; max: string };

function barisDariPeta(peta: PetaAmbang): BarisAmbang[] {
  return Object.entries(peta).map(([metric, ambang]) => ({
    metric,
    min: ambang.min !== undefined ? String(ambang.min) : "",
    max: ambang.max !== undefined ? String(ambang.max) : "",
  }));
}

function ChipPeringatan({ peringatan }: { peringatan: PeringatanTerbuka }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#fee2e2] px-2 py-0.5 text-[10.5px] font-semibold text-[#b91c1c]">
      <BellRing className="h-3 w-3" aria-hidden />
      {METRIK[peringatan.metric]?.label ?? peringatan.metric}: {SEBUTAN_PERINGATAN[peringatan.kind] ?? peringatan.kind}
    </span>
  );
}

export function SensorConsole({
  fieldSlug,
  canManage,
  initialDevices,
}: {
  fieldSlug: string;
  canManage: boolean;
  initialDevices: PerangkatSensor[];
}) {
  const [devices, setDevices] = useState<PerangkatSensor[]>(initialDevices);
  const [pesan, setPesan] = useState("");
  const [tokenSekali, setTokenSekali] = useState("");
  const [sedangKirim, setSedangKirim] = useState(false);
  const [terakhir, setTerakhir] = useState<string | null>(null);
  const [barisAmbang, setBarisAmbang] = useState<Record<string, BarisAmbang[]>>({});
  const [alasanStatus, setAlasanStatus] = useState<Record<string, string>>({});
  const isMounted = useRef(true);

  const muatUlang = useCallback(async () => {
    try {
      const res = await fetch(`/api/sensor/readings?field=${encodeURIComponent(fieldSlug)}`, { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; devices?: PerangkatSensor[]; serverTime?: string };
      if (data.ok && data.devices && isMounted.current) {
        setDevices(data.devices);
        setTerakhir(data.serverTime ?? new Date().toISOString());
      }
    } catch { /* polling gagal diamkan; coba lagi pada interval berikutnya */ }
  }, [fieldSlug]);

  useEffect(() => {
    isMounted.current = true;
    const jadwal = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void muatUlang();
    }, 30_000);
    return () => {
      isMounted.current = false;
      clearInterval(jadwal);
    };
  }, [muatUlang]);

  async function aksi<T extends { ok: boolean; message: string; token?: string }>(kerja: Promise<T>) {
    setSedangKirim(true);
    try {
      const hasil = await kerja;
      setPesan(hasil.message);
      setTokenSekali(hasil.ok ? hasil.token ?? "" : "");
      if (hasil.ok) await muatUlang();
    } finally {
      setSedangKirim(false);
    }
  }

  const deviceRows = (id: string, peta: PetaAmbang): BarisAmbang[] => barisAmbang[id] ?? barisDariPeta(peta);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Sensor IoT kolam & lahan — pembacaan apa adanya dari perangkat terdaftar.{" "}
          {terakhir ? <span>Pembaruan otomatis tiap 30 detik · diperbarui {waktu(terakhir)}.</span> : <span>Pembaruan otomatis tiap 30 detik.</span>}
        </p>
        <button
          type="button"
          onClick={() => void muatUlang()}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-semibold text-ink hover:bg-paper"
        >
          <RefreshCw className="h-3 w-3" aria-hidden /> Muat ulang
        </button>
      </div>

      {pesan ? (
        <p className="rounded border border-border bg-paper px-3 py-2 text-xs text-ink">{pesan}</p>
      ) : null}
      {tokenSekali ? (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-ink">
          <p className="font-semibold">Token perangkat (hanya ditampilkan sekali):</p>
          <code className="mt-1 block break-all rounded bg-white px-2 py-1 text-[11px]">{tokenSekali}</code>
          <button
            type="button"
            onClick={() => void navigator.clipboard?.writeText(tokenSekali)}
            className="mt-1 rounded border border-amber-400 px-2 py-0.5 text-[11px] font-semibold"
          >
            Salin token
          </button>
        </div>
      ) : null}

      {canManage ? (
        <details className="rounded border border-border bg-paper">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
            <Plus className="mr-1 inline h-3 w-3" aria-hidden /> Daftarkan perangkat baru
          </summary>
          <form
            className="grid gap-2 px-3 pb-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void aksi(createSensorDevice({
                fieldKey: fieldSlug,
                deviceCode: String(form.get("deviceCode") ?? ""),
                name: String(form.get("name") ?? ""),
                targetKind: String(form.get("targetKind") ?? ""),
                targetLabel: String(form.get("targetLabel") ?? ""),
                locationNote: String(form.get("locationNote") ?? ""),
              }));
            }}
          >
            <label className="text-[11px] font-semibold">Kode perangkat
              <input name="deviceCode" required placeholder="KOLAM-01" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Nama
              <input name="name" required placeholder="Sensor kolam timur" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold">Jenis sasaran
              <select name="targetKind" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm">
                {Object.entries(SEBUTAN_SASARAN).map(([nilai, label]) => <option key={nilai} value={nilai}>{label}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold">Label sasaran (opsional)
              <input name="targetLabel" placeholder="Kolam timur" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <label className="text-[11px] font-semibold sm:col-span-2">Catatan lokasi (opsional)
              <input name="locationNote" placeholder="Depan gudang pakan" className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" />
            </label>
            <button type="submit" disabled={sedangKirim} className="rounded bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
              Daftarkan perangkat
            </button>
          </form>
        </details>
      ) : null}

      {devices.length === 0 ? (
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-sm text-muted">
          Belum ada perangkat sensor terdaftar untuk bidang ini.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {devices.map((device) => {
            const rows = deviceRows(device.id, device.thresholds);
            return (
              <section key={device.id} className="rounded border border-border bg-paper p-3">
                <header className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold">{device.name}</h3>
                  <code className="rounded bg-white px-1.5 py-0.5 text-[10.5px]">{device.deviceCode}</code>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold">
                    {SEBUTAN_SASARAN[device.targetKind] ?? device.targetKind}
                    {device.targetLabel ? ` · ${device.targetLabel}` : ""}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    device.status === "active" ? "bg-[#dcfce7] text-[#166534]" : device.status === "paused" ? "bg-[#fef9c3] text-[#854d0e]" : "bg-white text-muted"
                  }`}>
                    {SEBUTAN_STATUS[device.status] ?? device.status}
                  </span>
                </header>
                <p className="mt-1 text-[11px] text-muted">
                  Terakhir terhubung {waktu(device.lastSeenAt)}
                  {device.locationNote ? ` · ${device.locationNote}` : ""}
                </p>

                {device.alerts.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {device.alerts.map((peringatan, index) => <ChipPeringatan key={`${peringatan.metric}-${index}`} peringatan={peringatan} />)}
                  </div>
                ) : null}

                <table className="mt-2 w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-muted">
                      <th className="py-1">Metrik</th>
                      <th className="py-1">Nilai</th>
                      <th className="py-1">Waktu catat</th>
                      <th className="py-1">Ambang</th>
                    </tr>
                  </thead>
                  <tbody>
                    {device.readings.length === 0 ? (
                      <tr><td colSpan={4} className="py-1 text-muted">Belum ada pembacaan masuk.</td></tr>
                    ) : device.readings.map((baris) => {
                      const hasil = evaluasiAmbang(device.thresholds ?? {}, baris.metric, baris.value);
                      return (
                        <tr key={baris.metric} className="border-t border-border/60">
                          <td className="py-1">{METRIK[baris.metric]?.label ?? baris.metric}</td>
                          <td className="py-1 font-semibold">{baris.value} {baris.unit}</td>
                          <td className="py-1 text-muted">{waktu(baris.recordedAt)}</td>
                          <td className="py-1">
                            {hasil === "tanpa_ambang" ? <span className="text-muted">tanpa ambang</span> : (
                              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                hasil === "aman" ? "bg-[#dcfce7] text-[#166534]" : "bg-[#fee2e2] text-[#b91c1c]"
                              }`}>
                                {hasil === "aman" ? "aman" : SEBUTAN_PERINGATAN[hasil] ?? hasil}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {canManage ? (
                  <div className="mt-3 space-y-2 border-t border-border/60 pt-2">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Ambang batas (opsional per metrik)</p>
                    {rows.map((baris, index) => (
                      <div key={`${baris.metric}-${index}`} className="flex flex-wrap items-center gap-1">
                        <select
                          value={baris.metric}
                          onChange={(event) => {
                            const next = [...rows];
                            next[index] = { ...baris, metric: event.target.value };
                            setBarisAmbang((lama) => ({ ...lama, [device.id]: next }));
                          }}
                          className="rounded border border-border px-1 py-0.5 text-[11px]"
                        >
                          {Object.entries(METRIK).map(([nilai, definisi]) => <option key={nilai} value={nilai}>{definisi.label}</option>)}
                        </select>
                        <input
                          value={baris.min}
                          placeholder="min"
                          onChange={(event) => {
                            const next = [...rows];
                            next[index] = { ...baris, min: event.target.value };
                            setBarisAmbang((lama) => ({ ...lama, [device.id]: next }));
                          }}
                          className="w-16 rounded border border-border px-1 py-0.5 text-[11px]"
                        />
                        <input
                          value={baris.max}
                          placeholder="maks"
                          onChange={(event) => {
                            const next = [...rows];
                            next[index] = { ...baris, max: event.target.value };
                            setBarisAmbang((lama) => ({ ...lama, [device.id]: next }));
                          }}
                          className="w-16 rounded border border-border px-1 py-0.5 text-[11px]"
                        />
                        <button
                          type="button"
                          aria-label="Hapus baris ambang"
                          onClick={() => setBarisAmbang((lama) => ({ ...lama, [device.id]: rows.filter((_, i) => i !== index) }))}
                          className="rounded p-1 text-muted hover:bg-white"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setBarisAmbang((lama) => ({ ...lama, [device.id]: [...rows, { metric: "ph", min: "", max: "" }] }))}
                        className="rounded border border-border px-2 py-1 text-[11px] font-semibold"
                      >
                        <Plus className="mr-1 inline h-3 w-3" aria-hidden /> Tambah metrik
                      </button>
                      <button
                        type="button"
                        disabled={sedangKirim}
                        onClick={() => {
                          const peta: PetaAmbang = {};
                          for (const baris of rows) {
                            const min = baris.min.trim() === "" ? undefined : Number(baris.min);
                            const max = baris.max.trim() === "" ? undefined : Number(baris.max);
                            if (min === undefined && max === undefined) continue;
                            peta[baris.metric] = { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
                          }
                          void aksi(updateSensorThresholds(device.id, peta));
                        }}
                        className="rounded bg-ink px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
                      >
                        Simpan ambang
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={alasanStatus[device.id] ?? ""}
                        onChange={(event) => setAlasanStatus((lama) => ({ ...lama, [device.id]: event.target.value }))}
                        placeholder="Alasan perubahan status (wajib)"
                        className="min-w-[180px] flex-1 rounded border border-border px-2 py-1 text-[11px]"
                      />
                      {(["active", "paused", "retired"] as const)
                        .filter((tujuan) => tujuan !== device.status)
                        .map((tujuan) => (
                          <button
                            key={tujuan}
                            type="button"
                            disabled={sedangKirim}
                            onClick={() => void aksi(updateSensorDeviceStatus(device.id, tujuan, alasanStatus[device.id] ?? ""))}
                            className="rounded border border-border px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                          >
                            {tujuan === "active" ? "Aktifkan" : tujuan === "paused" ? "Jeda" : "Pensiunkan"}
                          </button>
                        ))}
                      <button
                        type="button"
                        disabled={sedangKirim}
                        onClick={() => {
                          if (typeof window !== "undefined" && !window.confirm("Ganti token perangkat? Token lama langsung tidak berlaku.")) return;
                          void aksi(rotateSensorSecret(device.id));
                        }}
                        className="rounded border border-border px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                      >
                        Ganti token
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
