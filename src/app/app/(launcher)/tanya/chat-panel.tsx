"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Bot, Send, TriangleAlert, UserRound } from "lucide-react";
import { kirimPertanyaan, type TanyaState } from "@/app/actions/tanya-srikandi";

export interface PesanTanya {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "sent" | "unavailable" | "failed";
  detail: string | null;
  dibuat: string;
}

interface Props {
  conversationId: string | null;
  messages: PesanTanya[];
  aiReady: boolean;
}

const AWAL: TanyaState = { ok: true, message: "" };

function TombolKirim() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sb-primary-600)] px-4 text-[13px] font-semibold text-white transition hover:brightness-105 disabled:opacity-60"
    >
      <Send size={15} aria-hidden />
      {pending ? "Mengirim…" : "Tanya"}
    </button>
  );
}

export function ChatPanel({ conversationId, messages, aiReady }: Props) {
  const [state, formAction] = useActionState(kirimPertanyaan, AWAL);
  const [draf, setDraf] = useState("");
  const daftarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.ok && !state.message) setDraf("");
    daftarRef.current?.scrollTo({ top: daftarRef.current.scrollHeight, behavior: "smooth" });
  }, [state, messages.length]);

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={daftarRef}
        className="flex max-h-[58vh] min-h-[240px] flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-white p-4"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="m-auto max-w-sm text-center">
            <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full bg-[var(--sb-primary-50)] text-[var(--sb-primary-600)]">
              <Bot size={20} aria-hidden />
            </div>
            <p className="text-[13px] leading-relaxed text-muted">
              Sapa <strong className="text-ink">Tanya Srikandi</strong> — tanya apa saja seputar pertanian, UMKM,
              organisasi, atau keseharian. Jawaban AI bersifat umum; data internal organisasi tetap di pengurus.
            </p>
          </div>
        ) : null}
        {messages.map((pesan) => (
          <div
            key={pesan.id}
            className={`flex gap-2.5 ${pesan.role === "user" ? "flex-row-reverse" : "flex-row"}`}
          >
            <div
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${
                pesan.role === "user" ? "bg-[var(--sb-primary-600)]" : "bg-ink"
              }`}
            >
              {pesan.role === "user" ? <UserRound size={15} aria-hidden /> : <Bot size={15} aria-hidden />}
            </div>
            <div
              className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                pesan.role === "user"
                  ? "bg-[var(--sb-primary-600)] text-white"
                  : "border border-line bg-[var(--sb-primary-50)] text-ink"
              }`}
            >
              {pesan.content}
              {pesan.status !== "sent" ? (
                <div className="mt-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-amber-700">
                  <TriangleAlert size={11} aria-hidden />
                  {pesan.status === "failed" ? "Layanan AI bermasalah" : "AI tidak tersedia"}
                  {pesan.detail ? ` · ${pesan.detail}` : ""}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {!aiReady ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-800">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            Asisten AI belum dikonfigurasi di server (AI_API_KEY kosong). Pertanyaan tetap dapat dikirim dan
            tercatat, tetapi jawaban akan dilaporkan sebagai tidak tersedia — bukan jawaban palsu.
          </span>
        </div>
      ) : null}

      <form action={formAction} className="flex items-end gap-2">
        <input type="hidden" name="percakapan_id" value={conversationId ?? ""} />
        <div className="flex-1">
          <label htmlFor="pertanyaan" className="sb-label mb-1.5">
            Pertanyaan Anda
          </label>
          <textarea
            id="pertanyaan"
            name="pertanyaan"
            value={draf}
            onChange={(e) => setDraf(e.target.value)}
            rows={2}
            maxLength={2000}
            required
            placeholder="Misalnya: bagaimana cara mengatasi daun cabai menguning?"
            className="w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink outline-none focus:border-[var(--sb-primary-600)]"
          />
          {state.message ? (
            <p className={`mt-1.5 text-[12px] font-medium ${state.ok ? "text-amber-700" : "text-red-600"}`} role="status">
              {state.message}
            </p>
          ) : null}
        </div>
        <TombolKirim />
      </form>
    </div>
  );
}
