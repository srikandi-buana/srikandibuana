/**
 * "Tanya Srikandi" — asisten AI internal KWT Srikandi Buana (langkah 42).
 *
 * Persona + orkestrasi konteks percakapan di atas klien LLM terpadu
 * (`@/lib/llm`). Jawaban dibatasi pada pengetahuan umum; data internal
 * organisasi TIDAK PERNAH dikarang — pengguna diarahkan ke pengurus/menu
 * terkait. Batas pertanyaan harian dihitung dari log pesan (tanya_messages).
 */
import { kirimPesanLLM, type HasilLLM, type PesanLLM } from "@/lib/llm";

export const MAKS_PERTANYAAN_PER_HARI = 40;
export const MAKS_PANJANG_PERTANYAAN = 2000;
const MAKS_KONTEKS = 12;

export const SISTEM_TANYA_SRIKANDI = `Kamu adalah "Tanya Srikandi", asisten digital Kelompok Wanita Tani (KWT) Srikandi Buana di Semarang, Jawa Tengah.
Aturan:
- Jawab dalam bahasa Indonesia yang hangat, ringkas, dan mudah dipahami (maksimal sekitar 250 kata).
- Boleh membantu pertanyaan umum: pertanian, perkebunan, gizi, UMKM, keorganisasian, dan keseharian.
- JANGAN mengarang data internal organisasi (keuangan, anggota, surat, agenda, produk). Untuk itu, arahkan pengguna menghubungi pengurus atau membuka menu terkait.
- Jangan memberikan saran medis, hukum, atau keuangan yang mengikat; sarankan berkonsultasi dengan pihak berwenang.
- Bila tidak tahu jawabannya, akui dengan jujur.`;

/** Susun konteks percakapan lalu tanyakan ke LLM. Tidak pernah melempar. */
export async function tanyaSrikandi(riwayat: readonly PesanLLM[], pertanyaan: string): Promise<HasilLLM> {
  const pesan: PesanLLM[] = [
    { peran: "system", isi: SISTEM_TANYA_SRIKANDI },
    ...riwayat.slice(-MAKS_KONTEKS),
    { peran: "user", isi: pertanyaan },
  ];
  return kirimPesanLLM(pesan, { maksToken: 700 });
}

/** Teks jujur untuk ditampilkan/dicatat saat AI tidak dapat menjawab. */
export function jawabanTidakTersedia(status: "unavailable" | "failed", reason: string): string {
  const pembuka = status === "failed"
    ? "Asisten AI tidak dapat menjawab saat ini."
    : "Asisten AI sedang tidak tersedia.";
  return `${pembuka} ${reason} Silakan coba lagi nanti atau hubungi pengurus untuk bantuan.`;
}
