import type { Metadata } from "next";
import { Bot, MessageCirclePlus } from "lucide-react";
import { requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { konfigurasiLLM } from "@/lib/llm";
import { formatDateID } from "@/lib/format";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { ChatPanel, type PesanTanya } from "./chat-panel";

export const metadata: Metadata = { title: "Tanya Srikandi" };

/**
 * Tanya Srikandi — chatbot AI internal (langkah 42).
 *
 * Percakapan tersimpan per pengguna (hanya pemilik yang dapat melanjutkan),
 * dan status layanan AI dilaporkan apa adanya: bila AI belum dikonfigurasi
 * halaman menampilkan pemberitahuan jujur, bukan jawaban palsu.
 */
export default async function TanyaSrikandiPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; baru?: string }>;
}) {
  const identity = await requireIdentity();
  const sql = getV9Sql();
  const { id: idRaw, baru } = await searchParams;

  const percakapan = rowsFromResult<{ id: string; title: string; updated_at: string }>(await sql`
    SELECT id::text AS id, title, to_char(updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at
    FROM v9.tanya_conversations
    WHERE organization_id = ${identity.organizationId} AND user_id = ${identity.userId}
    ORDER BY updated_at DESC
    LIMIT 10
  `);

  const diminta = (idRaw ?? "").trim();
  const aktif = (!baru && percakapan.find((p) => p.id === diminta)) || (!baru && !diminta ? percakapan[0] : undefined) || null;

  const pesan: PesanTanya[] = aktif
    ? rowsFromResult<{
        id: string;
        role: "user" | "assistant";
        content: string;
        status: PesanTanya["status"];
        detail: string | null;
        dibuat: string;
      }>(await sql`
        SELECT id::text AS id, role, content, status, detail,
          to_char(created_at, 'HH24:MI') AS dibuat
        FROM v9.tanya_messages
        WHERE conversation_id = ${aktif.id}::uuid
        ORDER BY created_at, id
        LIMIT 200
      `)
    : [];

  const aiReady = konfigurasiLLM() !== null;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Asisten AI"
        title="Tanya Srikandi"
        description="Tanya apa saja seputar pertanian, UMKM, organisasi, atau keseharian. Jawaban dibuat oleh AI dan bersifat umum — untuk data internal organisasi, hubungi pengurus."
        actions={
          <a
            href="/app/tanya?baru=1"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[12.5px] font-semibold text-ink transition hover:border-[var(--sb-primary-600)]"
          >
            <MessageCirclePlus size={15} aria-hidden />
            Percakapan baru
          </a>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          {aktif ? (
            <ChatPanel conversationId={aktif.id} messages={pesan} aiReady={aiReady} />
          ) : (
            <Card>
              <EmptyState
                icon={<Bot size={20} aria-hidden />}
                title="Mulai percakapan dengan Tanya Srikandi"
                body="Ketik pertanyaan pertama Anda pada kolom di bawah — riwayat akan tersimpan dan dapat dilanjutkan kapan saja."
              />
              <div className="px-4 pb-4">
                <ChatPanel conversationId={null} messages={[]} aiReady={aiReady} />
              </div>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader title="Percakapan terakhir" subtitle="Hanya Anda yang dapat melihat riwayat ini." />
          <ul className="flex flex-col gap-1 px-3 pb-3">
            {percakapan.length === 0 ? (
              <li className="px-1 py-2 text-[12px] leading-relaxed text-muted">Belum ada percakapan tersimpan.</li>
            ) : null}
            {percakapan.map((p) => (
              <li key={p.id}>
                <a
                  href={`/app/tanya?id=${p.id}`}
                  className={`block rounded-xl px-3 py-2 text-[12.5px] leading-snug transition hover:bg-[var(--sb-primary-50)] ${
                    aktif?.id === p.id ? "bg-[var(--sb-primary-50)] font-semibold text-ink" : "text-muted"
                  }`}
                >
                  <span className="line-clamp-2">{p.title}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted2">{formatDateID(p.updated_at)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
