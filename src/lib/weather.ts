/**
 * Prakiraan cuaca — integrasi data eksternal BMKG (Digital Forecast / MEWS).
 *
 * Sumber: XML publik per provinsi (tanpa kunci API). Modul ini murni dan
 * dapat diuji tanpa jaringan: `fetcher` dapat disuntikkan dari tes, dan setiap
 * kegagalan (jaringan, HTTP, format) menghasilkan status `unavailable` —
 * halaman TIDAK menampilkan data tandingan yang belum terverifikasi.
 */

export const BMKG_DIGITAL_FORECAST_URL =
  "https://data.bmkg.go.id/DataMKG/MEWS/DigitalForecast/DigitalForecast-JawaTengah.xml";

export const DEFAULT_WEATHER_CITY = "Semarang";

/** Label kode cuaca BMKG (Digital Forecast). Kode tak dikenal → "Tidak diketahui". */
const WEATHER_LABELS: Record<number, string> = {
  0: "Cerah",
  1: "Cerah Berawan",
  2: "Berawan",
  3: "Berawan Tebal",
  4: "Udara Kabur",
  5: "Kabut",
  10: "Asap",
  45: "Kabut",
  48: "Kabut Beku",
  60: "Hujan Ringan",
  61: "Hujan Sedang",
  63: "Hujan Lebat",
  64: "Hujan Sangat Lebat",
  80: "Hujan Lokal",
  81: "Hujan",
  82: "Hujan Lebat",
  95: "Badai Petir",
  96: "Badai Petir",
  97: "Badai Petir",
};

const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function bmkgWeatherLabel(code: number | null): string {
  if (code === null || !Number.isFinite(code)) return "Tidak diketahui";
  return WEATHER_LABELS[code] ?? "Tidak diketahui";
}

export function isRainCode(code: number | null): boolean {
  return code !== null && Number.isFinite(code) && code >= 60;
}

function severityOf(code: number | null): number {
  if (code === null || !Number.isFinite(code)) return -1;
  if (code >= 95) return 8;
  if (code >= 82 || code === 63 || code === 64) return 7;
  if (code === 61 || code === 81) return 6;
  if (code === 60 || code === 80) return 5;
  if (code >= 4 && code <= 48) return 4;
  return code;
}

export interface WeatherSlot {
  timestamp: string; // "202612010700"
  timeLabel: string; // "07.00 WIB"
  temperatureC: number | null;
  humidityPercent: number | null;
  weatherCode: number | null;
  weatherLabel: string;
  windDegree: number | null;
  windSpeedKt: number | null;
}

export interface WeatherDay {
  date: string; // "2026-12-01"
  weekday: string; // "Selasa"
  slots: WeatherSlot[];
  tempMinC: number | null;
  tempMaxC: number | null;
  headlineLabel: string; // label berdasarkan slot paling ekstrem
  rainSignal: boolean;
}

export interface ParsedForecast {
  issuedAt: string | null; // "2026-11-30 06.00 WIB"
  days: WeatherDay[];
}

export type WeatherResult =
  | ({ status: "ok"; city: string; sourceUrl: string } & ParsedForecast)
  | { status: "unavailable"; reason: string };

/* ── Pembaca XML ringan (defensif terhadap urutan atribut & bentuk timerange) ── */

function attr(attrs: string, name: string): string | null {
  const match = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function* tagBlocks(xml: string, tag: string): Generator<{ attrs: string; body: string }> {
  const re = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    yield { attrs: match[1], body: match[2] };
  }
}

function valueTags(body: string): Array<{ timestamp: string; text: string }> {
  const out: Array<{ timestamp: string; text: string }> = [];
  const re = /<value\b([^>]*)>([^<]*)<\/value>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const timestamp = attr(match[1], "timestamp") ?? "";
    if (/^\d{12}$/.test(timestamp)) out.push({ timestamp, text: match[2].trim() });
  }
  return out;
}

function timeLabelOf(timestamp: string): string {
  return `${timestamp.slice(8, 10)}.${timestamp.slice(10, 12)} WIB`;
}

function dateOf(timestamp: string): string {
  return `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}`;
}

function weekdayOf(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "";
  return WEEKDAYS[parsed.getUTCDay()];
}

/**
 * Mengurai XML Digital Forecast BMKG untuk satu kota. Mengembalikan `null`
 * bila struktur tidak dapat dibaca atau kota tidak ditemukan — pemanggil
 * mengubahnya menjadi status `unavailable`, bukan data kosong palsu.
 */
export function parseBmkgDigitalForecast(xml: string, cityName: string): ParsedForecast | null {
  if (typeof xml !== "string" || !xml.includes("<")) return null;
  const city = cityName.trim().toLowerCase();
  if (!city) return null;

  let areaBody: string | null = null;
  for (const area of tagBlocks(xml, "area")) {
    const name = attr(area.attrs, "name");
    if (name && name.trim().toLowerCase() === city) {
      areaBody = area.body;
      break;
    }
  }
  if (areaBody === null) return null;

  const series: Record<"t" | "hu" | "weather" | "wd" | "ws", Map<string, number>> = {
    t: new Map(),
    hu: new Map(),
    weather: new Map(),
    wd: new Map(),
    ws: new Map(),
  };
  for (const parameter of tagBlocks(areaBody, "parameter")) {
    const id = attr(parameter.attrs, "id");
    if (!id || !(id in series)) continue;
    for (const value of valueTags(parameter.body)) {
      const parsed = Number.parseFloat(value.text);
      if (Number.isFinite(parsed)) series[id as keyof typeof series].set(value.timestamp, parsed);
    }
  }

  const timestamps = [...new Set([...series.t.keys(), ...series.hu.keys(), ...series.weather.keys(), ...series.wd.keys(), ...series.ws.keys()])].sort();
  if (!timestamps.length) return null;

  const byDate = new Map<string, WeatherSlot[]>();
  for (const timestamp of timestamps) {
    const weatherCode = series.weather.has(timestamp) ? series.weather.get(timestamp)! : null;
    const slot: WeatherSlot = {
      timestamp,
      timeLabel: timeLabelOf(timestamp),
      temperatureC: series.t.get(timestamp) ?? null,
      humidityPercent: series.hu.get(timestamp) ?? null,
      weatherCode,
      weatherLabel: bmkgWeatherLabel(weatherCode),
      windDegree: series.wd.get(timestamp) ?? null,
      windSpeedKt: series.ws.get(timestamp) ?? null,
    };
    const date = dateOf(timestamp);
    const bucket = byDate.get(date);
    if (bucket) bucket.push(slot);
    else byDate.set(date, [slot]);
  }

  const days: WeatherDay[] = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, slots]) => {
      const temps = slots.map((slot) => slot.temperatureC).filter((t): t is number => t !== null);
      let headline = slots[0];
      for (const slot of slots) {
        if (severityOf(slot.weatherCode) > severityOf(headline.weatherCode)) headline = slot;
      }
      return {
        date,
        weekday: weekdayOf(date),
        slots,
        tempMinC: temps.length ? Math.min(...temps) : null,
        tempMaxC: temps.length ? Math.max(...temps) : null,
        headlineLabel: headline.weatherLabel,
        rainSignal: slots.some((slot) => isRainCode(slot.weatherCode)),
      };
    });

  let issuedAt: string | null = null;
  const issueMatch = xml.match(/<issue>[\s\S]*?<timestamp>(\d{12})<\/timestamp>/);
  if (issueMatch) {
    issuedAt = `${dateOf(issueMatch[1])} ${timeLabelOf(issueMatch[1])}`;
  }

  return { issuedAt, days };
}

export interface LoadWeatherOptions {
  fetcher?: typeof fetch;
  cityName?: string;
  url?: string;
  timeoutMs?: number;
}

/**
 * Memuat prakiraan cuaca dari BMKG. Setiap kegagalan (jaringan, HTTP error,
 * payload tak terbaca) menghasilkan `{ status: "unavailable" }` beserta alasan
 * yang aman ditampilkan; tidak pernah melempar ke halaman.
 */
export async function loadWeatherForecast(options: LoadWeatherOptions = {}): Promise<WeatherResult> {
  const cityName = (options.cityName ?? DEFAULT_WEATHER_CITY).trim() || DEFAULT_WEATHER_CITY;
  const url = options.url ?? BMKG_DIGITAL_FORECAST_URL;
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12000;

  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    let response: Response;
    try {
      response = await fetcher(url, {
        signal: controller?.signal,
        headers: { accept: "application/xml, text/xml, */*" },
      } as RequestInit);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
    if (!response || !response.ok) {
      const status = response ? response.status : "tanpa respons";
      return { status: "unavailable", reason: `Sumber data BMKG merespons ${status}` };
    }
    const xml = await response.text();
    const parsed = parseBmkgDigitalForecast(xml, cityName);
    if (parsed === null) {
      return { status: "unavailable", reason: "Data prakiraan BMKG tidak dapat dibaca" };
    }
    return { status: "ok", city: cityName, sourceUrl: url, ...parsed };
  } catch {
    return { status: "unavailable", reason: "Koneksi ke sumber data BMKG gagal" };
  }
}
