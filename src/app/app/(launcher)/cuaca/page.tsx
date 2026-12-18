import type { Metadata } from "next";
import { CloudSun, ExternalLink, RotateCw, TriangleAlert } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import {
  BMKG_DIGITAL_FORECAST_URL,
  DEFAULT_WEATHER_CITY,
  loadWeatherForecast,
} from "@/lib/weather";
import { Badge, Card, CardHeader, Notice, PageHeader, SummaryStrip } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Prakiraan Cuaca" };

/** Prakiraan di-cache 30 menit agar sopan terhadap sumber eksternal BMKG. */
export const revalidate = 1800;

/**
 * Prakiraan cuaca — integrasi data eksternal (BMKG Digital Forecast).
 * Halaman ini menampilkan data apa adanya dari sumber; bila sumber tidak
 * terjangkau, halaman menampilkan status tidak tersedia, bukan angka palsu.
 */
export default async function CuacaPage() {
  await requireIdentity();
  const cuaca = await loadWeatherForecast();

  if (cuaca.status === "unavailable") {
    return (
      <div className="pb-10">
        <PageHeader
          eyebrow="Informasi umum"
          title="Prakiraan cuaca tidak dapat dimuat"
          description={`Sumber data eksternal BMKG untuk ${DEFAULT_WEATHER_CITY} sedang tidak terjangkau. Tidak ditampilkan data tandingan yang belum terverifikasi.`}
          actions={
            <a href="/app/cuaca" className="sb-btn sb-btn-outline">
              <RotateCw size={15} /> Muat ulang
            </a>
          }
        />
        <Notice tone="danger" title="Data prakiraan tidak tersedia">
          {cuaca.reason}. Coba muat ulang beberapa saat lagi, atau lihat prakiraan resmi di{" "}
          <a href="https://www.bmkg.go.id" target="_blank" rel="noreferrer" className="underline">
            situs BMKG
          </a>
          .
        </Notice>
      </div>
    );
  }

  const [hariIni, ...sisa] = cuaca.days;
  const tigaHari = cuaca.days.slice(0, 3);
  const hariBerhujan = tigaHari.filter((hari) => hari.rainSignal).length;
  const slotSiang = hariIni
    ? hariIni.slots.reduce((terbaik, slot) =>
        Math.abs(Number(slot.timestamp.slice(8, 10)) - 13) <
        Math.abs(Number(terbaik.timestamp.slice(8, 10)) - 13)
          ? slot
          : terbaik,
      )
    : null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Informasi umum"
        title="Prakiraan cuaca"
        description={`Prakiraan untuk ${cuaca.city} dari BMKG (Digital Forecast)${cuaca.issuedAt ? ` · terbit ${cuaca.issuedAt}` : ""}.`}
        actions={
          <a href={BMKG_DIGITAL_FORECAST_URL} target="_blank" rel="noreferrer" className="sb-btn sb-btn-outline">
            <ExternalLink size={15} /> Sumber data
          </a>
        }
      />

      <SummaryStrip
        title="Ringkasan cuaca"
        subtitle="Angka ringkas dari data eksternal BMKG untuk perencanaan kegiatan lapangan."
        items={[
          {
            label: "Hari ini",
            value: hariIni ? `${hariIni.tempMinC ?? "—"}–${hariIni.tempMaxC ?? "—"}°C` : "—",
            note: hariIni ? hariIni.headlineLabel : "Belum ada data",
            href: "#prakiraan-harian",
            action: "Buka prakiraan harian",
          },
          {
            label: "Hari berhujan",
            value: hariBerhujan,
            note: "Dari 3 hari ke depan",
            href: "#prakiraan-harian",
            action: "Buka prakiraan harian",
          },
          {
            label: "Kelembapan siang",
            value: slotSiang && slotSiang.humidityPercent !== null ? `${Math.round(slotSiang.humidityPercent)}%` : "—",
            note: slotSiang ? slotSiang.timeLabel : "Belum ada data",
            href: "#prakiraan-harian",
            action: "Buka prakiraan harian",
          },
          {
            label: "Hari terpantau",
            value: cuaca.days.length,
            note: cuaca.issuedAt ? `Terbit ${cuaca.issuedAt}` : "Jam terbit tidak tersedia",
            href: "#prakiraan-harian",
            action: "Buka prakiraan harian",
          },
        ]}
      />

      <div id="prakiraan-harian" className="mt-5 grid gap-4 md:grid-cols-2">
        {[hariIni, ...sisa].filter(Boolean).map((hari) => (
          <Card key={hari.date}>
            <CardHeader
              title={`${hari.weekday}, ${formatDateID(hari.date, "short")}`}
              subtitle={`${hari.tempMinC ?? "—"}–${hari.tempMaxC ?? "—"}°C · ${hari.headlineLabel}`}
              action={
                hari.rainSignal ? (
                  <Badge tone="warning"><TriangleAlert size={12} /> Hujan</Badge>
                ) : (
                  <Badge tone="neutral"><CloudSun size={12} /> Kering</Badge>
                )
              }
            />
            <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-4">
              {hari.slots.map((slot) => (
                <div key={slot.timestamp} className="rounded-[10px] border border-line p-2.5">
                  <div className="font-mono text-[10.5px] text-muted2">{slot.timeLabel}</div>
                  <div className="mt-1 text-[12px] font-semibold text-ink">{slot.weatherLabel}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {slot.temperatureC !== null ? `${slot.temperatureC}°C` : "—"}
                    {slot.humidityPercent !== null ? ` · RH ${Math.round(slot.humidityPercent)}%` : ""}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted2">
                    {slot.windSpeedKt !== null ? `Angin ${Math.round(slot.windSpeedKt)} knot` : "Angin —"}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-5">
        <Notice tone="info" title="Data eksternal, bukan jaminan lapangan">
          Prakiraan berasal dari{" "}
          <a href="https://www.bmkg.go.id" target="_blank" rel="noreferrer" className="underline">
            BMKG
          </a>{" "}
          dan dapat berubah sewaktu-waktu. Gunakan sebagai bahan pertimbangan; keputusan kegiatan
          lapangan tetap memperhatikan kondisi lokal dan pengumuman resmi di wilayah masing-masing.
        </Notice>
      </div>
    </div>
  );
}
