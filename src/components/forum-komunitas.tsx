"use client";

import { useMemo, useState } from "react";
import { Handshake, Heart, Lightbulb, MessagesSquare, Search } from "lucide-react";
import {
  createMemberCommunityReply,
  toggleMemberCommunityAppreciation,
} from "@/app/actions/member-community";

export interface ForumReply {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface ForumTopic {
  id: string;
  kind: string;
  title: string;
  body: string;
  author_name: string;
  created_at: string;
  reply_count: number;
  appreciation_count: number;
  appreciated_by_me: boolean;
  replies: ForumReply[];
}

const KIND_META: Record<string, { label: string; chip: string; icon: typeof MessagesSquare }> = {
  diskusi: {
    label: "Diskusi Aktif",
    chip: "border-primary-200 bg-primary-50 text-primary-700",
    icon: MessagesSquare,
  },
  pengetahuan: {
    label: "Berbagi Pengetahuan",
    chip: "border-[#e8d9a8] bg-[#faf3dd] text-[#7a5c12]",
    icon: Lightbulb,
  },
  kolaborasi: {
    label: "Kolaborasi Nyata",
    chip: "border-[#cfe3cd] bg-[#eef7ec] text-[#2c6b3f]",
    icon: Handshake,
  },
};

const FILTERS = [
  { key: "all", label: "Semua Topik", icon: MessagesSquare },
  { key: "diskusi", label: "Diskusi Aktif", icon: MessagesSquare },
  { key: "pengetahuan", label: "Berbagi Pengetahuan", icon: Lightbulb },
  { key: "kolaborasi", label: "Kolaborasi Nyata", icon: Handshake },
] as const;

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

export default function ForumKomunitas({
  topics,
  canWrite,
}: {
  topics: ForumTopic[];
  canWrite: boolean;
}) {
  const [activeKind, setActiveKind] = useState<string>("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("id-ID");
    return topics.filter((topic) => {
      if (activeKind !== "all" && topic.kind !== activeKind) return false;
      if (!needle) return true;
      return (
        topic.title.toLocaleLowerCase("id-ID").includes(needle) ||
        topic.body.toLocaleLowerCase("id-ID").includes(needle) ||
        topic.author_name.toLocaleLowerCase("id-ID").includes(needle)
      );
    });
  }, [topics, activeKind, query]);

  return (
    <section className="mt-6" aria-label="Daftar topik komunitas">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => {
          const Icon = filter.icon;
          const active = activeKind === filter.key;
          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => setActiveKind(filter.key)}
              aria-pressed={active}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold transition ${
                active
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-line bg-white text-ink2 hover:border-primary-300 hover:text-primary-700"
              }`}
            >
              <Icon size={13} aria-hidden="true" />
              {filter.label}
            </button>
          );
        })}
        <div className="relative ml-auto min-w-[220px] flex-1 sm:max-w-[300px]">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari topik atau penulis..."
            aria-label="Cari topik atau penulis"
            className="sb-input !h-9 !rounded-full !pl-9 text-[12px]"
          />
        </div>
      </div>

      {visible.length ? (
        <div className="mt-4 space-y-4">
          {visible.map((topic) => {
            const kindMeta = KIND_META[topic.kind] ?? KIND_META.diskusi;
            const KindIcon = kindMeta.icon;
            return (
              <article key={topic.id} className="rounded-sb-sm border border-line bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10.5px] font-semibold ${kindMeta.chip}`}>
                    <KindIcon size={12} aria-hidden="true" />
                    {kindMeta.label}
                  </span>
                  <p className="text-[11px] text-muted">
                    {topic.author_name} · {dateLabel(topic.created_at)}
                  </p>
                </div>
                <h2 className="mt-2.5 text-[15.5px] font-semibold leading-snug text-ink">{topic.title}</h2>
                <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed text-ink2">{topic.body}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted">
                  {canWrite ? (
                    <form action={toggleMemberCommunityAppreciation}>
                      <input type="hidden" name="topic_id" value={topic.id} />
                      <input type="hidden" name="return_to" value="public" />
                      <button
                        type="submit"
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          topic.appreciated_by_me
                            ? "border-[#f0c1c1] bg-[#fdeeee] text-[#a33a3a]"
                            : "border-line bg-white text-ink2 hover:border-[#f0c1c1] hover:text-[#a33a3a]"
                        }`}
                        aria-label={topic.appreciated_by_me ? "Cabut apresiasi" : "Beri apresiasi"}
                      >
                        <Heart size={13} fill={topic.appreciated_by_me ? "currentColor" : "none"} aria-hidden="true" />
                        {topic.appreciation_count} Apresiasi
                      </button>
                    </form>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Heart size={13} aria-hidden="true" /> {topic.appreciation_count} Apresiasi
                    </span>
                  )}
                  <span>{topic.reply_count} Balasan</span>
                </div>

                {canWrite ? (
                  <form action={createMemberCommunityReply} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="topic_id" value={topic.id} />
                    <input type="hidden" name="return_to" value="public" />
                    <input
                      name="body"
                      required
                      minLength={2}
                      maxLength={2500}
                      placeholder="Tulis tanggapan atau ide kolaborasi Anda..."
                      aria-label={`Balasan untuk ${topic.title}`}
                      className="sb-input !h-9 min-w-[200px] flex-1 !rounded-full text-[12px]"
                    />
                    <button type="submit" className="sb-btn sb-btn-primary !h-9 px-4 text-[11.5px]">
                      Balas
                    </button>
                  </form>
                ) : (
                  <p className="mt-3 text-[11.5px] text-muted">
                    <a href="/masuk" className="font-semibold text-primary-700 underline underline-offset-2">
                      Masuk
                    </a>{" "}
                    untuk membalas atau mengapresiasi. Membaca tetap gratis untuk siapa pun.
                  </p>
                )}

                {topic.replies.length ? (
                  <details className="mt-3 rounded-sb-sm border border-line bg-paper px-4 py-2.5">
                    <summary className="cursor-pointer text-[11.5px] font-semibold text-primary-700">
                      Lihat {topic.reply_count} balasan
                    </summary>
                    <div className="mt-2.5 space-y-2.5">
                      {topic.replies.map((reply) => (
                        <div key={reply.id} className="border-l-2 border-line pl-3.5">
                          <p className="text-[10.5px] text-muted">
                            {reply.author_name} · {dateLabel(reply.created_at)}
                          </p>
                          <p className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-ink2">{reply.body}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-sb-sm border border-line bg-white px-5 py-10 text-center">
          <p className="text-[13px] font-semibold text-ink">
            {topics.length ? "Topik yang Anda cari tidak ditemukan." : "Belum ada diskusi yang tampil saat ini."}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-[12px] leading-relaxed text-muted">
            {topics.length
              ? "Coba ubah kata kunci pencarian atau pilih kategori lain."
              : "Jadilah yang pertama memulai percakapan. Topik Anda akan tampil di sini setelah disetujui pengurus."}
          </p>
        </div>
      )}
    </section>
  );
}
