"use server";

import { revalidatePath } from "next/cache";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { requireIdentity } from "@/lib/session";
import { cekModulLangganan } from "@/lib/subscription";
import {
  jawabanTidakTersedia,
  MAKS_PANJANG_PERTANYAAN,
  MAKS_PERTANYAAN_PER_HARI,
  tanyaSrikandi,
} from "@/lib/tanya-srikandi";
import type { PesanLLM } from "@/lib/llm";

/**
 * Tanya Srikandi — aksi percakapan chatbot AI.
 *
 * Setiap pertanyaan tercatat apa adanya di `v9.tanya_messages` beserta status
 * jawaban yang jujur (`sent` | `unavailable` | `failed`); kegagalan layanan AI
 * tidak pernah diubah menjadi jawaban palsu. Batas harian dihitung dari log
 * tersebut; percakapan hanya bisa dilanjutkan oleh pemiliknya.
 */

export interface TanyaState {
  ok: boolean;
  message: string;
  conversationId?: string;
}

const GAGAL = (message: string, conversationId?: string): TanyaState => ({ ok: false, message, conversationId });

export async function kirimPertanyaan(_prevState: TanyaState | null, formData: FormData): Promise<TanyaState> {
  const identity = await requireIdentity();
  const sql = getV9Sql();

  const pertanyaan = String(formData.get("pertanyaan") ?? "").trim();
  const percakapanId = String(formData.get("percakapan_id") ?? "").trim();
  const aksesModul = await cekModulLangganan(identity.organizationId, "ai");
  if (!aksesModul.ok) return GAGAL(aksesModul.alasan, percakapanId || undefined);
  if (!pertanyaan) return GAGAL("Pertanyaan tidak boleh kosong.", percakapanId || undefined);
  if (pertanyaan.length > MAKS_PANJANG_PERTANYAAN) {
    return GAGAL(`Pertanyaan maksimal ${MAKS_PANJANG_PERTANYAAN} karakter.`, percakapanId || undefined);
  }

  // Batas wajar per pengguna per 24 jam — dihitung dari log pesan jujur.
  const barisDipakai = rowsFromResult<{ n: number }>(await sql`
    SELECT count(*)::int AS n FROM v9.tanya_messages
    WHERE organization_id = ${identity.organizationId}
      AND user_id = ${identity.userId}
      AND role = 'user'
      AND created_at >= now() - interval '24 hours'
  `);
  if ((barisDipakai[0]?.n ?? 0) >= MAKS_PERTANYAAN_PER_HARI) {
    return GAGAL(`Batas ${MAKS_PERTANYAAN_PER_HARI} pertanyaan per 24 jam sudah tercapai. Silakan lanjut besok.`, percakapanId || undefined);
  }

  // Percakapan berjalan harus milik pengguna ini; ID asing tidak pernah
  // diam-diam dipakai atau dibuatkan salinannya.
  let conversationId = "";
  if (percakapanId) {
    const milik = rowsFromResult<{ id: string }>(await sql`
      SELECT id::text AS id FROM v9.tanya_conversations
      WHERE id = ${percakapanId}::uuid
        AND organization_id = ${identity.organizationId}
        AND user_id = ${identity.userId}
    `);
    if (!milik[0]?.id) return GAGAL("Percakapan tidak ditemukan atau bukan milik Anda.");
    conversationId = milik[0].id;
  } else {
    const dibuat = rowsFromResult<{ id: string }>(await sql`
      INSERT INTO v9.tanya_conversations (organization_id, user_id, title)
      VALUES (${identity.organizationId}, ${identity.userId}, ${pertanyaan.slice(0, 80)})
      RETURNING id::text AS id
    `);
    conversationId = dibuat[0].id;
  }

  // Konteks jawaban: riwayat percakapan yang sama (dibatasi), tidak lebih.
  const riwayat = rowsFromResult<{ role: string; content: string }>(await sql`
    SELECT role, content FROM v9.tanya_messages
    WHERE conversation_id = ${conversationId}::uuid AND status = 'sent'
    ORDER BY created_at DESC, id DESC
    LIMIT 12
  `).reverse();
  const konteks: PesanLLM[] = riwayat
    .filter((r) => r.role === "user" || r.role === "assistant")
    .map((r) => ({ peran: r.role === "user" ? "user" : "assistant", isi: r.content }));

  const hasil = await tanyaSrikandi(konteks, pertanyaan);

  await sql`
    INSERT INTO v9.tanya_messages (organization_id, conversation_id, user_id, role, content, status)
    VALUES (${identity.organizationId}, ${conversationId}::uuid, ${identity.userId}, 'user', ${pertanyaan}, 'sent')
  `;
  await sql`
    INSERT INTO v9.tanya_messages (organization_id, conversation_id, user_id, role, content, status, detail)
    VALUES (
      ${identity.organizationId}, ${conversationId}::uuid, ${identity.userId}, 'assistant',
      ${hasil.status === "ok" ? hasil.jawaban : jawabanTidakTersedia(hasil.status, hasil.reason)},
      ${hasil.status === "ok" ? "sent" : hasil.status},
      ${hasil.status === "ok" ? null : hasil.reason.slice(0, 200)}
    )
  `;
  await sql`
    UPDATE v9.tanya_conversations SET updated_at = now() WHERE id = ${conversationId}::uuid
  `;

  revalidatePath("/app/tanya");
  revalidatePath(`/app/tanya?id=${conversationId}`);

  if (hasil.status === "ok") return { ok: true, message: "", conversationId };
  // Pertanyaan tetap tersimpan; keterbatasan dilaporkan apa adanya kepada pengguna.
  return {
    ok: true,
    message: hasil.status === "failed"
      ? "Pertanyaan tersimpan, tetapi layanan AI sedang bermasalah. Jawaban jujur dicatat di riwayat."
      : "Pertanyaan tersimpan, tetapi asisten AI sedang tidak tersedia. Coba lagi nanti.",
    conversationId,
  };
}
