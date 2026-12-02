import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, ShieldCheck, Sparkles } from "lucide-react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Komunitas",
  description:
    "Ruang diskusi terbuka untuk semua pengguna terdaftar dari seluruh Indonesia. Siapa pun boleh membaca; daftar atau masuk untuk ikut menulis.",
};

interface PublicTopicRow {
  id: string;
  title: string;
  body: string;
  author_name: string;
  created_at: string;
  reply_count: number;
}

interface PublicReplyRow {
  id: string;
  topic_id: string;
  body: string;
  author_name: string;
  created_at: string;
}

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

export default async function KomunitasPublikPage() {
  const identity = await getIdentity();
  const sql = getV9Sql();

  let topics: PublicTopicRow[] = [];
  let replies: PublicReplyRow[] = [];
  let unavailable = false;
  try {
    const [topicResult, replyResult] = await Promise.all([
      sql`
        SELECT
          topic.id::text AS id,
          topic.title,
          topic.body,
          COALESCE(person.full_name, account.email) AS author_name,
          topic.created_at::text AS created_at,
          (
            SELECT count(*)::int
            FROM v9.member_community_replies AS reply
            WHERE reply.topic_id = topic.id
              AND reply.status = 'published'
          ) AS reply_count
        FROM v9.member_community_topics AS topic
        LEFT JOIN v9.user_accounts AS account
          ON account.id = topic.author_user_id
        LEFT JOIN v9.people AS person
          ON person.id = account.person_id
        WHERE topic.organization_id = (SELECT org.id FROM v9.organizations AS org ORDER BY org.created_at LIMIT 1)
          AND topic.status = 'published'
        ORDER BY topic.created_at DESC
        LIMIT 6
      `,
      sql`
        SELECT
          reply.id::text AS id,
          reply.topic_id::text AS topic_id,
          reply.body,
          COALESCE(person.full_name, account.email) AS author_name,
          reply.created_at::text AS created_at
        FROM v9.member_community_replies AS reply
        LEFT JOIN v9.user_accounts AS account
          ON account.id = reply.author_user_id
        LEFT JOIN v9.people AS person
          ON person.id = account.person_id
        WHERE reply.organization_id = (SELECT org.id FROM v9.organizations AS org ORDER BY org.created_at LIMIT 1)
          AND reply.status = 'published'
        ORDER BY reply.created_at ASC
        LIMIT 200
      `,
    ]);
    topics = rowsFromResult<PublicTopicRow>(topicResult);
    replies = rowsFromResult<PublicReplyRow>(replyResult);
  } catch {
    unavailable = true;
  }

  const repliesByTopic = new Map<string, PublicReplyRow[]>();
  const topicIds = new Set(topics.map((topic) => topic.id));
  for (const reply of replies) {
    if (!topicIds.has(reply.topic_id)) continue;
    const list = repliesByTopic.get(reply.topic_id) ?? [];
    list.push(reply);
    repliesByTopic.set(reply.topic_id, list);
  }

  return (
    <div className="sb-shell py-12">
      <PageHeader
        eyebrow="Komunitas"
        title="Ruang diskusi terbuka untuk seluruh Indonesia"
        description="Siapa pun boleh membaca percakapan di halaman ini. Untuk ikut menulis, Anda cukup memiliki akun terdaftar — tanpa jabatan, tanpa syarat keanggotaan. Setiap tulisan ditinjau pengurus agar diskusi tetap sehat dan nyaman."
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Card className="px-4 py-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <MessagesSquare size={16} className="text-primary" aria-hidden="true" /> Terbuka untuk dibaca
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Seluruh percakapan yang sudah diterbitkan dapat Anda nikmati tanpa perlu masuk.
          </p>
        </Card>
        <Card className="px-4 py-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <Sparkles size={16} className="text-primary" aria-hidden="true" /> Kontribusi cukup dengan akun
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Daftar sekali, lalu Anda dapat mengajukan topik, membalas, dan melaporkan konten dari mana saja.
          </p>
        </Card>
        <Card className="px-4 py-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <ShieldCheck size={16} className="text-primary" aria-hidden="true" /> Ditinjau pengurus
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            Tulisan masuk antrean moderasi lebih dulu, sehingga ruang ini tetap aman dari spam dan ujaran kasar.
          </p>
        </Card>
      </div>

      <Card className="mt-5">
        {unavailable ? (
          <div className="px-5 py-10">
            <EmptyState
              icon={<MessagesSquare size={24} />}
              title="Ruang komunitas belum dapat dimuat"
              body="Percakapan sedang tidak tersedia. Silakan muat ulang beberapa saat lagi."
            />
          </div>
        ) : topics.length ? (
          <div className="divide-y divide-rule">
            {topics.map((topic) => (
              <article key={topic.id} className="px-5 py-5">
                <h2 className="text-[15px] font-semibold leading-snug text-ink">{topic.title}</h2>
                <p className="mt-1 text-[11px] text-muted">
                  {topic.author_name} · {dateLabel(topic.created_at)} · {topic.reply_count} balasan
                </p>
                <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-ink2">{topic.body}</p>
                {repliesByTopic.get(topic.id)?.length ? (
                  <div className="mt-3 space-y-2.5 border-l-2 border-rule pl-3.5">
                    {repliesByTopic.get(topic.id)!.slice(0, 3).map((reply) => (
                      <div key={reply.id}>
                        <p className="text-[11px] text-muted">
                          {reply.author_name} · {dateLabel(reply.created_at)}
                        </p>
                        <p className="mt-0.5 whitespace-pre-line text-[12.5px] leading-relaxed text-ink2">{reply.body}</p>
                      </div>
                    ))}
                    {repliesByTopic.get(topic.id)!.length > 3 ? (
                      <p className="text-[11px] font-semibold text-muted">
                        + {repliesByTopic.get(topic.id)!.length - 3} balasan lainnya
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="px-5 py-10">
            <EmptyState
              icon={<MessagesSquare size={24} />}
              title="Belum ada diskusi yang tampil saat ini"
              body="Jadilah yang pertama memulai percakapan. Topik Anda akan tampil di sini setelah disetujui pengurus."
            />
          </div>
        )}
      </Card>

      <Card className="mt-5">
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">
              {identity ? "Siap menambahkan suara Anda?" : "Ingin ikut berdiskusi?"}
            </h2>
            <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
              {identity
                ? "Ruang kerja komunitas menyediakan editor topik, balasan, dan laporan konten untuk Anda."
                : "Masuk dengan akun Anda, atau daftar lebih dulu bila belum memilikinya. Membaca tetap gratis untuk siapa pun."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {identity ? (
              <Link href="/app/anggota/komunitas" className="sb-btn sb-btn-primary">
                Tulis di Ruang Komunitas
              </Link>
            ) : (
              <>
                <Link href="/masuk" className="sb-btn sb-btn-primary">
                  Masuk untuk ikut berdiskusi
                </Link>
                <Link href="/gabung" className="sb-btn sb-btn-outline">
                  Daftar
                </Link>
              </>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
