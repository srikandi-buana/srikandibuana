import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import {
  addRecruitmentNote,
  createRecruitmentCard,
  moveRecruitmentCard,
} from "@/app/actions/member-recruitment";
import { Badge, Card, CardHeader, EmptyInline, Notice, PageHeader, SummaryStrip } from "@/components/ui";
import { formatDateID } from "@/lib/format";

export const metadata: Metadata = { title: "Papan Rekrutmen Anggota" };

const STAGES = [
  { key: "prospek", label: "Prospek", tone: "neutral" },
  { key: "dihubungi", label: "Dihubungi", tone: "info" },
  { key: "mendaftar", label: "Mendaftar", tone: "accent" },
  { key: "diterima", label: "Diterima", tone: "success" },
  { key: "ditolak", label: "Ditolak", tone: "warning" },
] as const;

type StageKey = (typeof STAGES)[number]["key"];
const ACTIVE_STAGES: StageKey[] = ["prospek", "dihubungi", "mendaftar"];

const SOURCE_LABELS: Record<string, string> = {
  warga: "Warga sekitar",
  "anggota-lama": "Ajakan anggota",
  website: "Formulir situs",
  "media-sosial": "Media sosial",
  kegiatan: "Kegiatan organisasi",
  lainnya: "Lainnya",
};

interface RecruitmentCard {
  id: string;
  reference_no: string;
  candidate_name: string;
  phone: string;
  source: string;
  stage: StageKey;
  notes: string | null;
  moved_at: string;
  interest_ref: string | null;
  update_count: number;
  last_note: string | null;
}

interface InterestRow {
  id: string;
  reference_no: string;
  applicant_name: string;
  phone: string;
  status: string;
  created_at: string;
}

const messages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
  "recruitment-created": { tone: "success", text: "Kartu calon anggota ditambahkan ke papan rekrutmen." },
  "recruitment-moved": { tone: "success", text: "Tahap rekrutmen diperbarui dan tercatat pada riwayat kartu." },
  "recruitment-note-added": { tone: "success", text: "Catatan tindak lanjut tersimpan." },
  "recruitment-duplicate": { tone: "warning", text: "Formulir minat ini sudah memiliki kartu rekrutmen." },
  "recruitment-transition": { tone: "warning", text: "Perpindahan tahap tidak diperbolehkan: tahap final tidak dapat ditinggalkan." },
  "recruitment-invalid": { tone: "danger", text: "Data tidak valid. Periksa kembali isian." },
  "recruitment-unavailable": { tone: "danger", text: "Calon anggota atau formulir minat tidak ditemukan." },
  "recruitment-error": { tone: "danger", text: "Perubahan belum tersimpan. Periksa koneksi dan coba kembali." },
};

export default async function RecruitmentBoardPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const identity = await requireIdentity("secretariat:read");
  const canWrite = can(identity, "secretariat:members:write");
  const { result } = await searchParams;

  let cards: RecruitmentCard[] = [];
  let interests: InterestRow[] = [];
  try {
    const sql = getV9Sql();
    const cardQuery = await sql`
      SELECT
        card.id::text AS id,
        card.reference_no,
        card.candidate_name,
        card.phone,
        card.source,
        card.stage,
        card.notes,
        card.moved_at::text AS moved_at,
        interest.reference_no AS interest_ref,
        (SELECT count(*)::int FROM v9.member_recruitment_updates AS upd WHERE upd.card_id = card.id) AS update_count,
        (
          SELECT upd.note
          FROM v9.member_recruitment_updates AS upd
          WHERE upd.card_id = card.id
          ORDER BY upd.created_at DESC
          LIMIT 1
        ) AS last_note
      FROM v9.member_recruitment_cards AS card
      LEFT JOIN v9.membership_interests AS interest ON interest.id = card.interest_id
      WHERE card.organization_id = ${identity.organizationId}
      ORDER BY card.moved_at DESC
    `;
    cards = rowsFromResult<RecruitmentCard>(cardQuery);
    const interestQuery = await sql`
      SELECT
        interest.id::text AS id,
        interest.reference_no,
        interest.applicant_name,
        interest.phone,
        interest.status,
        interest.created_at::text AS created_at
      FROM v9.membership_interests AS interest
      WHERE NOT EXISTS (
        SELECT 1 FROM v9.member_recruitment_cards AS card WHERE card.interest_id = interest.id
      )
      ORDER BY interest.created_at DESC
      LIMIT 8
    `;
    interests = rowsFromResult<InterestRow>(interestQuery);
  } catch {
    console.warn("[member-recruitment] Board unavailable");
    return (
      <div className="pb-10">
        <PageHeader
          eyebrow="Sekretariat"
          title="Papan rekrutmen tidak dapat dimuat"
          description="Data gagal dibaca, bukan berarti papan kosong."
        />
        <Notice tone="danger" title="Koneksi papan gagal">
          Tidak ada perubahan yang disimpan. <a href="/app/sekretariat/rekrutmen" className="underline">Muat ulang papan</a> sebelum melanjutkan.
        </Notice>
      </div>
    );
  }

  const perStage = Object.fromEntries(STAGES.map((stage) => [stage.key, cards.filter((card) => card.stage === stage.key).length])) as Record<StageKey, number>;
  const aktif = perStage.prospek + perStage.dihubungi + perStage.mendaftar;

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Papan rekrutmen anggota"
        description="Pelacakan calon anggota dari prospek, dihubungi, mendaftar, sampai diterima atau ditolak — lengkap dengan catatan tindak lanjut berjejak."
        actions={
          <Link href="/app/sekretariat/verifikasi" className="sb-btn sb-btn-outline">
            Verifikasi pendaftaran
          </Link>
        }
      />

      {result && messages[result] ? (
        <div
          role="status"
          className={`mb-4 rounded-[10px] border px-4 py-3 text-[12.5px] ${
            messages[result].tone === "success"
              ? "border-[var(--sb-primary-200)] bg-[var(--sb-primary-50)] text-[#38571a]"
              : messages[result].tone === "danger"
                ? "border-[var(--sb-danger-border)] bg-[var(--sb-danger-bg)] text-[var(--sb-danger)]"
                : "border-line bg-paper text-ink2"
          }`}
        >
          {messages[result].text}
        </div>
      ) : null}

      {canWrite ? (
        <Card className="mt-4">
          <CardHeader title="Tambah calon anggota" subtitle="Kartu manual untuk calon dari kegiatan, ajakan anggota, atau luring." />
          <form action={createRecruitmentCard} className="grid gap-3 px-4 pb-4 md:grid-cols-4">
            <label className="block text-[11px] text-muted">
              Nama calon
              <input name="candidate_name" required minLength={3} maxLength={160} className="sb-input mt-1 w-full min-h-11" placeholder="Nama lengkap" />
            </label>
            <label className="block text-[11px] text-muted">
              Nomor telepon
              <input name="phone" required minLength={8} maxLength={40} className="sb-input mt-1 w-full min-h-11" placeholder="08xxxxxxxxxx" />
            </label>
            <label className="block text-[11px] text-muted">
              Sumber
              <select name="source" defaultValue="warga" className="sb-input mt-1 w-full min-h-11">
                {Object.entries(SOURCE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] text-muted">
              Catatan awal
              <input name="notes" maxLength={2000} className="sb-input mt-1 w-full min-h-11" placeholder="Opsional" />
            </label>
            <div className="md:col-span-4">
              <button type="submit" className="sb-btn sb-btn-primary min-h-11">
                <UserPlus size={15} /> Tambahkan ke papan
              </button>
            </div>
          </form>
        </Card>
      ) : null}

      <div id="papan-rekrutmen" className="mt-5 grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {STAGES.map((stage) => {
          const kolom = cards.filter((card) => card.stage === stage.key);
          return (
            <Card key={stage.key} className="min-w-0">
              <CardHeader
                title={stage.label}
                subtitle={`${kolom.length} calon`}
                action={<Badge tone={stage.tone}>{perStage[stage.key]}</Badge>}
              />
              {kolom.length ? (
                <div className="space-y-3 px-4 pb-4">
                  {kolom.map((card) => {
                    const pilihan = ACTIVE_STAGES.includes(card.stage)
                      ? STAGES.filter((s) => s.key !== card.stage)
                      : [];
                    return (
                      <article key={card.id} className="rounded-[10px] border border-line p-3">
                        <div className="text-[12.5px] font-semibold text-ink">{card.candidate_name}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-muted2">
                          {card.reference_no} · {card.phone}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral">{SOURCE_LABELS[card.source] ?? card.source}</Badge>
                          {card.interest_ref ? <Badge tone="info">{card.interest_ref}</Badge> : null}
                          {card.update_count ? <Badge tone="accent">{card.update_count} catatan</Badge> : null}
                        </div>
                        {card.notes ? <p className="mt-1.5 text-[11px] text-muted">{card.notes}</p> : null}
                        {card.last_note ? (
                          <p className="mt-1 text-[11px] text-ink2">Terakhir: {card.last_note}</p>
                        ) : null}
                        <div className="mt-1 text-[10px] text-muted2">Diperbarui {formatDateID(card.moved_at.slice(0, 10), "short")}</div>
                        {canWrite && pilihan.length ? (
                          <form action={moveRecruitmentCard} className="mt-2 space-y-1.5">
                            <input type="hidden" name="id" value={card.id} />
                            <select name="next" aria-label={`Tahap berikutnya untuk ${card.candidate_name}`} className="sb-input min-h-11 w-full">
                              {pilihan.map((tujuan) => (
                                <option key={tujuan.key} value={tujuan.key}>Pindah ke {tujuan.label}</option>
                              ))}
                            </select>
                            <input name="note" maxLength={2000} className="sb-input min-h-11 w-full" placeholder="Catatan perpindahan (opsional)" />
                            <button type="submit" className="sb-btn sb-btn-outline min-h-11 w-full">Pindahkan tahap</button>
                          </form>
                        ) : null}
                        {canWrite ? (
                          <form action={addRecruitmentNote} className="mt-1.5 space-y-1.5">
                            <input type="hidden" name="id" value={card.id} />
                            <input name="note" required minLength={2} maxLength={2000} className="sb-input min-h-11 w-full" placeholder="Catat tindak lanjut" />
                            <button type="submit" className="sb-btn sb-btn-outline min-h-11 w-full">Simpan catatan</button>
                          </form>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyInline>Belum ada calon di tahap ini.</EmptyInline>
              )}
            </Card>
          );
        })}
      </div>

      <div id="formulir-minat" className="mt-5">
        <Card>
          <CardHeader
            title="Formulir minat terbaru"
            subtitle="Pengajuan minat keanggotaan yang belum memiliki kartu rekrutmen"
            action={<Badge tone="neutral">{interests.length} formulir</Badge>}
          />
          {interests.length ? (
            <div className="divide-y divide-line">
              {interests.map((interest) => (
                <div key={interest.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-ink">{interest.applicant_name}</div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-muted2">
                      {interest.reference_no} · {interest.phone} · {formatDateID(interest.created_at.slice(0, 10), "short")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{interest.status}</Badge>
                    {canWrite ? (
                      <form action={createRecruitmentCard}>
                        <input type="hidden" name="candidate_name" value={interest.applicant_name} />
                        <input type="hidden" name="phone" value={interest.phone} />
                        <input type="hidden" name="source" value="website" />
                        <input type="hidden" name="interest_id" value={interest.id} />
                        <button type="submit" className="sb-btn sb-btn-outline min-h-11">Jadikan kartu</button>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyInline>Semua formulir minat sudah terwakili kartu.</EmptyInline>
          )}
        </Card>
      </div>

      <SummaryStrip
        title="Ringkasan rekrutmen"
        subtitle="Jumlah calon per tahap — sumber data papan di atas."
        items={[
          { label: "Prospek", value: perStage.prospek, note: "Belum dihubungi", href: "#papan-rekrutmen", action: "Buka papan" },
          { label: "Dalam proses", value: aktif, note: "Prospek, dihubungi, mendaftar", href: "#papan-rekrutmen", action: "Buka papan" },
          { label: "Diterima", value: perStage.diterima, note: "Lolos rekrutmen", href: "#papan-rekrutmen", action: "Buka papan" },
          { label: "Formulir belum terhubung", value: interests.length, note: "Perlu dijadikan kartu", href: "#formulir-minat", action: "Buka formulir minat" },
        ]}
      />

      <div className="mt-5">
        <Notice tone="info" title="Alur tahap rekrutmen">
          Tahap aktif (prospek, dihubungi, mendaftar) dapat berpindah satu sama lain; diterima dan
          ditolak bersifat final. Setiap perpindahan dan catatan tercatat pada riwayat kartu dan audit.
          Kartu yang sudah masuk formulir pendaftaran diverifikasi melalui{" "}
          <Link href="/app/sekretariat/verifikasi" className="underline">Verifikasi Pendaftaran</Link>.
        </Notice>
      </div>
    </div>
  );
}
