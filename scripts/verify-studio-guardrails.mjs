#!/usr/bin/env node
/**
 * Verify D12 — guardrail studio (kontrak sumber):
 * (a) jejak ekspor: setiap ekspor data/konfigurasi meninggalkan baris audit
 *     (siapa, apa, kapan); (b) tautan berbagi berkas punya batas kedaluwarsa,
 *     kuota unduhan, dan status revoked/exhausted yang ditegakkan saat konsumsi.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const failures = [];
function expect(source, pattern, description) {
  if (!pattern.test(source)) failures.push(`[FAIL] ${description}`);
}

const eksporForm = readFileSync(resolve("src/app/studio/data/ekspor/[formId]/route.ts"), "utf8");
const eksporRiwayat = readFileSync(resolve("src/lib/studio-history.ts"), "utf8");
const shareConsume = readFileSync(resolve("src/app/api/files/share/[token]/route.ts"), "utf8");
const shareManage = readFileSync(resolve("src/app/api/files/[id]/share/route.ts"), "utf8");

expect(eksporForm, /studio\.data\.exported/,
  "ekspor jawaban formulir mencatat audit studio.data.exported");
expect(eksporForm, /INSERT INTO v9\.audit_events/,
  "audit ekspor formulir menulis ke v9.audit_events");
expect(eksporRiwayat, /studio\.config_history\.exported/,
  "ekspor riwayat konfigurasi mencatat audit studio.config_history.exported");
expect(eksporRiwayat, /INSERT INTO v9\.audit_events/,
  "audit ekspor riwayat menulis ke v9.audit_events");

expect(shareConsume, /expires_at > now\(\)/,
  "konsumsi tautan berbagi menolak tautan kedaluwarsa (expires_at > now())");
expect(shareManage, /expired/,
  "manajemen tautan menandai status kedaluwarsa (expired)");
expect(shareManage, /revoked/,
  "tautan berbagi dapat dicabut (revoked)");
expect(shareManage, /exhausted/,
  "kuota unduhan habis ditegakkan (exhausted)");
expect(shareManage, /max_downloads/,
  "tautan berbagi memuat batas unduhan maksimum");

if (failures.length > 0) {
  for (const f of failures) console.error(f);
  console.error(`\nverify-studio-guardrails: ${failures.length} masalah ditemukan`);
  process.exit(1);
}
console.log("verify-studio-guardrails: OK — jejak ekspor + kedaluwarsa/cabut/kuota tautan berbagi terkontrak");
