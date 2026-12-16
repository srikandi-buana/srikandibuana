/**
 * Rekonsiliasi bank (Kas & Bank) — murni data & logika lokal tanpa kueri dan
 * tanpa layanan API berbayar: parser CSV mutasi rekening koran, kunci baris
 * (dedupe), serta enjin pencocokan ke kandidat baris jurnal terposting.
 * Pencocokan hanya menautkan catatan — tidak mengubah saldo buku besar.
 */

export interface MutasiCsvRow {
  baris: number;
  tanggal: string;
  deskripsi: string;
  referensi: string;
  arah: "masuk" | "keluar";
  nilai: number;
}

export interface MutasiCsvGalat {
  baris: number;
  pesan: string;
}

export interface ParseMutasiHasil {
  rows: MutasiCsvRow[];
  galat: MutasiCsvGalat[];
}

export interface KandidatJurnal {
  lineId: string;
  tanggal: string;
  arah: "masuk" | "keluar";
  nilai: number;
  label: string;
}

export interface MutasiUntukPasang {
  id: string;
  tanggal: string;
  arah: "masuk" | "keluar";
  nilai: number;
}

const HARI_MS = 86_400_000;

function sahTanggalIso(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [tahun, bulan, hari] = value.split("-").map(Number);
  if (bulan < 1 || bulan > 12 || hari < 1) return false;
  const date = new Date(Date.UTC(tahun, bulan - 1, hari));
  return date.getUTCFullYear() === tahun && date.getUTCMonth() === bulan - 1 && date.getUTCDate() === hari;
}

/** Terima YYYY-MM-DD, DD/MM/YYYY, atau DD-MM-YYYY → tanggal ISO atau null. */
export function parseTanggal(token: string): string | null {
  const value = token.trim();
  if (sahTanggalIso(value)) return value;
  const cocok = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(value);
  if (!cocok) return null;
  const hari = Number(cocok[1]);
  const bulan = Number(cocok[2]);
  const tahun = Number(cocok[3]);
  const iso = `${tahun}-${String(bulan).padStart(2, "0")}-${String(hari).padStart(2, "0")}`;
  return sahTanggalIso(iso) ? iso : null;
}

/**
 * Terima nilai gaya Indonesia/Inggris ("1.234.567,89" / "1234.56" / "Rp 5.000")
 * → angka positif dengan presisi 2 desimal, atau null. Aturan pemisah: bila
 * keduanya ada, pemisah terakhir = desimal; satu pemisah dengan 1–2 digit di
 * belakang = desimal; dengan tepat 3 digit = pengelompok ribuan.
 */
export function parseNilai(token: string): number | null {
  const value = token.trim().replace(/^rp\.?\s*/i, "").replace(/\s+/g, "");
  if (!/^\d/.test(value)) return null;
  let teks: string;
  const adaKoma = value.includes(",");
  const adaTitik = value.includes(".");
  if (adaKoma && adaTitik) {
    const pemisahTerakhir = Math.max(value.lastIndexOf(","), value.lastIndexOf("."));
    const belakang = value.slice(pemisahTerakhir + 1);
    if (!/^\d{1,3}$/.test(belakang)) return null;
    teks = value.slice(0, pemisahTerakhir).replace(/[.,]/g, "") + "." + belakang;
  } else if (adaKoma || adaTitik) {
    const pemisah = adaKoma ? "," : ".";
    const bagian = value.split(pemisah);
    const belakang = bagian[bagian.length - 1];
    const depanSah = bagian.slice(0, -1).every((bagianDepan) => /^\d{1,3}$/.test(bagianDepan));
    if (bagian.length >= 2 && depanSah && /^\d{3}$/.test(belakang) && bagian.length > 1) {
      // Pengelompok ribuan: "1.234.567" / "25,500".
      if (!bagian.slice(1).every((bagianDepan) => /^\d{3}$/.test(bagianDepan))) return null;
      teks = value.replace(/[.,]/g, "");
    } else if (bagian.length === 2 && /^\d{1,2}$/.test(belakang)) {
      teks = bagian[0] + "." + belakang;
    } else {
      return null;
    }
  } else {
    teks = value;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(teks)) return null;
  const angka = Number(teks);
  return Number.isFinite(angka) && angka > 0 ? Math.round(angka * 100) / 100 : null;
}

export function pisahBarisCsv(line: string): string[] {
  const delimiter = line.includes(";") ? ";" : line.includes("\t") ? "\t" : ",";
  const fields: string[] = [];
  let current = "";
  let dalamKutip = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (dalamKutip && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        dalamKutip = !dalamKutip;
      }
    } else if (char === delimiter && !dalamKutip) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields.map((field) => field.trim());
}

/**
 * Parse teks CSV mutasi bank. Format: tanggal,deskripsi,referensi,arah,nilai
 * (kolom referensi boleh hilang → 4 kolom). Pemisah koma/titik-koma/tab,
 * kolom boleh dikutip. Galat per baris dikumpulkan tanpa menghentikan baris
 * lain; maksimal 500 baris per impor.
 */
export function parseMutasiBankCsv(text: string): ParseMutasiHasil {
  const rows: MutasiCsvRow[] = [];
  const galat: MutasiCsvGalat[] = [];
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  for (let index = 0; index < lines.length; index += 1) {
    const baris = index + 1;
    const line = lines[index].trim();
    if (!line || line.startsWith("#")) continue;
    if (rows.length >= 500) {
      galat.push({ baris, pesan: "Batas impor 500 baris per sekali kirim." });
      continue;
    }
    const fields = pisahBarisCsv(line);
    const kepala = fields[0].trim().toLowerCase();
    if (kepala === "tanggal" || kepala === "date" || kepala === "tgl") {
      continue;
    }
    const pakaiRef = fields.length >= 5;
    if (fields.length < 4 || fields.length > 5) {
      galat.push({ baris, pesan: "Format kolom tidak dikenal. Gunakan tanggal,deskripsi,referensi,arah,nilai." });
      continue;
    }
    const tanggal = parseTanggal(fields[0]);
    if (!tanggal) {
      galat.push({ baris, pesan: "Tanggal tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY." });
      continue;
    }
    const deskripsi = fields[1].slice(0, 300);
    if (!deskripsi.trim()) {
      galat.push({ baris, pesan: "Deskripsi wajib diisi." });
      continue;
    }
    const referensi = pakaiRef ? fields[2].slice(0, 100) : "";
    const arahToken = (pakaiRef ? fields[3] : fields[2]).toLowerCase();
    if (arahToken !== "masuk" && arahToken !== "keluar") {
      galat.push({ baris, pesan: "Arah harus 'masuk' atau 'keluar'." });
      continue;
    }
    const nilai = parseNilai(pakaiRef ? fields[4] : fields[3]);
    if (nilai === null) {
      galat.push({ baris, pesan: "Nilai transaksi tidak valid." });
      continue;
    }
    const row: MutasiCsvRow = { baris, tanggal, deskripsi: deskripsi.trim(), referensi, arah: arahToken, nilai };
    const kunci = hashBaris(row);
    if (seen.has(kunci)) {
      galat.push({ baris, pesan: "Baris duplikat di dalam berkas yang sama — dilewati." });
      continue;
    }
    seen.add(kunci);
    rows.push(row);
  }
  return { rows, galat };
}

/** Kunci dedupe baris mutasi (FNV-1a 32-bit, hex) — stabil antar sesi. */
export function hashBaris(row: { tanggal: string; deskripsi: string; referensi: string; arah: string; nilai: number }): string {
  const isi = `${row.tanggal}|${row.deskripsi}|${row.referensi}|${row.arah}|${row.nilai.toFixed(2)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < isi.length; i += 1) {
    hash ^= isi.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return "fnv-" + hash.toString(16).padStart(8, "0");
}

function selisihHari(a: string, b: string): number {
  return Math.abs(Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / HARI_MS;
}

/**
 * Kandidat baris jurnal untuk satu mutasi: arah & nilai persis, tanggal
 * posting dalam `jendelaHari`, belum dipakai mutasi lain. Diurutkan dari
 * tanggal terdekat.
 */
export function cariKandidat(
  mutasi: { tanggal: string; arah: "masuk" | "keluar"; nilai: number },
  lines: KandidatJurnal[],
  jendelaHari = 7,
): KandidatJurnal[] {
  return lines
    .filter((line) => line.arah === mutasi.arah && line.nilai === mutasi.nilai && selisihHari(line.tanggal, mutasi.tanggal) <= jendelaHari)
    .sort((a, b) => selisihHari(a.tanggal, mutasi.tanggal) - selisihHari(b.tanggal, mutasi.tanggal) || a.lineId.localeCompare(b.lineId));
}

/**
 * Pemasangan otomatis yang deterministik: untuk tiap mutasi terbuka (urut
 * tanggal lalu id), pasang hanya bila tepat satu kandidat tersisa yang belum
 * dipakai. Ambigu (0 atau >1 kandidat) dibiarkan terbuka untuk keputusan
 * manual. Mengembalikan pasangan mutationId → lineId.
 */
export function pasangOtomatis(
  mutations: MutasiUntukPasang[],
  lines: KandidatJurnal[],
  jendelaHari = 7,
): Map<string, string> {
  const pasangan = new Map<string, string>();
  const terpakai = new Set<string>();
  const urut = [...mutations].sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id.localeCompare(b.id));
  for (const mutasi of urut) {
    const kandidat = cariKandidat(mutasi, lines, jendelaHari).filter((line) => !terpakai.has(line.lineId));
    if (kandidat.length === 1) {
      pasangan.set(mutasi.id, kandidat[0].lineId);
      terpakai.add(kandidat[0].lineId);
    }
  }
  return pasangan;
}
