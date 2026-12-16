import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getIdentity } from "@/lib/session";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { MEMBER_INTEREST_OPTIONS } from "@/config/member-profile";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const fail = (status: number, pesan: string) => NextResponse.json({ ok: false, pesan }, { status, headers: NO_STORE });
const validBearer = (request: Request) => /^Bearer\s+[A-Za-z0-9_-]{40,}$/i.test(request.headers.get("authorization") ?? "");
const safeErrorName = (reason: unknown) => reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";

export async function GET(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  try {
    const sql = getV9Sql();
    const rows = rowsFromResult<{
      person_id: string; legal_name: string; preferred_name: string | null; phone: string | null;
      village: string | null; address: string | null; district: string | null; regency: string | null;
      province: string | null; postal_code: string | null; avatar_asset_id: string | null; banner_asset_id: string | null;
    }>(await sql`
      SELECT person.id::text AS person_id, person.full_name AS legal_name, person.preferred_name,
        person.phone, person.village, person.address, person.district, person.regency, person.province, person.postal_code,
        profile.avatar_asset_id::text AS avatar_asset_id, profile.banner_asset_id::text AS banner_asset_id
      FROM v9.user_accounts AS account
      INNER JOIN v9.people AS person ON person.id = account.person_id
      LEFT JOIN v9.person_profiles AS profile ON profile.person_id = person.id AND profile.organization_id = ${identity.organizationId}
      WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
      LIMIT 1
    `);
    if (!rows[0]) return fail(404, "Profil pribadi tidak tersedia untuk akun ini.");
    const interests = rowsFromResult<{ interest_key: string }>(await sql`
      SELECT interest_key FROM v9.person_interests
      WHERE organization_id = ${identity.organizationId} AND person_id = ${rows[0].person_id}::uuid
      ORDER BY interest_key
    `).map((row) => row.interest_key);
    return NextResponse.json({ ok: true, profile: {
      personId: rows[0].person_id, legalName: rows[0].legal_name,
      preferredName: rows[0].preferred_name ?? "", phone: rows[0].phone ?? "",
      village: rows[0].village ?? "", address: rows[0].address ?? "",
      district: rows[0].district ?? "", regency: rows[0].regency ?? "",
      province: rows[0].province ?? "", postalCode: rows[0].postal_code ?? "", interests,
      avatarAssetId: rows[0].avatar_asset_id, bannerAssetId: rows[0].banner_asset_id,
    }, interestOptions: MEMBER_INTEREST_OPTIONS.map(({ key, label }) => ({ key, label })) }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-profile] Read failed", safeErrorName(reason));
    return fail(500, "Data profil belum dapat dimuat.");
  }
}

/** Self-editable fields only; immutable legal identity and membership data are not accepted. */
export async function PATCH(request: Request) {
  if (!validBearer(request)) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  const identity = await getIdentity();
  if (!identity) return fail(401, "Sesi perangkat tidak valid atau sudah kedaluwarsa.");
  let body: {
    preferredName?: unknown; phone?: unknown; village?: unknown; address?: unknown; district?: unknown;
    regency?: unknown; province?: unknown; postalCode?: unknown; interests?: unknown;
  };
  try { body = await request.json(); } catch { return fail(400, "Format permintaan tidak valid."); }

  const clean = (value: unknown, limit: number) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, limit);
  const preferredName = clean(body.preferredName, 80), phone = String(body.phone ?? "").trim();
  const village = clean(body.village, 120), address = clean(body.address, 250), district = clean(body.district, 120);
  const regency = clean(body.regency, 120), province = clean(body.province, 120), postalCode = String(body.postalCode ?? "").trim();
  const requested = Array.isArray(body.interests) ? body.interests : [];
  const interestKeys = [...new Set(requested.map((item) => String(item)))];
  const interestLabels = new Map<string, string>(MEMBER_INTEREST_OPTIONS.map((option) => [option.key, option.label]));
  if (preferredName.length > 80 || village.length > 120 || address.length > 250 || district.length > 120 || regency.length > 120 || province.length > 120 ||
      (postalCode !== "" && !/^\d{5,10}$/.test(postalCode)) || (phone !== "" && !/^[0-9+()\-\s]{8,20}$/.test(phone)) ||
      interestKeys.length > MEMBER_INTEREST_OPTIONS.length || interestKeys.some((key) => !interestLabels.has(key))) {
    return fail(400, "Periksa nama tampilan, nomor WhatsApp, alamat, kode pos, dan pilihan minat.");
  }

  try {
    const sql = getV9Sql();
    const interestPayload = JSON.stringify(interestKeys.map((key) => ({ interest_key: key, interest_label: interestLabels.get(key) })));
    const rows = rowsFromResult<{ person_id: string }>(await sql`
      WITH target AS (
        SELECT person.id FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person ON person.id = account.person_id
        WHERE account.id = ${identity.userId} AND account.status = 'active' AND person.status = 'active'
        LIMIT 1
      ), updated AS (
        UPDATE v9.people AS person SET
          preferred_name = NULLIF(${preferredName}, ''), phone = NULLIF(${phone}, ''),
          village = NULLIF(${village}, ''), address = NULLIF(${address}, ''),
          district = NULLIF(${district}, ''), regency = NULLIF(${regency}, ''),
          province = NULLIF(${province}, ''), postal_code = NULLIF(${postalCode}, ''), updated_at = now()
        FROM target WHERE person.id = target.id RETURNING person.id
      ), upserted_interests AS (
        INSERT INTO v9.person_interests (organization_id, person_id, interest_key, interest_label)
        SELECT ${identity.organizationId}, updated.id, incoming.interest_key, incoming.interest_label
        FROM updated CROSS JOIN jsonb_to_recordset(${interestPayload}::jsonb) AS incoming(interest_key text, interest_label text)
        ON CONFLICT (organization_id, person_id, interest_key) DO UPDATE
          SET interest_label = EXCLUDED.interest_label, updated_at = now()
        RETURNING interest_key
      ), removed_interests AS (
        DELETE FROM v9.person_interests AS interest USING updated
        WHERE interest.organization_id = ${identity.organizationId} AND interest.person_id = updated.id
          AND NOT (interest.interest_key = ANY(${interestKeys}::text[]))
        RETURNING interest.interest_key
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
        SELECT ${identity.organizationId}, ${identity.userId}, 'person.profile.updated', 'person', updated.id::text,
          jsonb_build_object('preferred_name', NULLIF(${preferredName}, ''), 'village', NULLIF(${village}, ''),
            'address', NULLIF(${address}, ''), 'district', NULLIF(${district}, ''), 'regency', NULLIF(${regency}, ''),
            'province', NULLIF(${province}, ''), 'postal_code', NULLIF(${postalCode}, ''),
            'interest_count', (SELECT count(*) FROM upserted_interests))
        FROM updated RETURNING id
      ) SELECT updated.id::text AS person_id FROM updated INNER JOIN audit ON true
    `);
    if (!rows[0]) return fail(404, "Profil pribadi tidak tersedia untuk akun ini.");
    revalidatePath("/app/profil"); revalidatePath("/app/anggota/profil"); revalidatePath("/app/anggota");
    return NextResponse.json({ ok: true, pesan: "Profil berhasil disimpan." }, { headers: NO_STORE });
  } catch (reason) {
    console.warn("[mobile-profile] Update failed", safeErrorName(reason));
    return fail(500, "Profil belum tersimpan. Coba lagi.");
  }
}
