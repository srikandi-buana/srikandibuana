// Parser impor dokumen sekretariat.
// Pembacaan mesin atas teks PDF: hasilnya adalah draf isian yang WAJIB diperiksa
// kembali oleh operator sebelum didaftarkan (kualifikasi jujur).

export type SecretariatImportKind = "surat-keluar" | "materi-rapat" | "tidak-dikenal";

export interface SecretariatImportDraft {
  kind: SecretariatImportKind;
  number: string;
  letterDate: string;
  subject: string;
  counterpart: string;
  assignee: string;
  meetingTitle: string;
  meetingDate: string;
  timeLabel: string;
  location: string;
  meetingDescription: string;
  meetingType: "pengurus" | "bidang" | "anggota";
  documentTitle: string;
  documentDescription: string;
  missing: string[];
  notes: string[];
}

export interface ImportUploadMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

const MONTHS: Record<string, number> = {
  januari: 1,
  februari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  desember: 12,
};

const MONTH_PATTERN =
  "(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)";

export const IMPORT_MAX_FILE_BYTES = 3 * 1024 * 1024;

export function validateImportUpload(meta: ImportUploadMeta): string | null {
  const name = meta.fileName.trim();
  if (name.length < 1 || name.length > 180) return "Nama berkas tidak valid.";
  if (meta.mimeType !== "application/pdf") return "Berkas harus berformat PDF.";
  if (meta.sizeBytes < 1) return "Berkas kosong.";
  if (meta.sizeBytes > IMPORT_MAX_FILE_BYTES) return "Ukuran berkas maksimal 3 MB.";
  return null;
}

function isoFromParts(day: string, month: string, year: string): string {
  const monthNo = MONTHS[month.toLowerCase()];
  if (!monthNo) return "";
  const dd = Number(day);
  const yyyy = Number(year);
  if (!Number.isInteger(dd) || dd < 1 || dd > 31 || !Number.isInteger(yyyy) || yyyy < 1900 || yyyy > 2100) {
    return "";
  }
  return `${yyyy}-${String(monthNo).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

function firstIsoDate(text: string): { iso: string; source: string } {
  const match = new RegExp(`(\\d{1,2})\\s+${MONTH_PATTERN}\\s+(\\d{4})`, "i").exec(text);
  if (!match) return { iso: "", source: "" };
  return { iso: isoFromParts(match[1], match[2], match[3]), source: match[0] };
}

function capture(pattern: RegExp, text: string): string {
  const match = pattern.exec(text);
  return (match?.[1] ?? "").trim();
}

function agendaItems(text: string): string[] {
  const start = /Agenda\s*:/i.exec(text);
  if (!start) return [];
  const rest = text.slice(start.index + start[0].length);
  const items: string[] = [];
  let expected = 1;
  for (const raw of rest.split("\n")) {
    const line = raw.trim();
    if (!line) break;
    const match = /^(\d+)\.\s+(.*)$/.exec(line);
    if (!match) break;
    const order = Number(match[1]);
    if (order !== expected) break;
    items.push(`${order}. ${match[2].trim()}`);
    expected += 1;
    if (items.length >= 12) break;
  }
  return items;
}

function sectionTitles(text: string): string[] {
  const titles: string[] = [];
  const pattern = /(?:^|\n)(\d+)\.\s+([A-Z][^\n]{2,80})$/gm;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const title = match[2].trim();
    if (!titles.includes(title)) titles.push(`${match[1]}. ${title}`);
    if (titles.length >= 12) break;
  }
  return titles;
}

export function parseSecretariatImport(text: string): SecretariatImportDraft {
  const notes: string[] = ["Hasil pembacaan mesin atas berkas PDF. Periksa kembali seluruh isian sebelum mendaftarkan."];
  const missing: string[] = [];

  const number = capture(/Nomor\s*:\s*([^\n]+)/i, text);
  const subject = capture(/\bHal\s*:\s*([^\n]+)/i, text);
  const counterpart = capture(/Kepada\s+Yth\.?\s*\n+\s*([^\n]+)/i, text);
  const firstDate = firstIsoDate(text);
  const meetingDateFromLine = (() => {
    const match = new RegExp(`Hari,?\\s*tanggal\\s*:[^\\n]*?(\\d{1,2})\\s+${MONTH_PATTERN}\\s+(\\d{4})`, "i").exec(text);
    return match ? isoFromParts(match[1], match[2], match[3]) : "";
  })();
  const timeLabel = capture(/Waktu\s*:\s*([^\n]+)/i, text);
  const location = capture(/Tempat\s*:\s*([^\n]+)/i, text);

  const isSurat = /Nomor\s*:/i.test(text) && /Kepada\s+Yth/i.test(text) && /\bHal\s*:/i.test(text);
  const isMateri = /MATERI\s+PERTEMUAN/i.test(text) || /Tujuan\s+Pertemuan/i.test(text);
  const kind: SecretariatImportKind = isSurat ? "surat-keluar" : isMateri ? "materi-rapat" : "tidak-dikenal";

  let meetingTitle = "";
  let meetingDescription = "";
  let documentTitle = "";
  let documentDescription = "";
  let letterDate = "";
  let meetingDate = "";

  if (kind === "surat-keluar") {
    letterDate = firstDate.iso;
    meetingDate = meetingDateFromLine;
    const agendaList = agendaItems(text).join("\n");
    meetingTitle = subject.replace(/^Undangan\s+/i, "");
    meetingDescription = agendaList;
    documentTitle = subject ? `Surat ${subject}` : "Surat terimpor";
    documentDescription = `Arsip PDF dari surat${number ? ` nomor ${number}` : ""}${firstDate.iso ? ` tanggal ${firstDate.iso}` : ""}.`;
    if (meetingDate && agendaList) {
      notes.push("Berkas ini juga memuat rincian acara (tanggal, waktu, tempat, agenda); rincian diusulkan sebagai agenda rapat terkait.");
    }
    if (!letterDate) missing.push("Tanggal surat");
    if (!subject) missing.push("Hal/perihal");
    if (!counterpart) missing.push("Tujuan surat");
    if (!number) notes.push("Nomor surat tidak ditemukan; kolom nomor boleh dikosongkan (kebijakan penomoran dipegang Sekretariat).");
    if (letterDate && firstDate.source) notes.push(`Tanggal surat dibaca dari baris "${firstDate.source}".`);
  } else if (kind === "materi-rapat") {
    meetingDate = meetingDateFromLine || firstDate.iso;
    const headline = capture(/MATERI\s+PERTEMUAN\s+DAN\s+PENDAMPINGAN\s*\n+\s*([^\n]+)/i, text);
    meetingTitle = headline || capture(/(?:^|\n)(\d+\.\s+)?([A-Z][^\n]*Pertemuan[^\n]*)/i, text).replace(/^\d+\.\s+/, "");
    if (!location) {
      const separatorLine = /·\s*([^\n·]+)\s*·\s*([^\n·]+)\s*·\s*([^\n·]+)/.exec(text);
      if (separatorLine) {
        notes.push(`Baris waktu/tempat dibaca dari format "·": "${separatorLine[0].trim()}".`);
      }
    }
    const sections = sectionTitles(text);
    meetingDescription = sections.length ? `Pokok bahasan bahan pertemuan:\n${sections.join("\n")}` : "";
    documentTitle = headline ? `Materi Pertemuan dan Pendampingan ${headline}` : "Materi pertemuan terimpor";
    documentDescription = "Bahan pertemuan dan pendampingan (PDF asli) hasil impor arsip digital.";
    if (!meetingDate) missing.push("Tanggal pertemuan");
    if (!meetingTitle) missing.push("Judul pertemuan");
  }

  const draft: SecretariatImportDraft = {
    kind,
    number,
    letterDate,
    subject,
    counterpart,
    assignee: kind === "surat-keluar" ? "Sekretaris" : "",
    meetingTitle,
    meetingDate,
    timeLabel,
    location,
    meetingDescription,
    meetingType: "anggota",
    documentTitle,
    documentDescription,
    missing,
    notes,
  };
  return draft;
}
