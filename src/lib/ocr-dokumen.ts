/**
 * OCR dokumen KTP/Akta (langkah 44) — ekstraksi kolom identitas dari foto
 * dokumen lewat model ber-visi (`@/lib/llm`).
 *
 * Prinsip kejujuran: kolom yang tidak terbaca disimpan `null` + peringatan,
 * TIDAK PERNAH ditebak; respons yang bukan JSON valid berstatus `failed`;
 * layanan AI bermasalah berstatus `unavailable`. Hasil selalu bahan tinjauan
 * petugas, bukan data final.
 */
import { kirimPesanLLM, type HasilLLM } from "@/lib/llm";

export type JenisDokumen = "ktp" | "akta";

export interface DataOcr {
  nama: string | null;
  nik: string | null;
  nomor_akta: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null; // YYYY-MM-DD
  jenis_kelamin: string | null;
  alamat: string | null;
  rt_rw: string | null;
  desa: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
}

export type HasilOcr =
  | { status: "ok"; data: DataOcr; peringatan: string[] }
  | { status: "unavailable"; reason: string }
  | { status: "failed"; reason: string };

const KOLOM = [
  "nama", "nik", "nomor_akta", "tempat_lahir", "tanggal_lahir", "jenis_kelamin",
  "alamat", "rt_rw", "desa", "kecamatan", "kabupaten", "provinsi", "nama_ayah", "nama_ibu",
] as const;

const MAKS_BAYTES = 5 * 1024 * 1024;

export const SISTEM_OCR_DOKUMEN = `Kamu adalah petugas ekstraksi dokumen kependudukan Indonesia (KTP dan Akta Kelahiran).
Aturan ketat:
- Ekstrak HANYA dari teks yang benar-benar terlihat pada gambar. JANGAN menebak, mengarang, atau melengkapi apa pun.
- Kolom yang tidak terbaca atau tidak ada HARUS bernilai null (bukan teka-teki, bukan perkiraan).
- Balas HANYA dengan objek JSON valid tanpa teks lain, tanpa markdown, dengan kunci:
  nama, nik, nomor_akta, tempat_lahir, tanggal_lahir (format YYYY-MM-DD), jenis_kelamin,
  alamat, rt_rw, desa, kecamatan, kabupaten, provinsi, nama_ayah, nama_ibu.
- NIK harus 16 digit apa adanya bila terbaca; salah satu tidak jelas → null.`;

export function deteksiMimeGambar(baytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (baytes.length > 3 && baytes[0] === 0xff && baytes[1] === 0xd8 && baytes[2] === 0xff) return "image/jpeg";
  if (baytes.length > 7 && baytes[0] === 0x89 && baytes[1] === 0x50 && baytes[2] === 0x4e && baytes[3] === 0x47) return "image/png";
  if (
    baytes.length > 12 &&
    baytes[0] === 0x52 && baytes[1] === 0x49 && baytes[2] === 0x46 && baytes[3] === 0x46 &&
    baytes[8] === 0x57 && baytes[9] === 0x45 && baytes[10] === 0x42 && baytes[11] === 0x50
  ) return "image/webp";
  return null;
}

function nilai(row: Record<string, unknown>, kunci: string): string | null {
  const v = row[kunci];
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, 300) : null;
}

function normalisasi(data: Record<string, unknown>): { data: DataOcr; peringatan: string[] } {
  const peringatan: string[] = [];
  const hasil: DataOcr = {
    nama: nilai(data, "nama"), nik: nilai(data, "nik"), nomor_akta: nilai(data, "nomor_akta"),
    tempat_lahir: nilai(data, "tempat_lahir"), tanggal_lahir: nilai(data, "tanggal_lahir"),
    jenis_kelamin: nilai(data, "jenis_kelamin"), alamat: nilai(data, "alamat"),
    rt_rw: nilai(data, "rt_rw"), desa: nilai(data, "desa"), kecamatan: nilai(data, "kecamatan"),
    kabupaten: nilai(data, "kabupaten"), provinsi: nilai(data, "provinsi"),
    nama_ayah: nilai(data, "nama_ayah"), nama_ibu: nilai(data, "nama_ibu"),
  };
  if (hasil.nik && !/^\d{16}$/.test(hasil.nik)) {
    peringatan.push(`NIK "${hasil.nik}" tidak berformat 16 digit — dikosongkan, mohon periksa manual.`);
    hasil.nik = null;
  }
  if (hasil.tanggal_lahir && !/^\d{4}-\d{2}-\d{2}$/.test(hasil.tanggal_lahir)) {
    peringatan.push(`Tanggal lahir "${hasil.tanggal_lahir}" tidak berformat YYYY-MM-DD — dikosongkan, mohon periksa manual.`);
    hasil.tanggal_lahir = null;
  }
  if (!hasil.nama) peringatan.push("Nama tidak terbaca — wajib diisi manual sebelum disimpan.");
  return { data: hasil, peringatan };
}

/** Ekstrak kolom KTP/Akta dari data URL gambar. Tidak pernah melempar. */
export async function ekstrakOcrDokumen(jenis: JenisDokumen, gambarDataUrl: string): Promise<HasilOcr> {
  const cocok = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(gambarDataUrl);
  if (!cocok) {
    return { status: "failed", reason: "Berkas bukan gambar JPEG/PNG/WebP yang valid." };
  }
  const baytes = Buffer.from(cocok[2], "base64");
  if (baytes.length === 0 || baytes.length > MAKS_BAYTES) {
    return { status: "failed", reason: "Ukuran gambar tidak valid (maksimal 5 MB)." };
  }
  if (!deteksiMimeGambar(baytes)) {
    return { status: "failed", reason: "Berkas bukan gambar JPEG/PNG/WebP yang valid." };
  }

  const arahan = jenis === "ktp"
    ? "Dokumen ini adalah KTP. Utamakan kolom NIK, nama, tempat/tanggal lahir, jenis kelamin, alamat, RT/RW, desa/kelurahan, kecamatan, kabupaten/kota, provinsi."
    : "Dokumen ini adalah Akta Kelahiran. Utamakan kolom nomor akta, nama, tempat/tanggal lahir, nama ayah, nama ibu, desa, kecamatan, kabupaten, provinsi.";

  const hasil: HasilLLM = await kirimPesanLLM(
    [
      { peran: "system", isi: SISTEM_OCR_DOKUMEN },
      { peran: "user", isi: arahan, gambar: gambarDataUrl },
    ],
    { maksToken: 900, temperature: 0 },
  );
  if (hasil.status !== "ok") {
    return { status: hasil.status, reason: hasil.reason };
  }

  const blok = /\{[\s\S]*\}/.exec(hasil.jawaban);
  if (!blok) return { status: "failed", reason: "Respons AI bukan JSON yang valid." };
  let terurai: unknown;
  try {
    terurai = JSON.parse(blok[0]);
  } catch {
    return { status: "failed", reason: "Respons AI bukan JSON yang valid." };
  }
  if (!terurai || typeof terurai !== "object" || Array.isArray(terurai)) {
    return { status: "failed", reason: "Respons AI bukan JSON yang valid." };
  }
  const { data, peringatan } = normalisasi(terurai as Record<string, unknown>);
  return { status: "ok", data, peringatan };
}
