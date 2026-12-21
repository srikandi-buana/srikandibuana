import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { can, getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import {
  MAKS_ABSENSI_PER_HARI,
  validasiJenisAbsensi,
  validasiTitikGps,
  type TitikGps,
} from "@/lib/checkin";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });

/**
 * Absensi GPS anggota — check-in dengan koordinat apa adanya (langkah 46).
 *
 * Koordinat disimpan untuk verifikasi; validasi hanya menolak yang tidak
 * masuk akal. Tidak ada klaim kehadiran palsu: setiap check-in adalah
 * fakta "perangkat melaporkan titik ini pada waktu ini".
 */

async function autentikasi(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+([A-Za-z0-9_-]{40,})$/i.exec(authorization);
  if (!bearer) return { gagal: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") };
  const tokenHash = createHash("sha256").update(bearer[1]).digest("hex");
  const identity = await getIdentity();
  if (!identity) return { gagal: fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.") };
  if (!can(identity, "member:self")) return { gagal: fail(403, "Absensi anggota tidak tersedia untuk akun ini.") };
  return { identity, tokenHash };
}

export async function GET(request: Request) {
  const auth = await autentikasi(request);
  if ("gagal" in auth) return auth.gagal;
  const { identity, tokenHash } = auth;

  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit") ?? "20";
  const limit = Number(rawLimit);
  if (!/^\d{1,2}$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail(400, "Batas riwayat absensi tidak valid.");
  }

  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      id: string; kind: string; ref_id: string | null;
      latitude: number; longitude: number; accuracy_m: number; note: string | null; checked_in_at: string;
    }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      )
      SELECT checkin.id::text AS id, checkin.kind, checkin.ref_id::text AS ref_id,
        checkin.latitude::float AS latitude, checkin.longitude::float AS longitude,
        checkin.accuracy_m::float AS accuracy_m, checkin.note,
        to_char(checkin.checked_in_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS checked_in_at
      FROM v9.member_checkins AS checkin
      CROSS JOIN request_context
      WHERE checkin.organization_id = ${identity.organizationId}
        AND checkin.user_id = ${identity.userId}
        AND EXISTS (
          SELECT 1 FROM v9.user_accounts AS account
          INNER JOIN v9.people AS person ON person.id = account.person_id
          INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
          WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
            AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
        )
      ORDER BY checkin.checked_in_at DESC, checkin.id
      LIMIT ${limit}
    `);
    const [ringkas] = rowsFromResult<{ hari_ini: number }>(await sql`
      SELECT count(*)::int AS hari_ini FROM v9.member_checkins
      WHERE organization_id = ${identity.organizationId}
        AND user_id = ${identity.userId}
        AND checked_in_at AT TIME ZONE 'Asia/Jakarta' >= (now() AT TIME ZONE 'Asia/Jakarta')::date
    `);
    return NextResponse.json(
      { ok: true, checkins: rows, summary: { today: ringkas?.hari_ini ?? 0, maxPerDay: MAKS_ABSENSI_PER_HARI } },
      { headers: NO_STORE },
    );
  } catch {
    return fail(500, "Riwayat absensi tidak dapat dimuat.");
  }
}

export async function POST(request: Request) {
  const auth = await autentikasi(request);
  if ("gagal" in auth) return auth.gagal;
  const { identity, tokenHash } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Isi permintaan tidak valid.");
  }
  const data = (body ?? {}) as Record<string, unknown>;
  const jenis = String(data.kind ?? "").trim();
  const refId = data.refId == null ? null : String(data.refId).trim();
  const catatan = data.note == null ? "" : String(data.note).trim();

  if (!validasiJenisAbsensi(jenis)) {
    return fail(400, "Jenis absensi harus kegiatan, pelatihan, rapat, atau mandiri.");
  }
  if (refId !== null && !/^[0-9a-f-]{36}$/i.test(refId)) {
    return fail(400, "Tautan kegiatan tidak valid.");
  }
  if (catatan.length > 300) {
    return fail(400, "Catatan absensi maksimal 300 karakter.");
  }
  const titik: TitikGps = {
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    accuracyM: Number(data.accuracyM),
  };
  const validasi = validasiTitikGps(titik);
  if (!validasi.valid) return fail(400, validasi.reason);

  try {
    const sql = getV9Sql();
    const [dipakai] = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n FROM v9.member_checkins
      WHERE organization_id = ${identity.organizationId}
        AND user_id = ${identity.userId}
        AND checked_in_at AT TIME ZONE 'Asia/Jakarta' >= (now() AT TIME ZONE 'Asia/Jakarta')::date
    `);
    if ((dipakai?.n ?? 0) >= MAKS_ABSENSI_PER_HARI) {
      return fail(429, `Batas ${MAKS_ABSENSI_PER_HARI} check-in per hari sudah tercapai.`);
    }

    // Konflik check-in ganda (D5): satu pengguna satu kali absen per kegiatan
    // (kind + ref_id) per hari — percobaan kedua ditolak dengan status conflict.
    const [sudah] = rowsFromResult<{ n: number }>(await sql`
      SELECT count(*)::int AS n FROM v9.member_checkins
      WHERE organization_id = ${identity.organizationId}
        AND user_id = ${identity.userId}
        AND kind = ${jenis}
        AND ref_id = ${refId}::uuid
        AND checked_in_at AT TIME ZONE 'Asia/Jakarta' >= (now() AT TIME ZONE 'Asia/Jakarta')::date
    `);
    if ((sudah?.n ?? 0) > 0) {
      return fail(409, "Anda sudah absen untuk kegiatan ini hari ini.");
    }

    const rows = rowsFromResult<{ id: string; checked_in_at: string }>(await sql`
      WITH request_context AS MATERIALIZED (
        SELECT set_config('v9.session_token_hash', ${tokenHash}, true)
      ), inserted AS (
        INSERT INTO v9.member_checkins (organization_id, user_id, kind, ref_id, latitude, longitude, accuracy_m, note)
        SELECT ${identity.organizationId}, ${identity.userId}, ${jenis}, ${refId}::uuid,
          ${titik.latitude}, ${titik.longitude}, ${titik.accuracyM}, ${catatan === "" ? null : catatan}
        FROM request_context
        WHERE EXISTS (
          SELECT 1 FROM v9.user_accounts AS account
          INNER JOIN v9.people AS person ON person.id = account.person_id
          INNER JOIN v9.memberships AS membership ON membership.person_id = person.id
          WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
            AND membership.organization_id = ${identity.organizationId} AND membership.status = 'active'
        )
        RETURNING id::text AS id, to_char(checked_in_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS checked_in_at
      )
      SELECT id, checked_in_at FROM inserted
    `);
    if (!rows[0]) return fail(403, "Keanggotaan aktif diperlukan untuk melakukan absensi.");
    return NextResponse.json(
      { ok: true, checkin: { id: rows[0].id, kind: jenis, refId, ...titik, note: catatan || null, checkedInAt: rows[0].checked_in_at } },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return fail(500, "Absensi gagal disimpan.");
  }
}
