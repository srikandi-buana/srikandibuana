import { excerptFromRichHtml } from "@/lib/rich-text";
import type { Metadata } from "next";
import { Card, CardHeader, EmptyState, Notice } from "@/components/ui";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";
import { formatDateID } from "@/lib/format";
import { createRoleAssignment, endRoleAssignment, appointOfficer, ubahPeranPenugasan, perbaruiIsianSK, kirimUlangAktivasiPengurus, batalkanUndanganPengurus } from "@/app/actions/management-assignments";
import { ConfirmButton } from "@/components/confirm-button";
import { IsiDataOrang, PilihPersonel } from "@/components/penugasan-client";
import { ASSIGNMENT_ROLE_KEYS } from "@/lib/governance";

export const metadata: Metadata = { title: "Penugasan Peran (SK)" };

const ROLE_LABEL: Record<string, string> = {
  platform_admin: "Pengelola Sistem",
  organization_admin: "Admin Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
  cashier: "Kasir POS",
  member: "Anggota",
  government_viewer: "Akses Pemerintah",
  ngo_viewer: "Akses Mitra Program",
  partner_viewer: "Akses Mitra Usaha",
};

interface AssignmentRow {
  id: string;
  user_id: string;
  person_name: string;
  role_key: string;
  scope_kind: string;
  unit_name: string | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  sk_nomor: string | null;
  sk_tanggal: string | null;
  catatan: string | null;
  alasan_berakhir: string | null;
}

interface AccountRow {
  id: string;
  label: string;
}

interface UnitRow {
  id: string;
  name: string;
}

interface PendingOfficerRow {
  id: string;
  email: string;
  person_name: string;
  role_key: string | null;
  sk_nomor: string | null;
  expires_at: string;
  email_sent: boolean;
}

interface SkTerakhir {
  sk_nomor: string | null;
  sk_tanggal: string | null;
}

interface OrangKomunitas {
  nama: string;
  email: string;
  telepon: string;
}

const RESULT_LABEL: Record<string, string> = {
  "assignment-created": "Penugasan berhasil dicatat dan langsung aktif sesuai masa berlakunya.",
  "assignment-ended": "Penugasan diakhiri. Akses terkait otomatis tidak berlaku.",
  "role-updated": "Peran kepengurusan diperbarui — izin akses otomatis mengikuti peran baru.",
  "sk-updated": "Isian SK diperbarui — penugasan tetap aktif, perubahan tercatat di jejak audit.",
  "activation-sent": "Tautan aktivasi dikirim ulang — berlaku 48 jam, tautan lama tidak berlaku.",
  "activation-failed": "SMTP tidak mengonfirmasi penerimaan. Undangan tetap terbuka — ulangi 'Kirim ulang tautan' beberapa saat lagi.",
  "invitation-revoked": "Undangan dibatalkan — tautan aktivasi tidak berlaku dan tidak lagi muncul di daftar menunggu. Pengurus dapat diundang ulang melalui Tambah pengurus.",
  "officer-assigned": "Pengurus berhasil ditambahkan — penugasan langsung aktif mengikuti masa tugas SK.",
  "officer-invited": "Email aktivasi dikirim ke alamat yang dimasukkan. Setelah yang bersangkutan membuka tautan dan membuat kata sandi, jabatan aktif otomatis sesuai SK.",
  "officer-email-failed": "Gagal: SMTP tidak mengonfirmasi penerimaan email aktivasi. Undangan dinonaktifkan; ulangi penambahan setelah email siap. Tidak ada klaim email berhasil masuk.",
  "officer-mail-unconfigured": "Gagal: email otomatis belum dikonfigurasi pada pengaturan server. Tautan tidak dibuat — hubungi pengelola sistem.",
  "sk-required": "Gagal: nomor dan tanggal SK wajib dicatat — tanpa SK tercatat, penugasan tidak boleh diaktifkan (Matriks Bagian 1.4).",
  invalid: "Gagal: isian tidak valid. Periksa kembali formulir.",
  stale: "Gagal: data berubah atau sudah tidak tersedia. Muat ulang halaman.",
  error: "Gagal: terjadi kesalahan saat menyimpan. Tidak ada perubahan yang dicatat.",
};

export default async function PenugasanPage({
  searchParams,
}: {
  searchParams?: Promise<{ result?: string; user?: string }>;
}) {
  const search = await searchParams;
  // Pintasan dari daftar anggota: ?user=<akun_id> memprapilih personel pada form SK.
  const preselectedUser = search?.user && /^[0-9a-f-]{36}$/i.test(search.user) ? search.user : "";
  const identity = await requireIdentity("organization:read");
  const canManage = can(identity, "organization:tasks:write");

  let assignments: AssignmentRow[] = [];
  let accounts: AccountRow[] = [];
  let units: UnitRow[] = [];
  let pendingOfficers: PendingOfficerRow[] = [];
  let skTerakhir: SkTerakhir | null = null;
  let daftarOrang: OrangKomunitas[] = [];
  let unavailable = false;

  try {
    const sql = getV9Sql();
    const [assignmentResult, accountResult, unitResult, pendingResult, skResult, orangResult] = await Promise.all([
      sql`
        SELECT
          assignment.id::text AS id,
          assignment.user_id::text AS user_id,
          COALESCE(person.full_name, account.email) AS person_name,
          assignment.role_key,
          assignment.scope_kind,
          unit.name AS unit_name,
          assignment.valid_from::text AS valid_from,
          assignment.valid_until::text AS valid_until,
          assignment.is_active,
          assignment.conditions->>'sk_nomor' AS sk_nomor,
          assignment.conditions->>'sk_tanggal' AS sk_tanggal,
          assignment.conditions->>'catatan' AS catatan,
          assignment.conditions->>'alasan_berakhir' AS alasan_berakhir
        FROM v9.role_assignments AS assignment
        INNER JOIN v9.user_accounts AS account ON account.id = assignment.user_id
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        LEFT JOIN v9.organization_units AS unit
          ON unit.id = assignment.scope_unit_id
          AND unit.organization_id = assignment.organization_id
        WHERE assignment.organization_id = ${identity.organizationId}
        ORDER BY assignment.is_active DESC, assignment.created_at DESC
        LIMIT 200
      `,
      sql`
        SELECT account.id::text AS id,
          CONCAT(COALESCE(person.full_name, account.email), ' — ', account.email) AS label
        FROM v9.user_accounts AS account
        LEFT JOIN v9.people AS person ON person.id = account.person_id
        WHERE account.status = 'active'
        ORDER BY label
        LIMIT 200
      `,
      sql`
        SELECT unit.id::text AS id, unit.name
        FROM v9.organization_units AS unit
        WHERE unit.organization_id = ${identity.organizationId} AND unit.is_active = true
        ORDER BY unit.sort_order, unit.name
      `,
      sql`
        SELECT
          invite.id::text AS id,
          invite.email,
          person.full_name AS person_name,
          invite.pending_assignment->>'role_key' AS role_key,
          invite.pending_assignment->>'sk_nomor' AS sk_nomor,
          to_char(invite.expires_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS expires_at,
          (invite.smtp_accepted_at IS NOT NULL) AS email_sent
        FROM v9.member_portal_invitations AS invite
        JOIN v9.memberships AS membership ON membership.id = invite.membership_id
        JOIN v9.people AS person ON person.id = membership.person_id
        WHERE invite.organization_id = ${identity.organizationId}
          AND invite.pending_assignment IS NOT NULL
          AND invite.consumed_at IS NULL AND invite.revoked_at IS NULL
        ORDER BY invite.created_at DESC
        LIMIT 50
      `,
      sql`
        SELECT conditions->>'sk_nomor' AS sk_nomor, conditions->>'sk_tanggal' AS sk_tanggal
        FROM v9.role_assignments
        WHERE organization_id = ${identity.organizationId}
          AND conditions->>'sk_nomor' IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
      `,
      sql`
        SELECT DISTINCT person.full_name AS nama,
          COALESCE(person.email, '') AS email,
          COALESCE(person.phone, '') AS telepon
        FROM v9.people AS person
        INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
        WHERE membership.organization_id = ${identity.organizationId}
          AND person.status = 'active'
        ORDER BY person.full_name
        LIMIT 300
      `,
    ]);
    assignments = rowsFromResult<AssignmentRow>(assignmentResult);
    accounts = rowsFromResult<AccountRow>(accountResult);
    units = rowsFromResult<UnitRow>(unitResult);
    pendingOfficers = rowsFromResult<PendingOfficerRow>(pendingResult);
    skTerakhir = rowsFromResult<SkTerakhir>(skResult)[0] ?? null;
    daftarOrang = rowsFromResult<OrangKomunitas>(orangResult);
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[penugasan-page] Source unavailable", errorType);
    unavailable = true;
  }

  // Satu berkas SK untuk seluruh pengurus: nomor & tanggal SK diingat dan
  // dipraktikkan otomatis; masa tugas dimulai hari ini (semua masih dapat diubah).
  const hariIni = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const skNomorSiap = skTerakhir?.sk_nomor ?? "";
  const skTanggalSiap = skTerakhir?.sk_tanggal ?? "";

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Penugasan Peran</h1>
      <Card>
        <CardHeader
          title="Penugasan Peran"
          subtitle="Satu orang = satu akun; jabatan ganda dicatat sebagai penugasan terpisah, masing-masing dengan SK dan masa tugas (Matriks Bagian 1.3)"
        />
        {unavailable ? (
          <div className="p-4"><EmptyState title="Data tidak tersedia" body="Data penugasan tidak dapat dibaca saat ini. Muat ulang atau coba kembali." /></div>
        ) : assignments.length ? (
          <div className="sb-scroll">
            <table className="sb-table min-w-[860px]">
              <thead>
                <tr>
                  <th>Personel</th><th>Jabatan</th><th>Lingkup</th><th>Dasar SK</th><th>Masa tugas</th><th>Status</th>
                  {canManage ? <th>Aksi</th> : null}
                </tr>
              </thead>
              <tbody>
                {assignments.map((row) => (
                  <tr key={row.id}>
                    <td className="font-medium text-ink">{row.person_name}</td>
                    <td className="text-ink2">{ROLE_LABEL[row.role_key] ?? row.role_key}</td>
                    <td className="text-muted">{row.unit_name ?? (row.scope_kind === "self" ? "Data pribadi" : "Organisasi")}</td>
                    <td className="text-[10.5px] text-muted">
                      {row.sk_nomor ? <>SK {row.sk_nomor}{row.sk_tanggal ? ` · ${formatDateID(row.sk_tanggal, "short")}` : ""}</> : <span className="text-[var(--sb-danger)]">Belum tercatat</span>}
                      {row.catatan ? <div className="text-muted2">{excerptFromRichHtml(row.catatan)}</div> : null}
                      {row.alasan_berakhir ? <div className="text-muted2">Berakhir: {row.alasan_berakhir}</div> : null}
                    </td>
                    <td className="whitespace-nowrap text-muted">
                      {row.valid_from ? formatDateID(row.valid_from, "short") : "—"}
                      {" – "}
                      {row.valid_until ? formatDateID(row.valid_until, "short") : "terbuka"}
                    </td>
                    <td>
                      {row.is_active
                        ? <span className="rounded-full bg-[var(--sb-success-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--sb-success)]">Aktif</span>
                        : <span className="rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold text-muted">Berakhir</span>}
                    </td>
                    {canManage ? (
                      <td>
                        {row.is_active ? (
                          <div className="space-y-1.5">
                            <form action={ubahPeranPenugasan} className="flex flex-wrap items-center gap-1">
                              <input type="hidden" name="assignment_id" value={row.id} />
                              <select
                                name="role_key"
                                aria-label={`Peran baru untuk ${row.person_name}`}
                                defaultValue={row.role_key}
                                className="sb-input !h-9 sm:!h-7 w-[132px] max-w-full text-[11px] sm:text-[10px]"
                              >
                                {ASSIGNMENT_ROLE_KEYS.map((key) => (
                                  <option key={key} value={key}>{ROLE_LABEL[key] ?? key}</option>
                                ))}
                              </select>
                              <button type="submit" className="sb-btn sb-btn-primary !h-9 sm:!h-7 !px-2 text-[11px] sm:text-[10px]">Tetapkan</button>
                            </form>
                            <form action={endRoleAssignment} className="space-y-1">
                              <input type="hidden" name="assignment_id" value={row.id} />
                              <input
                                name="catatan"
                                aria-label="Alasan pengakhiran penugasan (wajib)"
                                required
                                minLength={3}
                                maxLength={1000}
                                className="sb-input !h-9 sm:!h-7 w-[150px] max-w-full text-[11px] sm:text-[10px]"
                                placeholder="Alasan pengakhiran (wajib)"
                              />
                              <button type="submit" className="sb-btn sb-btn-outline !h-9 sm:!h-7 !px-2 text-[11px] sm:text-[10px]">Akhiri</button>
                            </form>
                          </div>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4"><EmptyState title="Belum ada penugasan tercatat" body="Catat penugasan peran dari SK pengurus melalui formulir di bawah." /></div>
        )}
      </Card>

      {canManage ? (
        <>
        <Card>
          <CardHeader
            title="Tambah pengurus (ketua, sekretaris, dan lainnya)"
            subtitle="Nama dapat dicari dari data komunitas (otomatis mengisi email & WhatsApp). Nomor & tanggal SK terisi otomatis dari satu berkas SK terakhir. Sudah berakun → langsung aktif; belum → email aktivasi 48 jam."
          />
          <form action={appointOfficer} className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
            <IsiDataOrang orang={daftarOrang} />
            <label className="block text-[11px] font-semibold text-ink2">
              Jabatan (role)
              <select name="role_key" required className="sb-input mt-1 !h-9 text-[11px]">
                {ASSIGNMENT_ROLE_KEYS.map((key) => (
                  <option key={key} value={key}>{ROLE_LABEL[key] ?? key}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Lingkup data
              <select name="scope_kind" required className="sb-input mt-1 !h-9 text-[11px]">
                <option value="organization">Organisasi</option>
                <option value="unit">Unit/Bidang</option>
                <option value="self">Data pribadi</option>
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Unit/Bidang (bila lingkup unit)
              <select name="scope_unit_id" className="sb-input mt-1 !h-9 text-[11px]">
                <option value="">—</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Masa tugas mulai (wajib)
              <input type="date" name="valid_from" required defaultValue={hariIni} className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Masa tugas berakhir
              <input type="date" name="valid_until" className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Nomor SK (wajib)
              <input name="sk_nomor" required minLength={3} maxLength={100} defaultValue={skNomorSiap} className="sb-input mt-1 !h-9 text-[11px]" placeholder="mis. 01/SK-KWT/I/2027" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Tanggal SK (wajib)
              <input type="date" name="sk_tanggal" required defaultValue={skTanggalSiap} className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2 sm:col-span-2">
              Catatan
              <input name="catatan" aria-label="Catatan penugasan (opsional)" maxLength={1000} className="sb-input mt-1 !h-9 text-[11px]" placeholder="Opsional — kewenangan khusus dsb." />
            </label>
            <div className="sm:col-span-2">
              <button type="submit" className="sb-btn sb-btn-primary !h-9 !px-4 text-[11px]">Tambah pengurus</button>
            </div>
          </form>
          {pendingOfficers.length ? (
            <div className="border-t border-line px-4 py-4">
              <h3 className="text-[12px] font-semibold text-ink2">Menunggu aktivasi akun</h3>
              <p className="mt-1 text-[11px] text-muted">Tautan aktivasi berlaku 48 jam. Jabatan beserta isian SK aktif otomatis saat yang bersangkutan membuka tautan dan membuat kata sandi sendiri. Email belum diterima? Gunakan "Kirim ulang tautan aktivasi".</p>
              <ul className="mt-2.5 space-y-2">
                {pendingOfficers.map((row) => (
                  <li key={row.id} className="rounded-[11px] border border-line bg-paper px-3 py-2 text-[11px]">
                    <span className="font-semibold text-ink">{row.person_name}</span>
                    <span className="text-muted"> — {row.email} · {ROLE_LABEL[row.role_key ?? ""] ?? row.role_key} · SK {row.sk_nomor ?? "—"}</span>
                    <div className="mt-0.5 text-[10.5px] text-muted2">Tautan s.d. {row.expires_at} WIB · {row.email_sent ? "diterima SMTP (belum terbukti masuk kotak)" : "belum ada konfirmasi SMTP"}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <form action={kirimUlangAktivasiPengurus}>
                        <input type="hidden" name="invitation_id" value={row.id} />
                        <button type="submit" className="sb-btn sb-btn-outline !h-9 sm:!h-7 !px-2 text-[11px] sm:text-[10px]">Kirim ulang tautan aktivasi</button>
                      </form>
                      <form action={batalkanUndanganPengurus}>
                        <input type="hidden" name="invitation_id" value={row.id} />
                        <ConfirmButton
                          title="Batalkan undangan aktivasi?"
                          body={<>Undangan untuk <span className="font-semibold">{row.person_name}</span> ({row.email}) dibatalkan — tautan aktivasi langsung tidak berlaku dan jabatan yang direncanakan ikut batal. Dapat diundang ulang melalui "Tambah pengurus" bila diperlukan.</>}
                          confirmLabel="Ya, batalkan undangan"
                          className="sb-btn sb-btn-outline !h-9 sm:!h-7 !px-2 text-[11px] sm:text-[10px]"
                        >Batalkan undangan</ConfirmButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
        <Card>
          <CardHeader
            title="Catat penugasan baru"
            subtitle="Pilih personel + jabatan — data sudah terdaftar. Nomor & tanggal SK terisi otomatis dari satu berkas SK terakhir (wajib tercatat, Bagian 1.4); ubah bila berbeda."
          />
          <form action={createRoleAssignment} className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
            <div className="block text-[11px] font-semibold text-ink2">
              Personel (akun)
              <PilihPersonel akun={accounts} name="user_id" awal={preselectedUser} />
            </div>
            <label className="block text-[11px] font-semibold text-ink2">
              Jabatan (role)
              <select name="role_key" required className="sb-input mt-1 !h-9 text-[11px]">
                {ASSIGNMENT_ROLE_KEYS.map((key) => (
                  <option key={key} value={key}>{ROLE_LABEL[key] ?? key}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Lingkup data
              <select name="scope_kind" required className="sb-input mt-1 !h-9 text-[11px]">
                <option value="organization">Organisasi</option>
                <option value="unit">Unit/Bidang</option>
                <option value="self">Data pribadi</option>
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Unit/Bidang (bila lingkup unit)
              <select name="scope_unit_id" className="sb-input mt-1 !h-9 text-[11px]">
                <option value="">—</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name}</option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Masa tugas mulai (wajib)
              <input type="date" name="valid_from" required defaultValue={hariIni} className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Masa tugas berakhir
              <input type="date" name="valid_until" className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Nomor SK (wajib)
              <input name="sk_nomor" required minLength={3} maxLength={100} defaultValue={skNomorSiap} className="sb-input mt-1 !h-9 text-[11px]" placeholder="mis. 01/SK-KWT/I/2027" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Tanggal SK (wajib)
              <input type="date" name="sk_tanggal" required defaultValue={skTanggalSiap} className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2 sm:col-span-2">
              Catatan
              <input name="catatan" maxLength={1000} className="sb-input mt-1 !h-9 text-[11px]" placeholder="Opsional — kewenangan khusus dsb." />
            </label>
            <div className="sm:col-span-2">
              <button type="submit" className="sb-btn sb-btn-primary !h-9 !px-4 text-[11px]">Catat &amp; aktifkan penugasan</button>
            </div>
          </form>
        </Card>

        {assignments.some((row) => row.is_active) ? (
        <Card>
          <CardHeader
            title="Perbarui isian SK (satu berkas)"
            subtitle="Salah ketik atau SK baru untuk pengurus yang sama — perbarui nomor & tanggal SK tanpa mengakhiri penugasan. Setiap perubahan tercatat di jejak audit."
          />
          <form action={perbaruiIsianSK} className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
            <label className="block text-[11px] font-semibold text-ink2">
              Terapkan pada
              <select name="sasaran" required className="sb-input mt-1 !h-9 text-[11px]">
                <option value="all">Semua penugasan aktif ({assignments.filter((row) => row.is_active).length})</option>
                {assignments.filter((row) => row.is_active).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.person_name} — {ROLE_LABEL[row.role_key] ?? row.role_key}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Nomor SK baru (wajib)
              <input name="sk_nomor" required minLength={3} maxLength={100} defaultValue={skNomorSiap} className="sb-input mt-1 !h-9 text-[11px]" placeholder="mis. 02/SK-KWT/I/2027" />
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Tanggal SK baru (wajib)
              <input type="date" name="sk_tanggal" required defaultValue={skTanggalSiap} className="sb-input mt-1 !h-9 text-[11px]" />
            </label>
            <div className="sm:col-span-3">
              <button type="submit" className="sb-btn sb-btn-primary !h-9 !px-4 text-[11px]">Terapkan isian SK</button>
            </div>
          </form>
        </Card>
        ) : null}
        </>
      ) : null}

      {search?.result ? (
        <Notice tone={search.result.includes("created") || search.result.includes("ended") || search.result.includes("assigned") || search.result.includes("invited") || search.result.includes("updated") || search.result.includes("activation-sent") || search.result.includes("invitation-revoked") ? "success" : "warning"} title="Hasil penyimpanan">
          {RESULT_LABEL[search.result] ?? "Proses selesai."}
        </Notice>
      ) : null}

      <Notice tone="info" title="Aturan yang berlaku">
        Penugasan hanya dapat dicatat oleh Admin Organisasi/Ketua (organization:tasks:write) berdasarkan SK
        yang tercatat (Bagian 1.4). Akses otomatis mengikuti masa tugas; penugasan yang berakhir langsung
        tidak memberi akses. Sistem tidak menganggap role login sebagai bukti jabatan.
      </Notice>
    </div>
  );
}
