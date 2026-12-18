/**
 * test-weather-forecast.mjs — Prakiraan Cuaca (langkah 36, integrasi data
 * eksternal BMKG). Menguji src/lib/weather.ts tanpa jaringan: parser XML
 * Digital Forecast (dua kota, kode cuaca, suhu, kelembapan, angin), peta label
 * kode BMKG, degradasi `unavailable` untuk setiap kegagalan (jaringan/HTTP/
 * format), dan kawat halaman + navigasi.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const moduleUrl = (source) => "data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64");

const weather = await import(moduleUrl(read("../src/lib/weather.ts")));
const { parseBmkgDigitalForecast, loadWeatherForecast, bmkgWeatherLabel, BMKG_DIGITAL_FORECAST_URL } = weather;

/* ── 1. Parser XML Digital Forecast + label kode ── */
/* Tag parameter dibangun saat runtime agar literal penutup tidak mengganggu. */
const openP = (id, desc) => "<" + "parameter id=\"" + id + "\" description=\"" + desc + "\" type=\"hourly\">";
const closeP = "<" + "/" + "parameter>";
const nilai = (ts, unit, v) => "<value timestamp=\"" + ts + "\" unit=\"" + unit + "\">" + v + "</value>";

const baris = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  "<data>",
  "  <forecast>",
  "    <issue>",
  "      <timestamp>202611300600</timestamp>",
  "      <name>202611300600</name>",
  "    </issue>",
  "    " + '<area id="5002262" name="Semarang" type="region" longitude="110.4203" latitude="-6.9667">',
  "    " + openP("t", "Temperature"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010100", "C", 24),
  "        " + nilai("202612010700", "C", 30),
  "        " + nilai("202612011300", "C", 28),
  "        " + nilai("202612011900", "C", 25),
  "      </timerange>",
  '      <timerange type="hourly">',
  "        " + nilai("202612020100", "C", 24),
  "        " + nilai("202612020700", "C", 29),
  "        " + nilai("202612021300", "C", 27),
  "        " + nilai("202612021900", "C", 26),
  "      </timerange>",
  "    " + closeP,
  "    " + openP("hu", "Humidity"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010100", "%", 90),
  "        " + nilai("202612010700", "%", 70),
  "        " + nilai("202612011300", "%", 75),
  "        " + nilai("202612011900", "%", 85),
  "      </timerange>",
  '      <timerange type="hourly">',
  "        " + nilai("202612020100", "%", 88),
  "        " + nilai("202612020700", "%", 72),
  "        " + nilai("202612021300", "%", 78),
  "        " + nilai("202612021900", "%", 84),
  "      </timerange>",
  "    " + closeP,
];
baris.push(
  "    " + openP("weather", "Weather"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010100", "", 0),
  "        " + nilai("202612010700", "", 1),
  "        " + nilai("202612011300", "", 2),
  "        " + nilai("202612011900", "", 60),
  "      </timerange>",
  '      <timerange type="hourly">',
  "        " + nilai("202612020100", "", 3),
  "        " + nilai("202612020700", "", 63),
  "        " + nilai("202612021300", "", 95),
  "        " + nilai("202612021900", "", 1),
  "      </timerange>",
  "    " + closeP,
  "    " + openP("wd", "Wind Direction"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010100", "deg", 180),
  "        " + nilai("202612010700", "deg", 200),
  "        " + nilai("202612011300", "deg", 220),
  "        " + nilai("202612011900", "deg", 190),
  "      </timerange>",
  "    " + closeP,
  "    " + openP("ws", "Wind Speed"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010100", "kt", 5),
  "        " + nilai("202612010700", "kt", 8),
  "        " + nilai("202612011300", "kt", 12),
  "        " + nilai("202612011900", "kt", 6),
  "      </timerange>",
  "    " + closeP,
  "    </area>",
  "    " + '<area id="5002328" name="Demak" type="region" longitude="110.6400" latitude="-6.8900">',
  "    " + openP("t", "Temperature"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010700", "C", 31),
  "      </timerange>",
  "    " + closeP,
  "    " + openP("weather", "Weather"),
  '      <timerange type="hourly">',
  "        " + nilai("202612010700", "", 1),
  "      </timerange>",
  "    " + closeP,
  "    </area>",
  "  </forecast>",
  "</data>",
);
const xml = baris.join("\n");

const semarang = parseBmkgDigitalForecast(xml, "Semarang");
assert.ok(semarang, "kota Semarang ditemukan");
assert.equal(semarang.issuedAt, "2026-11-30 06.00 WIB", "jam terbit ikut terbaca");
assert.equal(semarang.days.length, 2, "dua hari terpantau");
assert.deepEqual(semarang.days.map((h) => h.date), ["2026-12-01", "2026-12-02"]);
assert.deepEqual(semarang.days.map((h) => h.weekday), ["Selasa", "Rabu"]);

const hari1 = semarang.days[0];
assert.equal(hari1.slots.length, 4, "4 slot per hari");
assert.equal(hari1.tempMinC, 24);
assert.equal(hari1.tempMaxC, 30);
assert.equal(hari1.headlineLabel, "Hujan Ringan", "headline = slot paling ekstrem");
assert.equal(hari1.rainSignal, true);
assert.equal(hari1.slots[1].timeLabel, "07.00 WIB");
assert.equal(hari1.slots[1].temperatureC, 30);
assert.equal(hari1.slots[1].humidityPercent, 70);
assert.equal(hari1.slots[1].weatherLabel, "Cerah Berawan");
assert.equal(hari1.slots[1].windDegree, 200);
assert.equal(hari1.slots[1].windSpeedKt, 8);

const hari2 = semarang.days[1];
assert.equal(hari2.headlineLabel, "Badai Petir", "kode 95 mengalahkan 63 walau datang belakangan");
assert.equal(hari2.rainSignal, true);
assert.equal(hari2.tempMinC, 24);
assert.equal(hari2.tempMaxC, 29);

const demak = parseBmkgDigitalForecast(xml, "  demak ");
assert.ok(demak, "pencocokan kota tidak peduli kapital/spasi");
assert.equal(demak.days.length, 1);
assert.equal(demak.days[0].headlineLabel, "Cerah Berawan");
assert.equal(demak.days[0].rainSignal, false);

assert.equal(parseBmkgDigitalForecast(xml, "Tegal"), null, "kota tak dikenal → null");
assert.equal(parseBmkgDigitalForecast("<data></data>", "Semarang"), null, "tanpa area → null");
assert.equal(parseBmkgDigitalForecast("", "Semarang"), null, "payload kosong → null");

assert.equal(bmkgWeatherLabel(0), "Cerah");
assert.equal(bmkgWeatherLabel(95), "Badai Petir");
assert.equal(bmkgWeatherLabel(42), "Tidak diketahui", "kode tak dikenal tidak menebak");
assert.equal(bmkgWeatherLabel(null), "Tidak diketahui");
assert.match(BMKG_DIGITAL_FORECAST_URL, /^https:\/\/data\.bmkg\.go\.id\/.*DigitalForecast-JawaTengah\.xml$/);
console.log("PASS 1/3 parser: kota, hari, slot, headline ekstrem, label kode, jam terbit");

/* ── 2. Pemuat: sukses + semua jalur degradasi ── */
const fetcherOk = async () => ({ ok: true, status: 200, text: async () => xml });
const hasil = await loadWeatherForecast({ fetcher: fetcherOk });
assert.equal(hasil.status, "ok");
assert.equal(hasil.city, "Semarang", "kota bawaan");
assert.equal(hasil.days.length, 2);

const hasilDemak = await loadWeatherForecast({ fetcher: fetcherOk, cityName: "Demak" });
assert.equal(hasilDemak.status, "ok");
assert.equal(hasilDemak.city, "Demak");

const gagalJaringan = await loadWeatherForecast({ fetcher: async () => { throw new Error("ECONNREFUSED"); } });
assert.equal(gagalJaringan.status, "unavailable");
assert.match(gagalJaringan.reason, /BMKG/, "alasan menyebut sumber");

const gagalHttp = await loadWeatherForecast({ fetcher: async () => ({ ok: false, status: 503, text: async () => "" }) });
assert.equal(gagalHttp.status, "unavailable");
assert.match(gagalHttp.reason, /503/);

const payloadAneh = await loadWeatherForecast({ fetcher: async () => ({ ok: true, status: 200, text: async () => "<html>halaman jaga</html>" }) });
assert.equal(payloadAneh.status, "unavailable");
assert.match(payloadAneh.reason, /tidak dapat dibaca/);
console.log("PASS 2/3 pemuat: sukses + degradasi jaringan/HTTP/format tanpa melempar");

/* ── 3. Kawat halaman + navigasi ── */
const halaman = read("../src/app/app/(launcher)/cuaca/page.tsx");
assert.match(halaman, /loadWeatherForecast/, "halaman memakai pemuat cuaca");
assert.match(halaman, /requireIdentity\(\)/, "halaman terbuka untuk pengguna terotentikasi");
assert.match(halaman, /revalidate = 1800/, "cache ISR 30 menit");
assert.match(halaman, /status === "unavailable"/, "degradasi tidak tersedia ditangani");
assert.match(halaman, /bmkg/i, "sumber data disebut");

const akses = read("../src/lib/app-access.ts");
assert.match(akses, /"\/app\/cuaca"/, "nav launcher mengizinkan /app/cuaca");

const konfigurasi = read("../src/config/apps.ts");
assert.match(konfigurasi, /label: "Prakiraan Cuaca", href: "\/app\/cuaca"/, "menu anggota memuat Prakiraan Cuaca");
console.log("PASS 3/3 kawat: halaman, degradasi, allowlist nav, menu anggota");
