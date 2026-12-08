import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface MemberProfileEducation {
  id: string;
  institution: string;
  level: string;
  fieldOfStudy: string;
  startYear: number | null;
  endYear: number | null;
  notes: string;
}

export interface MemberProfileExperience {
  id: string;
  organizationName: string;
  roleTitle: string;
  kind: string;
  description: string;
  startYear: number | null;
  endYear: number | null;
}

/**
 * Tampilan profil anggota untuk sesama anggota (gaya Facebook): identitas,
 * ringkasan diri, pendidikan, pengalaman, keterampilan, foto profil & banner.
 * Kontak (email/telepon) sengaja tidak termuat — hanya tersedia bagi pemilik
 * profil dan Sekretariat.
 */
export interface MemberProfileView {
  personId: string;
  accountUserId: string | null;
  legalName: string;
  preferredName: string;
  memberNumber: string | null;
  membershipStatus: string | null;
  joinedOn: string | null;
  village: string;
  interests: string[];
  summary: string;
  educations: MemberProfileEducation[];
  experiences: MemberProfileExperience[];
  skills: string[];
  avatarAssetId: string | null;
  bannerAssetId: string | null;
}

export interface MemberDirectoryEntry {
  personId: string;
  legalName: string;
  preferredName: string;
  memberNumber: string | null;
  village: string;
  avatarAssetId: string | null;
}

/**
 * Memuat profil publik seorang anggota (keanggotaan aktif pada organisasi yang
 * sama dengan pemirsa). Mengembalikan null bila orang/keanggotaan tidak ada.
 */
export async function loadMemberProfileView(
  organizationId: string,
  personId: string,
): Promise<MemberProfileView | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(personId)) {
    return null;
  }
  const sql = getV9Sql();

  const personRows = rowsFromResult<{
    person_id: string;
    account_user_id: string | null;
    full_name: string;
    preferred_name: string | null;
    village: string | null;
    member_number: string | null;
    membership_status: string | null;
    joined_on: string | null;
    summary: string | null;
    avatar_asset_id: string | null;
    banner_asset_id: string | null;
  }>(await sql`
    SELECT
      person.id::text AS person_id,
      account.id::text AS account_user_id,
      person.full_name,
      person.preferred_name,
      person.village,
      membership.member_number,
      membership.status AS membership_status,
      to_char(membership.valid_from, 'YYYY-MM-DD') AS joined_on,
      profile.summary,
      profile.avatar_asset_id::text AS avatar_asset_id,
      profile.banner_asset_id::text AS banner_asset_id
    FROM v9.people AS person
    INNER JOIN v9.memberships AS membership
      ON membership.person_id = person.id
      AND membership.organization_id = ${organizationId}
      AND membership.status = 'active'
    LEFT JOIN v9.user_accounts AS account
      ON account.person_id = person.id
    LEFT JOIN v9.person_profiles AS profile
      ON profile.person_id = person.id
      AND profile.organization_id = ${organizationId}
    WHERE person.id = ${personId}::uuid
      AND person.status = 'active'
    LIMIT 1
  `);
  const row = personRows[0];
  if (!row) return null;

  const interestRows = rowsFromResult<{ interest_key: string }>(await sql`
    SELECT interest_key
    FROM v9.person_interests
    WHERE organization_id = ${organizationId}
      AND person_id = ${personId}::uuid
    ORDER BY interest_label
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
    WHERE person_id = ${personId}::uuid
      AND organization_id = ${organizationId}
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
    WHERE person_id = ${personId}::uuid
      AND organization_id = ${organizationId}
    ORDER BY sort_order ASC, created_at ASC
  `);

  const skillRows = rowsFromResult<{ skill_label: string }>(await sql`
    SELECT skill_label
    FROM v9.person_skills
    WHERE person_id = ${personId}::uuid
      AND organization_id = ${organizationId}
    ORDER BY sort_order ASC, created_at ASC
  `);

  return {
    personId: row.person_id,
    accountUserId: row.account_user_id,
    legalName: row.full_name,
    preferredName: row.preferred_name ?? "",
    memberNumber: row.member_number,
    membershipStatus: row.membership_status,
    joinedOn: row.joined_on,
    village: row.village ?? "",
    interests: interestRows.map((interest) => interest.interest_key),
    summary: row.summary ?? "",
    educations: educationRows.map((education) => ({
      id: education.id,
      institution: education.institution,
      level: education.level,
      fieldOfStudy: education.field_of_study,
      startYear: education.start_year,
      endYear: education.end_year,
      notes: education.notes,
    })),
    experiences: experienceRows.map((experience) => ({
      id: experience.id,
      organizationName: experience.organization_name,
      roleTitle: experience.role_title,
      kind: experience.kind,
      description: experience.description,
      startYear: experience.start_year,
      endYear: experience.end_year,
    })),
    skills: skillRows.map((skill) => skill.skill_label),
    avatarAssetId: row.avatar_asset_id,
    bannerAssetId: row.banner_asset_id,
  };
}

/**
 * Direktori anggota (keanggotaan aktif) untuk menjelajahi profil sesama
 * anggota — nama, nomor anggota, desa, dan foto profil saja.
 */
export async function loadMemberDirectory(organizationId: string): Promise<MemberDirectoryEntry[]> {
  const sql = getV9Sql();
  const rows = rowsFromResult<{
    person_id: string;
    full_name: string;
    preferred_name: string | null;
    member_number: string | null;
    village: string | null;
    avatar_asset_id: string | null;
  }>(await sql`
    SELECT
      person.id::text AS person_id,
      person.full_name,
      person.preferred_name,
      membership.member_number,
      person.village,
      profile.avatar_asset_id::text AS avatar_asset_id
    FROM v9.people AS person
    INNER JOIN v9.memberships AS membership
      ON membership.person_id = person.id
      AND membership.organization_id = ${organizationId}
      AND membership.status = 'active'
    LEFT JOIN v9.person_profiles AS profile
      ON profile.person_id = person.id
      AND profile.organization_id = ${organizationId}
    WHERE person.status = 'active'
    ORDER BY person.full_name ASC
    LIMIT 300
  `);
  return rows.map((row) => ({
    personId: row.person_id,
    legalName: row.full_name,
    preferredName: row.preferred_name ?? "",
    memberNumber: row.member_number,
    village: row.village ?? "",
    avatarAssetId: row.avatar_asset_id,
  }));
}
