import Link from "next/link";
import { WorkflowGuide } from "@/components/workflow-guide";
import type { Metadata } from "next";
import { CalendarDays, Phone } from "lucide-react";
import {
  Badge,
  Card,
  CardHeader,
  Notice,
  PageHeader,
  SummaryStrip,
  Tabs,
} from "@/components/ui";
import { can, requireIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { updateMembershipStatus } from "@/app/actions/membership-management";

export const metadata: Metadata = { title: "Buku Induk Anggota" };

interface Counts {
  active_count: number;
  pending_count: number;
  inactive_count: number;
  left_count: number;
}

interface MemberRow {
  id: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  village: string | null;
  member_number: string | null;
  status: "pending" | "active" | "inactive" | "left" | "archived";
  valid_from: string | null;
  valid_until: string | null;
  created_at: string;
}

const tabToStatus: Record<string, MemberRow["status"]> = {
  aktif: "active",
  menunggu: "pending",
  nonaktif: "inactive",
  keluar: "left",
};

const statusLabel: Record<MemberRow["status"], string> = {
  pending: "Menunggu verifikasi",
  active: "Aktif",
  inactive: "Nonaktif",
  left: "Keluar",
  archived: "Diarsipkan",
};

const statusTone: Record<MemberRow["status"], "success" | "warning" | "neutral"> = {
  pending: "warning",
  active: "success",
  inactive: "neutral",
  left: "neutral",
  archived: "neutral",
};

function dateLabel(value: string | null): string {
  if (!value) return "Belum ditetapkan";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default async function BukuIndukPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; result?: string; q?: string }>;
}) {
  const identity = await requireIdentity("secretariat:read");
  const { status, result, q = "" } = await searchParams;
  const searchQuery = q.trim().slice(0, 80);
  const activeTab = status && status in tabToStatus ? status : "aktif";
  const selectedStatus = tabToStatus[activeTab];
  const canManage = can(identity, "membership:activate");
  const sql = getV9Sql();

  const [countResult, memberResult] = await Promise.all([
    sql`
      SELECT
        count(*) FILTER (WHERE status = 'active')::int AS active_count,
        count(*) FILTER (WHERE status = 'pending')::int AS pending_count,
        count(*) FILTER (WHERE status = 'inactive')::int AS inactive_count,
        count(*) FILTER (WHERE status = 'left')::int AS left_count
      FROM v9.memberships
      WHERE organization_id = ${identity.organizationId}
    `,
    sql`
      SELECT
        membership.id::text AS id,
        person.full_name,
        person.phone,
        person.address,
        person.village,
        membership.member_number,
        membership.status,
        membership.valid_from,
        membership.valid_until,
        membership.created_at
      FROM v9.memberships AS membership
      INNER JOIN v9.people AS person ON person.id = membership.person_id
      WHERE membership.organization_id = ${identity.organizationId}
        AND membership.status = ${selectedStatus}
        AND (
          ${searchQuery} = ''
          OR person.full_name ILIKE ${'%' + searchQuery + '%'}
          OR COALESCE(membership.member_number, '') ILIKE ${'%' + searchQuery + '%'}
          OR COALESCE(person.phone, '') ILIKE ${'%' + searchQuery + '%'}
        )
      ORDER BY membership.created_at DESC
      LIMIT 200
    `,
  ]);

  const counts = rowsFromResult<Counts>(countResult)[0] ?? {
    active_count: 0,
    pending_count: 0,
    inactive_count: 0,
    left_count: 0,
  };
  const list = rowsFromResult<MemberRow>(memberResult);

  const resultMessages: Record<string, { tone: "success" | "warning" | "danger"; text: string }> = {
    active: { tone: "success", text: "Keanggotaan berhasil diaktifkan. Nomor anggota tetap mengikuti penetapan organisasi." },
    inactive: { tone: "warning", text: "Status keanggotaan diubah menjadi nonaktif." },
    left: { tone: "warning", text: "Keanggotaan dicatat telah berakhir." },
    stale: { tone: "warning", text: "Data sudah berubah atau tidak ditemukan. Muat ulang daftar." },
    invalid: { tone: "danger", text: "Perubahan tidak valid. Periksa nomor anggota dan catatan." },
    duplicate: { tone: "danger", text: "Nomor anggota sudah digunakan oleh catatan lain." },
    error: { tone: "danger", text: "Perubahan belum dapat disimpan. Periksa koneksi dan coba kembali." },
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Sekretariat"
        title="Buku induk anggota"
        description="Sumber data resmi keanggotaan. Sekretariat mengelola status dan nomor induk; aplikasi lain membaca catatan sesuai kewenangannya."
        actions={
          can(identity, "field:organisasi:review") ? (
            <Link href="/app/bidang/organisasi/pengajuan" className="sb-btn sb-btn-outline">
              Antrean pengajuan
            </Link>
          ) : undefined
        }
      />

      <WorkflowGuide
        title="Alur pengesahan pada Buku Induk"
        summary="Buku Induk adalah sumber status resmi anggota. Pengajuan yang disetujui belum aktif sampai Sekretariat mengesahkannya di sini."
        steps={[
          { title: "Pilih antrean menunggu", owner: "Sekretariat", detail: "Buka tab Menunggu dan cocokkan identitas, kontak, serta hasil persetujuan pengajuan." },
          { title: "Lengkapi nomor anggota", owner: "Petugas Buku Induk", detail: "Tetapkan nomor induk bila diperlukan dan catat perubahan penting pada catatan audit." },
          { title: "Aktifkan keanggotaan", owner: "Sekretariat berwenang", detail: "Ubah status menjadi Aktif setelah pemeriksaan selesai. Status aktif menetapkan tanggal mulai keanggotaan." },
          { title: "Kelola akses portal", owner: "Sekretariat", detail: "Setelah status aktif, buka Kelola akses portal. Undangan akun mengikuti status email terverifikasi dan tidak mengganti status keanggotaan." },
        ]}
        input="Catatan keanggotaan yang menunggu, identitas dan kontak, nomor induk bila ada, keputusan aktivasi, serta catatan audit."
        output="Data keanggotaan resmi dengan status aktif/nonaktif/keluar, nomor induk, tanggal mulai/akhir, dan jalur pengelolaan akses portal."
        note="Persetujuan minat bergabung hanya membuat keanggotaan berstatus menunggu. Aktivasi akun portal merupakan proses terpisah dan anggota membuat kata sandinya sendiri."
      />

      {result && resultMessages[result] ? (
        <div className="mb-4">
          <Notice tone={resultMessages[result].tone} title="Pembaruan buku induk">
            {resultMessages[result].text}
          </Notice>
        </div>
      ) : null}

      <div id="buku-induk" className="mt-4">
        <form method="get" action="/app/sekretariat/anggota#buku-induk" className="mb-3 rounded-xl border border-line bg-white p-3 sm:flex sm:items-end sm:gap-3">
          <input type="hidden" name="status" value={activeTab} />
          <div className="min-w-0 flex-1">
            <label htmlFor="member-search" className="mb-1 block text-xs font-semibold text-ink2">Cari anggota pada antrean ini</label>
            <input id="member-search" name="q" type="search" maxLength={80} defaultValue={searchQuery} className="sb-input min-h-11" placeholder="Nama, nomor induk, atau nomor WhatsApp" />
          </div>
          <div className="mt-2 flex gap-2 sm:mt-0">
            <button type="submit" className="sb-btn sb-btn-primary min-h-11 flex-1 sm:flex-none">Cari anggota</button>
            {searchQuery ? <Link href={`/app/sekretariat/anggota?status=${activeTab}#buku-induk`} className="sb-btn sb-btn-outline min-h-11">Hapus pencarian</Link> : null}
          </div>
        </form>
        <Tabs
          active={activeTab}
          tabs={[
            { key: "aktif", label: `Aktif (${counts.active_count})`, href: `/app/sekretariat/anggota?status=aktif${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}` },
            { key: "menunggu", label: `Menunggu (${counts.pending_count})`, href: `/app/sekretariat/anggota?status=menunggu${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}` },
            { key: "nonaktif", label: `Nonaktif (${counts.inactive_count})`, href: `/app/sekretariat/anggota?status=nonaktif${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}` },
            { key: "keluar", label: `Keluar (${counts.left_count})`, href: `/app/sekretariat/anggota?status=keluar${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}` },
          ]}
        />
      </div>

      <div className="mt-4">
        <Card>
          <CardHeader
            title={
              selectedStatus === "active" ? "Anggota aktif" :
              selectedStatus === "pending" ? "Menunggu verifikasi" :
              selectedStatus === "inactive" ? "Anggota nonaktif" : "Keanggotaan berakhir"
            }
            subtitle={`${list.length} catatan ditemukan${searchQuery ? ` untuk “${searchQuery}”` : ""} · maksimal 200 catatan per tampilan`}
            action={<Badge tone="neutral">Database organisasi</Badge>}
          />
          {list.length ? (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="sb-table min-w-[1000px]">
                  <thead>
                    <tr>
                      <th>No. induk</th><th>Nama</th><th>Kontak & alamat</th>
                      <th>Bergabung</th><th>Status</th>{canManage ? <th>Pengelolaan</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((member) => (
                      <tr key={member.id} className="align-top">
                        <td className="whitespace-nowrap font-mono text-[11px] text-muted">
                          {member.member_number ?? <span className="font-sans text-muted2">Belum ditetapkan</span>}
                        </td>
                        <td className="font-semibold text-ink">{member.full_name}{canManage ? <Link href={`/app/sekretariat/anggota/akses?membership_id=${member.id}`} className="mt-2 block text-xs font-semibold text-primary-700 underline">Kelola akses portal</Link> : null}</td>
                        <td>
                          {member.phone ? (
                            <div className="flex items-center gap-1.5 text-[11.5px] text-ink2"><Phone size={11} />{member.phone}</div>
                          ) : <span className="text-muted2">Telepon belum tercatat</span>}
                          <div className="mt-1 max-w-[240px] text-[11px] text-muted">
                            {member.address ?? member.village ?? "Alamat belum tercatat"}
                          </div>
                        </td>
                        <td className="text-[11px] text-muted">
                          <div className="flex items-center gap-1.5"><CalendarDays size={11} />{dateLabel(member.valid_from)}</div>
                          {member.valid_until ? <div className="mt-1">Sampai {dateLabel(member.valid_until)}</div> : null}
                        </td>
                        <td>
                          <Badge tone={statusTone[member.status]}>{statusLabel[member.status]}</Badge>
                        </td>
                        {canManage ? (
                          <td>
                            {member.status === "archived" || member.status === "left" ? (
                              <span className="text-[10.5px] text-muted2">Tidak ada tindakan</span>
                            ) : (
                              <form action={updateMembershipStatus} className="min-w-[185px] space-y-2">
                                <input type="hidden" name="id" value={member.id} />
                                <select
                                  name="decision"
                                  defaultValue={member.status === "active" ? "inactive" : "active"}
                                  className="sb-input !h-8 text-[11px]"
                                  aria-label={`Status untuk ${member.full_name}`}
                                >
                                  <option value="active">Aktifkan</option>
                                  <option value="inactive">Nonaktifkan</option>
                                  <option value="left">Catat keluar</option>
                                </select>
                                <input
                                  name="member_number"
                                  defaultValue={member.member_number ?? ""}
                                  maxLength={40}
                                  className="sb-input !h-8 text-[10.5px]"
                                  placeholder="Nomor anggota (opsional)"
                                />
                                <input
                                  name="note"
                                  maxLength={1000}
                                  className="sb-input !h-8 text-[10.5px]"
                                  placeholder="Catatan audit (opsional)"
                                />
                                <button type="submit" className="sb-btn sb-btn-primary !h-8 !w-full !px-2 text-[10.5px]">
                                  Simpan perubahan
                                </button>
                              </form>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 p-3 md:hidden">
                {list.map((member) => (
                  <article key={member.id} className="rounded-[10px] border border-line bg-white p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-ink">{member.full_name}</div>{canManage ? <Link href={`/app/sekretariat/anggota/akses?membership_id=${member.id}`} className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-primary-700 underline">Kelola akses portal</Link> : null}
                        <div className="mt-0.5 font-mono text-[10px] text-muted2">{member.id.slice(0, 8)}</div>
                      </div>
                      <Badge tone={statusTone[member.status]}>{statusLabel[member.status]}</Badge>
                    </div>
                    <div className="mt-3 grid gap-1.5 border-t border-line pt-3 text-[11.5px] text-muted">
                      {member.phone ? <div className="flex items-center gap-1.5"><Phone size={11} />{member.phone}</div> : null}
                      <div>{member.address ?? member.village ?? "Alamat belum tercatat"}</div>
                      <div>Nomor induk: <span className="font-mono text-ink2">{member.member_number ?? "Belum ditetapkan"}</span></div>
                      <div className="flex items-center gap-1.5"><CalendarDays size={11} />{dateLabel(member.valid_from)}</div>
                    </div>
                    {canManage && member.status !== "archived" && member.status !== "left" ? (
                      <form action={updateMembershipStatus} className="mt-3 space-y-2 border-t border-line pt-3">
                        <input type="hidden" name="id" value={member.id} />
                        <select
                          name="decision"
                          defaultValue={member.status === "active" ? "inactive" : "active"}
                          className="sb-input !h-10 text-[12px]"
                          aria-label={`Status untuk ${member.full_name}`}
                        >
                          <option value="active">Aktifkan</option>
                          <option value="inactive">Nonaktifkan</option>
                          <option value="left">Catat keluar</option>
                        </select>
                        <input name="member_number" defaultValue={member.member_number ?? ""} maxLength={40} className="sb-input !h-10 text-[11.5px]" placeholder="Nomor anggota (opsional)" />
                        <input name="note" maxLength={1000} className="sb-input !h-10 text-[11.5px]" placeholder="Catatan audit (opsional)" />
                        <button type="submit" className="sb-btn sb-btn-primary !h-10 !w-full text-[12px]">Simpan perubahan</button>
                      </form>
                    ) : null}
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="px-4 py-10 text-center text-[12.5px] text-muted">
              {searchQuery ? `Tidak ada anggota dengan kata kunci “${searchQuery}” pada antrean ini. Coba nama, nomor induk, atau nomor WhatsApp lain.` : "Belum ada catatan anggota pada status ini."}
            </div>
          )}
        </Card>
      </div>

      <div className="mt-5">
        <Notice tone="info" title="Pengelolaan data dan privasi">
          Buku induk adalah sumber data keanggotaan. Status, nomor induk, dan riwayat perubahan dikelola
          oleh petugas berwenang serta tercatat dalam riwayat. Pengaktifan anggota tidak otomatis membuat akun login. Gunakan Kelola akses portal untuk mengirim email aktivasi setelah mencocokkan identitas dan alamat email anggota. Cadangan manual memerlukan verifikasi kepemilikan email oleh petugas.
        </Notice>
      </div>

      <SummaryStrip
        title="Ringkasan Buku Induk"
        subtitle="Angka ringkas dengan arah tindak lanjut — kelola status melalui tab Buku Induk di atas."
        items={[
          { label: "Anggota aktif", value: counts.active_count, note: "Catatan resmi berstatus aktif", href: "/app/sekretariat/anggota?status=aktif", action: "Buka daftar aktif" },
          { label: "Menunggu verifikasi", value: counts.pending_count, note: "Perlu pemeriksaan Sekretariat", href: "/app/sekretariat/anggota?status=menunggu", action: "Proses verifikasi" },
          { label: "Nonaktif", value: counts.inactive_count, note: "Riwayat tetap tersimpan", href: "/app/sekretariat/anggota?status=nonaktif", action: "Tinjau nonaktif" },
          { label: "Keluar", value: counts.left_count, note: "Keanggotaan berakhir", href: "/app/sekretariat/anggota?status=keluar", action: "Lihat riwayat keluar" },
        ]}
      />
    </div>
  );
}
