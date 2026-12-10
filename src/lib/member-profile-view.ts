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
  validUntil: string | null;
  positionTitle: string | null;
  unitName: string | null;
  roleKey: string | null;
  village: string;
  district: string;
  regency: string;
  province: string;
  postalCode: string;
  address: string;
  bergabungAkun: string | null;
  jumlahPostingan: number;
  jumlahKontribusi: number;
  jumlahKomunitas: number;
  aktivitasTerbaru: MemberProfileAktivitas[];
  interests: string[];
  summary: string;
  educations: MemberProfileEducation[];
  experiences: MemberProfileExperience[];
  skills: string[];
  avatarAssetId: string | null;
  bannerAssetId: string | null;
}

/** Satu peristiwa nyata pada lini masa profil (bukan waktu login). */
export interface MemberProfileAktivitas {
  judul: string;
  sub: string;
  waktu: string;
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
    valid_until: string | null;
    position_title: string | null;
    unit_name: string | null;
    role_key: string | null;
    address: string | null;
    district: string | null;
    regency: string | null;
    province: string | null;
    postal_code: string | null;
    bergabung_akun: string | null;
    jumlah_postingan: number;
    jumlah_kontribusi: number;
    jumlah_komunitas: number;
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
      to_char(membership.valid_until, 'YYYY-MM-DD') AS valid_until,
      membership.position_title,
      unit.name AS unit_name,
      (
        SELECT ra.role_key FROM v9.role_assignments ra
        WHERE ra.user_id = account.id AND ra.is_active = true
        ORDER BY ra.created_at ASC LIMIT 1
      ) AS role_key,
      person.address,
      person.district,
      person.regency,
      person.province,
      person.postal_code,
      to_char(account.created_at, 'YYYY-MM-DD') AS bergabung_akun,
      (SELECT count(*) FROM komunitas.topik t WHERE t.penulis_id = account.id AND t.status = 'aktif')::int AS jumlah_postingan,
      (SELECT count(*) FROM komunitas.balasan b WHERE b.penulis_id = account.id)::int AS jumlah_kontribusi,
      (SELECT count(*) FROM komunitas.ikuti_kategori ik WHERE ik.user_id = account.id)::int AS jumlah_komunitas,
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
    LEFT JOIN v9.organization_units AS unit
      ON unit.id = membership.unit_id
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

  // Lini masa aktivitas nyata: komunitas, keanggotaan, akun, dan postingan.
  const aktivitas: MemberProfileAktivitas[] = [];
  if (row.account_user_id) {
    const ikutRows = rowsFromResult<{ nama: string; waktu: string }>(await sql`
      SELECT k.nama, to_char(i.dibuat_pada, 'YYYY-MM-DD"T"HH24:MI') AS waktu
      FROM komunitas.ikuti_kategori AS i
      INNER JOIN komunitas.kategori AS k ON k.id = i.kategori_id
      WHERE i.user_id = ${row.account_user_id}::uuid
      ORDER BY i.dibuat_pada DESC
      LIMIT 3
    `);
    for (const item of ikutRows) {
      aktivitas.push({ judul: "Bergabung dengan komunitas", sub: item.nama, waktu: item.waktu });
    }
    const topikRows = rowsFromResult<{ judul: string; waktu: string }>(await sql`
      SELECT judul, to_char(dibuat_pada, 'YYYY-MM-DD"T"HH24:MI') AS waktu
      FROM komunitas.topik
      WHERE penulis_id = ${row.account_user_id}::uuid AND status = 'aktif'
      ORDER BY dibuat_pada DESC
      LIMIT 3
    `);
    for (const item of topikRows) {
      aktivitas.push({ judul: "Membagikan topik", sub: item.judul, waktu: item.waktu });
    }
  }
  if (row.bergabung_akun) {
    aktivitas.push({
      judul: "Akun dibuat",
      sub: "Pendaftaran anggota baru",
      waktu: `${row.bergabung_akun}T00:00`,
    });
  }
  aktivitas.push({
    judul: "Menjadi anggota Srikandi Buana",
    sub: row.member_number ? `No. ${row.member_number}` : "Keanggotaan aktif",
    waktu: `${row.joined_on ?? row.bergabung_akun ?? ""}T00:00`,
  });
  aktivitas.sort((a, b) => (a.waktu < b.waktu ? 1 : a.waktu > b.waktu ? -1 : 0));

  return {
    personId: row.person_id,
    accountUserId: row.account_user_id,
    legalName: row.full_name,
    preferredName: row.preferred_name ?? "",
    memberNumber: row.member_number,
    membershipStatus: row.membership_status,
    joinedOn: row.joined_on,
    validUntil: row.valid_until,
    positionTitle: row.position_title,
    unitName: row.unit_name,
    roleKey: row.role_key,
    village: row.village ?? "",
    district: row.district ?? "",
    regency: row.regency ?? "",
    province: row.province ?? "",
    postalCode: row.postal_code ?? "",
    address: row.address ?? "",
    bergabungAkun: row.bergabung_akun,
    jumlahPostingan: Number(row.jumlah_postingan ?? 0),
    jumlahKontribusi: Number(row.jumlah_kontribusi ?? 0),
    jumlahKomunitas: Number(row.jumlah_komunitas ?? 0),
    aktivitasTerbaru: aktivitas.slice(0, 6),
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
