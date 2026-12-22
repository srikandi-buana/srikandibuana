import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface RiwayatKeanggotaan {
  id: string;
  nomor: string | null;
  jabatan: string | null;
  status: string;
  mulai: string | null;
  sampai: string | null;
}

export interface RiwayatKontribusi {
  id: string;
  tanggal: string;
  deskripsi: string;
  nominal: string;
  referensi: string | null;
}

export interface RiwayatAkun {
  id: string;
  aksi: string;
  entitas: string;
  waktu: string;
  ringkasan: string;
}

export interface RiwayatSosial {
  id: string;
  waktu: string | null;
  jenis: string;
  judul: string;
  sub: string;
}

export interface RiwayatSaya {
  keanggotaan: RiwayatKeanggotaan[];
  kontribusi: RiwayatKontribusi[];
  kontribusiTotal: string;
  akun: RiwayatAkun[];
  sosial: RiwayatSosial[];
  unavailable: boolean;
}

/**
 * Arsip rekam jejak pengguna dari transaksi organisasi yang sah
 * (keanggotaan, kontribusi, perubahan akun). Data baca-saja — riwayat
 * administratif tidak dapat dimanipulasi oleh pemilik akun.
 */
export async function loadRiwayatSaya(userId: string, organizationId: string): Promise<RiwayatSaya> {
  const sql = getV9Sql();
  const result: RiwayatSaya = {
    keanggotaan: [],
    kontribusi: [],
    kontribusiTotal: "0",
    akun: [],
    sosial: [],
    unavailable: false,
  };

  try {
    const rows = rowsFromResult<{
      id: string;
      member_number: string | null;
      position_title: string | null;
      status: string;
      valid_from: string | null;
      valid_until: string | null;
    }>(await sql`
      SELECT
        membership.id::text,
        membership.member_number,
        membership.position_title,
        membership.status,
        to_char(membership.valid_from, 'YYYY-MM-DD') AS valid_from,
        to_char(membership.valid_until, 'YYYY-MM-DD') AS valid_until
      FROM v9.memberships AS membership
      INNER JOIN v9.user_accounts AS account ON account.person_id = membership.person_id
      WHERE account.id = ${userId} AND membership.organization_id = ${organizationId}
      ORDER BY membership.valid_from DESC NULLS LAST
    `);
    result.keanggotaan = rows.map((row) => ({
      id: row.id,
      nomor: row.member_number,
      jabatan: row.position_title,
      status: row.status,
      mulai: row.valid_from,
      sampai: row.valid_until,
    }));
  } catch {
    result.unavailable = true;
  }

  try {
    const rows = rowsFromResult<{
      id: string;
      journal_date: string;
      description: string;
      allocation_amount: string;
      reference_no: string | null;
    }>(await sql`
      SELECT
        allocation.id::text AS id,
        to_char(journal.journal_date, 'YYYY-MM-DD') AS journal_date,
        journal.description,
        allocation.allocation_amount::text AS allocation_amount,
        journal.reference_no
      FROM v9.user_accounts AS account
      INNER JOIN v9.memberships AS membership
        ON membership.person_id = account.person_id
        AND membership.organization_id = ${organizationId}
      INNER JOIN v9.finance_contribution_allocations AS allocation
        ON allocation.membership_id = membership.id
        AND allocation.organization_id = membership.organization_id
      INNER JOIN v9.finance_journals AS journal
        ON journal.id = allocation.journal_id
        AND journal.organization_id = allocation.organization_id
        AND journal.status = 'posted'
      WHERE account.id = ${userId}
      ORDER BY journal.journal_date DESC, allocation.created_at DESC
      LIMIT 100
    `);
    result.kontribusi = rows.map((row) => ({
      id: row.id,
      tanggal: row.journal_date,
      deskripsi: row.description,
      nominal: row.allocation_amount,
      referensi: row.reference_no,
    }));
    result.kontribusiTotal = result.kontribusi
      .reduce((sum, item) => sum + Number(item.nominal), 0)
      .toString();
  } catch {
    result.unavailable = true;
  }

  try {
    const rows = rowsFromResult<{
      id: string;
      action: string;
      entity_type: string;
      waktu: string;
      ringkasan: string;
    }>(await sql`
      SELECT
        event.id::text,
        event.action,
        event.entity_type,
        to_char(event.occurred_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
        LEFT(COALESCE(event.after_state #>> '{preferred_name}', event.entity_type), 120) AS ringkasan
      FROM v9.audit_events AS event
      WHERE event.actor_user_id = ${userId} AND event.organization_id = ${organizationId}
      ORDER BY event.occurred_at DESC
      LIMIT 20
    `);
    result.akun = rows.map((row) => ({
      id: row.id,
      aksi: row.action,
      entitas: row.entity_type,
      waktu: row.waktu,
      ringkasan: row.ringkasan,
    }));
  } catch {
    result.unavailable = true;
  }

  // Riwayat sosial — kronologi postingan, interaksi, dan perubahan hubungan
  // sosial (ikuti/favorit/lapor). Perubahan hubungan tercatat sejak fitur ini
  // tersedia; peristiwa lebih dahulu tidak dapat direkonstruksi.
  try {
    const rows = rowsFromResult<{
      id: string;
      waktu: string | null;
      jenis: string;
      judul: string;
      sub: string;
    }>(await sql`
      (
        SELECT
          topik.id::text AS id,
          to_char(topik.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
          'postingan' AS jenis,
          LEFT(topik.judul, 120) AS judul,
          COALESCE(kategori.name, '') AS sub
        FROM komunitas.topik AS topik
        LEFT JOIN v9.forum_categories AS kategori ON kategori.id = topik.kategori_id
        WHERE topik.penulis_id = ${userId}
      )
      UNION ALL
      (
        SELECT
          balasan.id::text AS id,
          to_char(balasan.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
          'balasan' AS jenis,
          LEFT(topik2.judul, 120) AS judul,
          LEFT(balasan.isi, 120) AS sub
        FROM komunitas.balasan AS balasan
        INNER JOIN komunitas.topik AS topik2 ON topik2.id = balasan.topik_id
        WHERE balasan.penulis_id = ${userId}
      )
      UNION ALL
      (
        SELECT
          suka.id::text AS id,
          to_char(suka.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
          'apresiasi' AS jenis,
          LEFT(COALESCE(topik3.judul, topik4.judul), 120) AS judul,
          CASE WHEN suka.topik_id IS NOT NULL THEN 'pada topik' ELSE 'pada balasan' END AS sub
        FROM komunitas.suka AS suka
        LEFT JOIN komunitas.topik AS topik3 ON topik3.id = suka.topik_id
        LEFT JOIN komunitas.balasan AS balasan2 ON balasan2.id = suka.balasan_id
        LEFT JOIN komunitas.topik AS topik4 ON topik4.id = balasan2.topik_id
        WHERE suka.pengguna_id = ${userId}
      )
      UNION ALL
      (
        SELECT
          riwayat.id::text AS id,
          to_char(riwayat.dibuat_pada AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu,
          riwayat.aksi AS jenis,
          riwayat.target_label AS judul,
          riwayat.target_jenis AS sub
        FROM komunitas.riwayat_sosial AS riwayat
        WHERE riwayat.user_id = ${userId}
      )
      ORDER BY waktu DESC NULLS LAST
      LIMIT 100
    `);
    result.sosial = rows.map((row) => ({
      id: row.id,
      waktu: row.waktu,
      jenis: row.jenis,
      judul: row.judul,
      sub: row.sub,
    }));
  } catch {
    result.unavailable = true;
  }

  return result;
}
