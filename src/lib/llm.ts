/**
 * Klien LLM terpadu (langkah 42+) — satu pintu ke penyedia chat-completions
 * apa pun yang OpenAI-compatible (OpenAI, Azure-compatible proxy, dsb.)
 * lewat env: AI_API_KEY, AI_BASE_URL, AI_MODEL.
 *
 * Prinsip kejujuran yang sama dengan prakiraan cuaca: bila konfigurasi tidak
 * ada, layanan merespons gagal, atau jawaban tak terbaca — hasil berstatus
 * `unavailable`/`failed` dengan alasan, TIDAK PERNAH mengarang jawaban.
 */

export interface PesanLLM {
  peran: "system" | "user" | "assistant";
  isi: string;
  /** Data URL gambar (data:image/...;base64,...) — untuk model ber-visi (OCR). */
  gambar?: string;
}

export type HasilLLM =
  | { status: "ok"; jawaban: string; model: string }
  | { status: "unavailable"; reason: string }
  | { status: "failed"; reason: string };

const BAWAAN_BASE_URL = "https://api.openai.com/v1";
const BAWAAN_MODEL = "gpt-4o-mini";

export interface KonfigurasiLLM {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function konfigurasiLLM(): KonfigurasiLLM | null {
  const apiKey = (process.env.AI_API_KEY ?? "").trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.AI_BASE_URL ?? BAWAAN_BASE_URL).trim().replace(/\/+$/, ""),
    model: (process.env.AI_MODEL ?? BAWAAN_MODEL).trim(),
  };
}

interface ResponsChatCompletions {
  choices?: Array<{ message?: { content?: unknown } }>;
}

/** Kirim riwayat percakapan ke penyedia LLM. Tidak pernah melempar — semua
 *  kegagalan dikembalikan sebagai status yang jujur. */
export async function kirimPesanLLM(
  pesan: readonly PesanLLM[],
  opsi: { timeoutMs?: number; maksToken?: number; temperature?: number } = {},
): Promise<HasilLLM> {
  const konfigurasi = konfigurasiLLM();
  if (!konfigurasi) {
    return { status: "unavailable", reason: "Asisten AI belum dikonfigurasi (AI_API_KEY kosong)." };
  }
  if (pesan.length === 0) {
    return { status: "failed", reason: "Percakapan kosong." };
  }
  const timeoutMs = opsi.timeoutMs ?? 30_000;
  try {
    const response = await fetch(`${konfigurasi.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${konfigurasi.apiKey}`,
      },
      body: JSON.stringify({
        model: konfigurasi.model,
        messages: pesan.map((p) => ({
          role: p.peran,
          content: p.gambar
            ? [{ type: "text", text: p.isi }, { type: "image_url", image_url: { url: p.gambar } }]
            : p.isi,
        })),
        max_tokens: opsi.maksToken ?? 700,
        temperature: opsi.temperature ?? 0.4,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { status: "failed", reason: `Layanan AI merespons ${response.status}`.slice(0, 200) };
    }
    const data = (await response.json().catch(() => null)) as ResponsChatCompletions | null;
    const jawaban = data?.choices?.[0]?.message?.content;
    if (typeof jawaban !== "string" || !jawaban.trim()) {
      return { status: "unavailable", reason: "Jawaban layanan AI tidak terbaca." };
    }
    return { status: "ok", jawaban: jawaban.trim(), model: konfigurasi.model };
  } catch {
    return { status: "unavailable", reason: "Koneksi ke layanan AI gagal." };
  }
}
