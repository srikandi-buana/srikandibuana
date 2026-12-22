/**
 * Ringkasan email pesan — BATCHING harian (diproses oleh cron existing
 * /api/cron/activity-email), sesuai arahan "jangan mengirim email untuk
 * setiap pesan secara membabi buta".
 *
 * Aturan privasi: isi pesan TIDAK pernah disertakan secara default; bila
 * preferensi `pratinjau_pesan` aktif, hanya pratinjau singkat pesan terakhir
 * yang tampil. Dedupe per pengguna per hari (pesan.email_ringkasan.dedupe_key)
 * mencegah email ganda.
 */
import nodemailer from "nodemailer";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { brandedEmailFrame, escapeEmailHtml, emailBrandText } from "@/lib/email-branding";

interface KandidatRingkasan {
  user_id: string;
  email: string;
  nama: string;
  belum_baca: number;
  percakapan: number;
  permintaan: number;
  pratinjau_pesan: boolean;
  pratinjau_terakhir: string | null;
  sumber_nama: string | null;
}

export async function prosesEmailRingkasan(): Promise<{ antre: number; terkirim: number; dilewati: number }> {
  const sql = getV9Sql();
  const hariIni = new Date().toISOString().slice(0, 10);

  const kandidat = rowsFromResult<KandidatRingkasan>(await sql`
    SELECT
      akun.id::text AS user_id,
      akun.email,
      COALESCE(person.full_name, akun.email) AS nama,
      (
        SELECT count(*)::int FROM pesan.pesan AS m
        INNER JOIN pesan.peserta AS s ON s.percakapan_id = m.percakapan_id
          AND s.user_id = akun.id AND s.keluar_pada IS NULL
        WHERE m.pengirim_id <> akun.id
          AND m.dibuat_pada > COALESCE(s.terakhir_baca_pada, '1970-01-01'::timestamptz)
          AND m.ditarik_pada IS NULL
      ) AS belum_baca,
      (
        SELECT count(DISTINCT m.percakapan_id)::int FROM pesan.pesan AS m
        INNER JOIN pesan.peserta AS s ON s.percakapan_id = m.percakapan_id
          AND s.user_id = akun.id AND s.keluar_pada IS NULL
        WHERE m.pengirim_id <> akun.id
          AND m.dibuat_pada > COALESCE(s.terakhir_baca_pada, '1970-01-01'::timestamptz)
          AND m.ditarik_pada IS NULL
      ) AS percakapan,
      (
        SELECT count(*)::int FROM pesan.permintaan AS r
        WHERE r.penerima_id = akun.id AND r.status = 'menunggu'
      ) AS permintaan,
      pref.pratinjau_pesan,
      (
        SELECT left(m2.isi, 120) FROM pesan.pesan AS m2
        INNER JOIN pesan.peserta AS s2 ON s2.percakapan_id = m2.percakapan_id
          AND s2.user_id = akun.id AND s2.keluar_pada IS NULL
        WHERE m2.pengirim_id <> akun.id AND m2.ditarik_pada IS NULL AND m2.isi <> ''
        ORDER BY m2.dibuat_pada DESC LIMIT 1
      ) AS pratinjau_terakhir,
      (
        SELECT COALESCE(p3.full_name, a3.email) FROM pesan.pesan AS m3
        INNER JOIN pesan.peserta AS s3 ON s3.percakapan_id = m3.percakapan_id
          AND s3.user_id = akun.id AND s3.keluar_pada IS NULL
        INNER JOIN v9.user_accounts AS a3 ON a3.id = m3.pengirim_id
        LEFT JOIN v9.people AS p3 ON p3.id = a3.person_id
        WHERE m3.pengirim_id <> akun.id AND m3.ditarik_pada IS NULL
        ORDER BY m3.dibuat_pada DESC LIMIT 1
      ) AS sumber_nama
    FROM v9.user_accounts AS akun
    INNER JOIN v9.people AS person ON person.id = akun.person_id
    INNER JOIN pesan.preferensi AS pref ON pref.user_id = akun.id
    WHERE akun.status = 'active'
      AND akun.email_verified_at IS NOT NULL
      AND pref.email_ringkasan = true
  `);

  let antre = 0;
  let terkirim = 0;
  let dilewati = 0;

  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.GMAIL_USER ?? "";
  const password = process.env.GMAIL_APP_PASSWORD ?? "";
  const origin = process.env.APP_URL ?? "https://srikandibuana.vercel.app";
  const bolehKirim = Boolean(user && password);

  for (const calon of kandidat) {
    const adaIsi = Number(calon.belum_baca) > 0 || Number(calon.permintaan) > 0;
    if (!adaIsi) continue;

    const dedupeKey = `ringkasan:${calon.user_id}:${hariIni}`;
    const dibuat = rowsFromResult<{ id: string; state: string }>(await sql`
      WITH updated AS (
        UPDATE pesan.email_ringkasan SET state = pesan.email_ringkasan.state
        WHERE dedupe_key = ${dedupeKey}
        RETURNING id, state
      ), inserted AS (
        INSERT INTO pesan.email_ringkasan (user_id, dedupe_key)
        SELECT ${calon.user_id}, ${dedupeKey}
        WHERE NOT EXISTS (SELECT 1 FROM pesan.email_ringkasan AS existing
          WHERE existing.dedupe_key = ${dedupeKey})
        RETURNING id, state
      )
      SELECT id, state FROM updated UNION ALL SELECT id, state FROM inserted
    `);
    const pekerjaan = dibuat[0];
    if (!pekerjaan || pekerjaan.state !== "pending") {
      dilewati += 1;
      continue;
    }
    antre += 1;
    if (!bolehKirim) continue;

    await sql`UPDATE pesan.email_ringkasan SET state = 'sending', attempts = attempts + 1 WHERE id = ${pekerjaan.id}`;
    try {
      const pratinjauHtml =
        calon.pratinjau_pesan && calon.pratinjau_terakhir
          ? `<p style="margin:12px 0 0;font-size:13px;color:#475569;">Pratinjau terbaru dari ${escapeEmailHtml(calon.sumber_nama ?? "lawan bicara")}: &ldquo;${escapeEmailHtml(calon.pratinjau_terakhir)}&rdquo;</p>`
          : `<p style="margin:12px 0 0;font-size:12px;color:#64748b;">Isi pesan tidak disertakan demi privasi. Buka aplikasi untuk membacanya.</p>`;
      const isiHtml = `
        <h1 style="margin:0 0 8px;font-size:18px;color:#044733;">Ringkasan pesan Anda</h1>
        <p style="margin:0;font-size:13.5px;color:#334155;">
          Halo ${escapeEmailHtml(calon.nama)}, Anda memiliki
          <b>${Number(calon.belum_baca)} pesan belum dibaca</b> dari
          <b>${Number(calon.percakapan)} percakapan</b>${Number(calon.permintaan) > 0 ? ` dan <b>${Number(calon.permintaan)} permintaan pesan</b>` : ""}.
        </p>
        ${pratinjauHtml}
        <p style="margin:20px 0 0;"><a href="${origin}/app/pesan"
          style="display:inline-block;padding:10px 18px;border-radius:10px;background:#087f5b;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;">Buka Pesan</a></p>
      `;
      const html = brandedEmailFrame({
        origin,
        preheader: "Ringkasan pesan belum dibaca di Srikandi Buana",
        category: "Ringkasan pesan (harian)",
        contentHtml: isiHtml,
        footerHtml: emailBrandText(origin),
        settings: { sender_name: "Srikandi Buana" },
      });
      const transport = nodemailer.createTransport({
        host: "smtp.gmail.com",
        port,
        secure: port === 465,
        requireTLS: true,
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
        auth: { user, pass: password },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        logger: false,
        debug: false,
      });
      await transport.sendMail({
        to: calon.email,
        subject: "Ringkasan pesan Anda — Srikandi Buana",
        html,
        from: { name: "Srikandi Buana", address: user },
        messageId: `<pesan-ringkasan-${pekerjaan.id}@${new URL(origin).hostname}>`,
      });
      await sql`UPDATE pesan.email_ringkasan SET state = 'accepted', diproses_pada = now() WHERE id = ${pekerjaan.id}`;
      terkirim += 1;
    } catch {
      await sql`
        UPDATE pesan.email_ringkasan
        SET state = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END
        WHERE id = ${pekerjaan.id}
      `;
      dilewati += 1;
    }
  }

  return { antre, terkirim, dilewati };
}
