#!/usr/bin/env node
/**
 * Verify D8 — moderasi & notifikasi bersumber (kontrak sumber + skema):
 * (a) moderator TIDAK boleh memoderasi kontennya sendiri (guard penulis ≠
 *     moderator + pesan jujur + jejak audit); (b) notifikasi hanya lewat satu
 *     pintu kirimNotifikasi, setiap baris log membawa kind + url sumber kejadian
 *     (NOT NULL di skema) dengan status jujur (tidak pernah mengklaim terkirim
 *     palsu).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const forum = readFileSync(resolve("src/app/actions/forum.ts"), "utf8");
const notifikasi = readFileSync(resolve("src/lib/notifikasi.ts"), "utf8");
const skema = readFileSync(resolve("db/migrations/0111_notification_delivery_log.sql"), "utf8");

expect(forum, /author_id <> \$\{moderator\.userId\}/,
  "guard moderasi: penulis ≠ moderator (konten sendiri tak boleh dimoderasi sendiri)");
expect(forum, /Moderator tidak boleh memoderasi konten miliknya sendiri/,
  "penolakan moderasi konten sendiri dilaporkan jujur");
expect(forum, /forum\.topik\.dimoderasi/,
  "keputusan moderasi berjejak audit forum.topik.dimoderasi");
expect(forum, /moderated_by/,
  "pelaku moderasi tercatat (moderated_by / dimoderasi_oleh)");

expect(notifikasi, /export async function kirimNotifikasi/,
  "satu pintu pengiriman notifikasi (kirimNotifikasi)");
expect(notifikasi, /"sent" \| "skipped" \| "failed" \| "unavailable"/,
  "status notifikasi jujur: sent|skipped|failed|unavailable (tanpa klaim terkirim palsu)");
expect(notifikasi, /INSERT INTO v9\.notification_deliveries/,
  "setiap pengiriman meninggalkan baris log per kanal");

expect(skema, /kind text NOT NULL CHECK/,
  "skema: kind (sumber kejadian) wajib pada setiap baris");
expect(skema, /status text NOT NULL CHECK \(status IN \('sent', 'skipped', 'failed', 'unavailable'\)\)/,
  "skema: status terbatas pada empat nilai jujur");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-moderation-notifications: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-moderation-notifications: OK — moderasi penulis≠moderator + notifikasi bersumber & berstatus jujur terkontrak");
