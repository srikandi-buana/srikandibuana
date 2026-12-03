import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, PenLine, ShieldCheck, Sparkles } from "lucide-react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { getIdentity } from "@/lib/session";
import { Card, EmptyState } from "@/components/ui";
import ForumKomunitas, { type ForumReply, type ForumTopic } from "@/components/forum-komunitas";
import { createMemberCommunityTopic } from "@/app/actions/member-community";

export const metadata: Metadata = {
  title: "Komunitas",
  description:
    "Ruang diskusi terbuka untuk semua pengguna terdaftar dari seluruh Indonesia. Siapa pun boleh membaca; daftar atau masuk untuk ikut menulis.",
};

interface PublicTopicRow {
  id: string;
  kind: string;
  title: string;
  body: string;
  author_name: string;
  created_at: string;
  reply_count: number;
  appreciation_count: number;
  appreciated_by_me: boolean;
}

interface PublicReplyRow {
  id: string;
  topic_id: string;
  body: string;
  author_name: string;
  created_at: string;
}

const RESULT_NOTES: Record<string, { tone: "info" | "warning"; text: string }> = {
  "topic-submitted": {
    tone: "info",
    text: "Topik Anda terkirim dan kini berada di antrean moderasi. Topik akan tampil di sini setelah disetujui pengurus.",
  },
  "reply-submitted": {
    tone: "info",
    text: "Balasan Anda terkirim dan kini berada di antrean moderasi.",
  },
  "appreciation-added": { tone: "info", text: "Terima kasih! Apresiasi Anda tercatat." },
  "appreciation-removed": { tone: "info", text: "Apresiasi Anda telah dicabut." },
  "topic-invalid": { tone: "warning", text: "Isian belum lengkap. Periksa kembali judul dan isi tulisan Anda." },
  "reply-invalid": { tone: "warning", text: "Balasan belum dapat dikirim. Pastikan isinya tidak kosong." },
  "appreciation-invalid": { tone: "warning", text: "Apresiasi belum dapat dicatat untuk topik tersebut." },
  "topic-rate-or-membership-blocked": {
    tone: "warning",
    text: "Anda belum dapat membuat topik saat ini. Batasnya 3 topik per jam, dan hanya anggota aktif yang dapat menulis.",
  },
  "reply-rate-or-topic-blocked": {
    tone: "warning",
    text: "Balasan belum dapat dikirim. Pastikan topik masih terbit dan Anda anggota aktif.",
  },
  "topic-blocked": { tone: "warning", text: "Topik belum dapat dikirim. Silakan coba lagi beberapa saat." },
  "reply-blocked": { tone: "warning", text: "Balasan belum dapat dikirim. Silakan coba lagi beberapa saat." },
  "appreciation-blocked": {
    tone: "warning",
    text: "Apresiasi belum dapat dicatat. Pastikan Anda anggota aktif dan topik masih terbit.",
  },
};

export default async function KomunitasPublikPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const identity = await getIdentity();
  const { result } = await searchParams;
  const sql = getV9Sql();

  let topics: PublicTopicRow[] = [];
  let replies: PublicReplyRow[] = [];
  let unavailable = false;
  let loadError = "";
  try {
    const viewerId = identity?.userId ?? "";
    const [topicResult, replyResult] = await Promise.all([
      sql`
        SELECT
          topic.id::text AS id,
          topic.kind,
          topic.title,
          topic.body,
          COALESCE(person.full_name, account.email) AS author_name,
          topic.created_at::text AS created_at,
          (
            SELECT count(*)::int
            FROM v9.member_community_replies AS reply
            WHERE reply.topic_id = topic.id
              AND reply.status = 'published'
          ) AS reply_count,
          (
            SELECT count(*)::int
            FROM v9.member_community_appreciations AS appreciation
            WHERE appreciation.topic_id = topic.id
          ) AS appreciation_count,
          EXISTS (
            SELECT 1
            FROM v9.member_community_appreciations AS appreciation
            WHERE appreciation.topic_id = topic.id
              AND appreciation.author_user_id = NULLIF(${viewerId}::text, '')::uuid
          ) AS appreciated_by_me
        FROM v9.member_community_topics AS topic
        LEFT JOIN v9.user_accounts AS account
          ON account.id = topic.author_user_id
        LEFT JOIN v9.people AS person
          ON person.id = account.person_id
        WHERE topic.organization_id = (SELECT org.id FROM v9.organizations AS org ORDER BY org.created_at LIMIT 1)
          AND topic.status = 'published'
        ORDER BY topic.created_at DESC
        LIMIT 20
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
  } catch (reason) {
    unavailable = true;
    loadError =
      reason instanceof Error
        ? `${reason.name}::${String((reason as { code?: unknown }).code ?? "")}::${reason.message.slice(0, 160)}`
        : String(reason).slice(0, 160);
  }

  const repliesByTopic = new Map<string, ForumReply[]>();
  const topicIds = new Set(topics.map((topic) => topic.id));
  for (const reply of replies) {
    if (!topicIds.has(reply.topic_id)) continue;
    const list = repliesByTopic.get(reply.topic_id) ?? [];
    list.push({ id: reply.id, author_name: reply.author_name, body: reply.body, created_at: reply.created_at });
    repliesByTopic.set(reply.topic_id, list);
  }

  const forumTopics: ForumTopic[] = topics.map((topic) => ({
    ...topic,
    replies: repliesByTopic.get(topic.id) ?? [],
  }));

  const resultNote = result ? RESULT_NOTES[result] : undefined;

  return (
    <div className="sb-shell py-10">
      <section className="rounded-sb-lg border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-primary-50 px-6 py-9 sm:px-9 sm:py-11">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="inline-flex rounded-full border border-primary-200 bg-white px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-primary-700">
              Komunitas &amp; Kolaborasi Wanita Tani Indonesia
            </p>
            <h1 className="mt-4 max-w-3xl text-balance font-display text-[26px] font-semibold leading-tight text-ink sm:text-[34px]">
              Forum Komunitas Srikandi Buana
            </h1>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-ink2 sm:text-[14px]">
              Ruang saling belajar budidaya organik, berbagi strategi pemasaran, dan membangun
              kolaborasi panen antar KWT di seluruh Nusantara.
            </p>
          </div>
          <Link href={identity ? "#buat-topik" : "/masuk"} className="sb-btn sb-btn-primary min-h-11 shrink-0">
            <PenLine size={15} aria-hidden="true" /> Buat Topik Diskusi
          </Link>
        </div>
      </section>

      <p className="mt-4 flex flex-wrap items-start gap-2 rounded-sb-sm border border-line bg-white px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        <ShieldCheck size={15} className="mt-[1px] shrink-0 text-primary" aria-hidden="true" />
        <span>
          Siapa pun boleh membaca percakapan di halaman ini tanpa perlu masuk. Untuk ikut menulis,
          Anda cukup memiliki akun terdaftar — tanpa jabatan, tanpa syarat khusus. Setiap tulisan
          ditinjau pengurus lebih dulu agar diskusi tetap sehat dan nyaman.
        </span>
      </p>

      {resultNote ? (
        <div
          className={`mt-4 rounded-sb-sm border px-4 py-3 text-[12px] leading-relaxed ${
            resultNote.tone === "warning"
              ? "border-[#e8d9a8] bg-[#faf3dd] text-[#7a5c12]"
              : "border-primary-200 bg-primary-50 text-primary-700"
          }`}
          role="status"
        >
          {resultNote.text}
        </div>
      ) : null}

      {identity ? (
        <div id="buat-topik" className="mt-5">
        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <PenLine size={15} className="text-primary" aria-hidden="true" /> Buat topik diskusi
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              Topik baru berstatus menunggu moderasi dan belum terlihat oleh anggota lain.
            </p>
          </div>
          <form action={createMemberCommunityTopic} className="grid gap-3 p-5">
            <input type="hidden" name="return_to" value="public" />
            <div>
              <label htmlFor="forum-kind" className="mb-1 block text-[11px] font-semibold text-ink2">
                Kategori
              </label>
              <select id="forum-kind" name="kind" defaultValue="diskusi" className="sb-input">
                <option value="diskusi">Diskusi Aktif</option>
                <option value="pengetahuan">Berbagi Pengetahuan</option>
                <option value="kolaborasi">Kolaborasi Nyata</option>
              </select>
            </div>
            <div>
              <label htmlFor="forum-title" className="mb-1 block text-[11px] font-semibold text-ink2">
                Judul topik
              </label>
              <input
                id="forum-title"
                name="title"
                required
                minLength={5}
                maxLength={180}
                className="sb-input"
                placeholder="Pokok diskusi atau pertanyaan"
              />
            </div>
            <div>
              <label htmlFor="forum-body" className="mb-1 block text-[11px] font-semibold text-ink2">
                Isi diskusi
              </label>
              <textarea
                id="forum-body"
                name="body"
                required
                minLength={10}
                maxLength={5000}
                rows={4}
                className="sb-input !h-auto resize-y py-2.5"
                placeholder="Jelaskan hal yang ingin dibahas dengan bahasa yang santun dan jelas."
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] text-muted2">Maksimal 3 topik per anggota dalam 1 jam.</p>
              <button type="submit" className="sb-btn sb-btn-primary !h-9 text-[11px]">
                Kirim untuk moderasi
              </button>
            </div>
          </form>
        </Card>
        </div>
      ) : null}

      {unavailable ? (
        <Card className="mt-6">
          <div className="px-5 py-10">
            <EmptyState
              icon={<MessagesSquare size={24} />}
              title="Ruang komunitas belum dapat dimuat"
              body={"Percakapan sedang tidak tersedia. Silakan muat ulang beberapa saat lagi." + (loadError ? ` [${loadError}]` : "")}
            />
          </div>
        </Card>
      ) : (
        <ForumKomunitas topics={forumTopics} canWrite={Boolean(identity)} />
      )}

      {!identity ? (
        <Card className="mt-6">
          <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Sparkles size={15} className="text-primary" aria-hidden="true" /> Ingin ikut berdiskusi?
              </h2>
              <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
                Masuk dengan akun Anda, atau daftar lebih dulu bila belum memilikinya. Membaca tetap
                gratis untuk siapa pun.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href="/masuk" className="sb-btn sb-btn-primary">
                Masuk untuk ikut berdiskusi
              </Link>
              <Link href="/gabung" className="sb-btn sb-btn-outline">
                Daftar
              </Link>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
