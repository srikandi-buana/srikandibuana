import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";
import type { AppIdentity } from "@/lib/identity";

export interface SelfProfileRecord {
  personId: string;
  legalName: string;
  email: string;
  lastLoginAt: string | null;
  preferredName: string;
  phone: string;
  village: string;
  address: string;
  district: string;
  regency: string;
  province: string;
  postalCode: string;
  memberNumber: string | null;
  membershipStatus: string | null;
  joinedOn: string | null;
  role: string;
  scope: string;
  interests: string[];
}

export interface ProfileCvData {
  summary: string;
  educations: Array<{
    id: string;
    institution: string;
    level: string;
    fieldOfStudy: string;
    startYear: number | null;
    endYear: number | null;
    notes: string;
  }>;
  experiences: Array<{
    id: string;
    organizationName: string;
    roleTitle: string;
    kind: string;
    description: string;
    startYear: number | null;
    endYear: number | null;
  }>;
  skills: string[];
  avatarAssetId: string | null;
  bannerAssetId: string | null;
}

const EMPTY_CV: ProfileCvData = {
  summary: "",
  educations: [],
  experiences: [],
  skills: [],
  avatarAssetId: null,
  bannerAssetId: null,
};

/**
 * Memuat CV terstruktur milik akun yang masuk: ringkasan diri, pendidikan,
 * pengalaman, keterampilan, serta referensi foto profil & banner hero.
 */
export async function loadSelfProfileCv(identity: AppIdentity): Promise<ProfileCvData> {
  const sql = getV9Sql();
  const personRows = rowsFromResult<{ person_id: string }>(await sql`
    SELECT account.person_id
    FROM v9.user_accounts AS account
    WHERE account.id = ${identity.userId}
    LIMIT 1
  `);
  const personId = personRows[0]?.person_id;
  if (!personId) return EMPTY_CV;

  const profileRows = rowsFromResult<{
    summary: string;
    avatar_asset_id: string | null;
    banner_asset_id: string | null;
  }>(await sql`
    SELECT summary, avatar_asset_id::text, banner_asset_id::text
    FROM v9.person_profiles
    WHERE person_id = ${personId}
      AND organization_id = ${identity.organizationId}
    LIMIT 1
  `);

  const educationRows = rowsFromResult<{
    id: string;
    institution: string;
    level: string;
    field_of_study: string;
    start_year: number | null;
    end_year: number | null;
    notes: string;
  }>(await sql`
    SELECT id::text, institution, level, field_of_study, start_year, end_year, notes
    FROM v9.person_educations
    WHERE person_id = ${personId}
      AND organization_id = ${identity.organizationId}
    ORDER BY sort_order ASC, created_at ASC
  `);

  const experienceRows = rowsFromResult<{
    id: string;
    organization_name: string;
    role_title: string;
    kind: string;
    description: string;
    start_year: number | null;
    end_year: number | null;
  }>(await sql`
    SELECT id::text, organization_name, role_title, kind, description, start_year, end_year
    FROM v9.person_experiences
    WHERE person_id = ${personId}
      AND organization_id = ${identity.organizationId}
    ORDER BY sort_order ASC, created_at ASC
  `);

  const skillRows = rowsFromResult<{ skill_label: string }>(await sql`
    SELECT skill_label
    FROM v9.person_skills
    WHERE person_id = ${personId}
      AND organization_id = ${identity.organizationId}
    ORDER BY sort_order ASC, created_at ASC
  `);

  return {
    summary: profileRows[0]?.summary ?? "",
    avatarAssetId: profileRows[0]?.avatar_asset_id ?? null,
    bannerAssetId: profileRows[0]?.banner_asset_id ?? null,
    educations: educationRows.map((row) => ({
      id: row.id,
      institution: row.institution,
      level: row.level,
      fieldOfStudy: row.field_of_study,
      startYear: row.start_year,
      endYear: row.end_year,
      notes: row.notes,
    })),
    experiences: experienceRows.map((row) => ({
      id: row.id,
      organizationName: row.organization_name,
      roleTitle: row.role_title,
      kind: row.kind,
      description: row.description,
      startYear: row.start_year,
      endYear: row.end_year,
    })),
    skills: skillRows.map((row) => row.skill_label),
    // asset id dilaporkan sebagai teks; penyajian lewat /api/files/[id]?disposition=inline
  };
}

/**
 * Loads only the authenticated user's own person record, scoped to the
 * organization selected by the server-resolved identity.
 */
export async function loadSelfProfile(identity: AppIdentity): Promise<SelfProfileRecord | null> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    person_id: string;
    full_name: string;
    email: string;
    last_login_at: string | null;
    preferred_name: string | null;
    phone: string | null;
    village: string | null;
    address: string | null;
    district: string | null;
    regency: string | null;
    province: string | null;
    postal_code: string | null;
    member_number: string | null;
    membership_status: string | null;
    joined_on: string | null;
  }>(await sql`
    SELECT
      person.id::text AS person_id,
      person.full_name,
      account.email,
      to_char(account.last_login_at, 'YYYY-MM-DD HH24:MI:SS') AS last_login_at,
      person.preferred_name,
      person.phone,
      person.village,
      person.address,
      person.district,
      person.regency,
      person.province,
      person.postal_code,
      membership.member_number,
      membership.status AS membership_status,
      to_char(membership.valid_from, 'YYYY-MM-DD') AS joined_on
    FROM v9.user_accounts AS account
    INNER JOIN v9.people AS person
      ON person.id = account.person_id
    LEFT JOIN LATERAL (
      SELECT
        member.member_number,
        member.status,
        member.valid_from
      FROM v9.memberships AS member
      WHERE member.person_id = person.id
        AND member.organization_id = ${identity.organizationId}
      ORDER BY
        CASE member.status
          WHEN 'active' THEN 1
          WHEN 'pending' THEN 2
          WHEN 'inactive' THEN 3
          WHEN 'left' THEN 4
          ELSE 5
        END,
        member.created_at DESC
      LIMIT 1
    ) AS membership ON true
    WHERE account.id = ${identity.userId}
      AND person.status = 'active'
    LIMIT 1
  `);

  const row=rows[0];
  if(!row) return null;

  const interestRows=rowsFromResult<{interest_key:string}>(await sql`
    SELECT interest_key
    FROM v9.person_interests
    WHERE organization_id = ${identity.organizationId}
      AND person_id = ${row.person_id}
    ORDER BY interest_label
  `);

  return {
    personId: row.person_id,
    legalName: row.full_name,
    email: row.email,
    lastLoginAt: row.last_login_at,
    preferredName: row.preferred_name ?? "",
    phone: row.phone ?? "",
    village: row.village ?? "",
    address: row.address ?? "",
    district: row.district ?? "",
    regency: row.regency ?? "",
    province: row.province ?? "",
    postalCode: row.postal_code ?? "",
    memberNumber: row.member_number,
    membershipStatus: row.membership_status,
    joinedOn: row.joined_on,
    role: identity.role,
    scope: identity.scope,
    interests: interestRows.map((interest)=>interest.interest_key),
  };
}

export interface PreferensiProfilSaya {
  statusPersonal: string;
  tampilkanAktivitas: boolean;
  tampilkanRingkasan: boolean;
  tampilkanMinat: boolean;
  tampilkanPendidikan: boolean;
  tampilkanPengalaman: boolean;
  tampilkanKeterampilan: boolean;
}

/**
 * Status personal + kendali privasi per bagian profil milik akun yang masuk.
 * Saklar yang belum pernah diatur (baris lama) dianggap menampilkan (true).
 */
export async function muatPreferensiProfilSaya(identity: AppIdentity): Promise<PreferensiProfilSaya> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    status_personal: string | null;
    tampilkan_aktivitas: boolean | null;
    tampilkan_ringkasan: boolean | null;
    tampilkan_minat: boolean | null;
    tampilkan_pendidikan: boolean | null;
    tampilkan_pengalaman: boolean | null;
    tampilkan_keterampilan: boolean | null;
  }>(await sql`
    SELECT
      profile.status_personal,
      profile.tampilkan_aktivitas,
      profile.tampilkan_ringkasan,
      profile.tampilkan_minat,
      profile.tampilkan_pendidikan,
      profile.tampilkan_pengalaman,
      profile.tampilkan_keterampilan
    FROM v9.user_accounts AS account
    LEFT JOIN v9.person_profiles AS profile ON profile.person_id = account.person_id
    WHERE account.id = ${identity.userId}
    LIMIT 1
  `);
  const row = rows[0];
  return {
    statusPersonal: row?.status_personal ?? "",
    tampilkanAktivitas: row?.tampilkan_aktivitas ?? true,
    tampilkanRingkasan: row?.tampilkan_ringkasan ?? true,
    tampilkanMinat: row?.tampilkan_minat ?? true,
    tampilkanPendidikan: row?.tampilkan_pendidikan ?? true,
    tampilkanPengalaman: row?.tampilkan_pengalaman ?? true,
    tampilkanKeterampilan: row?.tampilkan_keterampilan ?? true,
  };
}
