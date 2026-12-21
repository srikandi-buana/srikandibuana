# V10 — Penilaian Keamanan (Fase 6)

Status: **snapshot jujur** per 30 Nov 2026 (repo `main`@`ca3356b` setelah #293).
Metode: pembacaan kode + skrip verifier + e2e lokal. **Bukan audit penetrasi** —
belum ada pemindaian eksternal/penetration test pihak ketiga (DP global).
Dokumen ini tidak memuat rahasia apa pun (sesuai larangan permanen: jangan
menampilkan secret/password/token/connection string).

## 1. Aset yang dilindungi

| Aset | Posisi | Pengendali utama |
|---|---|---|
| Basis data (Supabase Postgres) | tunggal (keputusan V10 #5) | kredensial server-side saja (dipakai `src/lib/db.ts`, `verify-secret-free`), TLS `sslmode=require` (dilemahkan HANYA untuk e2e lokal via `V9_DATABASE_SSL=disable`) |
| Akun pengguna | `v9.user_accounts` | SSO Google / email+password **scrypt dengan hash pepper** (single door `v9SignIn`, `authenticate.ts`) |
| Sesi & token akses | cookie + `v9.api_tokens` | cookie `httpOnly+SameSite=Lax+secure+path=/`; token opak `sbpa_<prefix>_<32 byte>` — **yang disimpan hanya hash token** (migrasi 0104), token asli tampil SEKALI |
| Ledger migrasi | `v9.schema_migrations` | terbatas superuser (REVOKE v9_app); identitas superuser = DB password (bukan app) |
| Audit | `v9.audit_events` | **INSERT-only** (langkah-25: UPDATE/DELETE ditolak), 100% +7 entri vs baseline |
| Uang (billing) | `v9.billing_*` | guard konsolidasi 2×46 (masih layak + akses dialihkan), sidang bantuan ber-nomor + unique, penolakan rapat sandera; peran via `v9.app_role_assignments` |
| Bukti bayar | `v9.payments` | public INSERT-only + kunci tak-terduga (`verify-paywall-guards`) |

## 2. Kontrol yang SUDAH teruji (dengan bukti)

1. **Satu pintu autentikasi** — `v9SignIn` scrypt+pepper; route tidak membaca cookie mentah (`verify-secret-free`); token API verifikasi via `hashToken` (sha256), rate limit rute auth 30/5 menit (`authenticate.ts:51`).
2. **Pemisahan kewenangan** — audit `kewenangan_pemisahan`: setiap aksi diverifikasi peran (`requireIdentity`), pembuat ≠ verifier pada tahap berbayar (`workplan-approvals`); konflik peran tolak rapat (`approval-separation`).
3. **Paywall** — `verify-paywall-guards`: tamu ditolak 23 rute + createDiterima tolak non-`dibayar`; cashfree 34-metode berhenti di pembayaran.
4. **Media blob** — allowlist MIME+25 MB + nama acak + presign (fase 1 lokal); Cloudinary: batas tipe+ukuran diuji terhadap kontrak (bukan unggah nyata — tanpa kunci).
5. **Sensor/misi** — pembukaan `sensor_alerts` HANYA pada transisi kondisi (berulang tidak digandakan); jalur-tulis: bayar→posting→tagging→bukti (`verify-ledger-payments`).
6. **RLS** — status per 26 Nov 2026: 43 tabel = 125 enabled+policy (final); menyusul #293 menambah tabel baru tanpa RLS (komunitas/pesan legacy — lihat §3.5).
7. **Kerahasiaan** — `verify-secret-free` 48 file runtime bersih dari hardcoded secret; dokumentasi tidak memuat connection string.
8. **Model AI terbatas** — satu pintu `src/lib/llm.ts` membatasi daftar model & kunci (`KUNCI_LLM`).

## 3. Celah TERBUKA (jujur, dengan risiko & rekomendasi)

| # | Celah | Risiko | Rekomendasi | Status |
|---|---|---|---|---|
| 3.1 | Hash pepper belum dirotasi (DP global) | kebocoran basis data + pepper = kredensial | rotasi terjadwal + hash ulang bertahap | DP |
| 3.2 | Offline queue (D5) & kasir offline (D3) belum ada desain penyimpanan terenkripsi | data lokal bocor di perangkat | wajib enkripsi-at-rest perangkat saat diimplementasi | DP |
| 3.3 | Rate limit baru mencakup rute auth; rute tulis API belum dibatasi | brute-force/abuse API terbatas | tambah rate limit per token di middleware | P2 |
| 3.4 | File ekspor studio belum punya retensi | retensi data pribadi | atur retensi + auto-hapus | DP |
| 3.5 | Tabel legacy `komunitas.*`/`pesan.*` tanpa RLS (43 tabel = final untuk v9) | akses fisik DB baca legacy | selesaikan migrasi 0122+ (dual-read berjalan), lalu arsip — jangan aktifkan RLS massal tanpa policy design + uji | berjalan |
| 3.6 | Backup PITR/retensi belum terkonfirmasi (gerbang Fase 7) | pemulihan bencana tak teruji | konfirmasi + uji restore | DP |
| 3.7 | Belum ada audit eksternal/penetration test | bias internal | audit pihak ketiga sebelum produksi penuh | DP |

## 4. Model ancaman ringkas

- **Pengguna tidak sah** → pintu `v9SignIn` + token hash + cookie httpOnly.
- **Pengguna sah melampaui peran** → `requireIdentity` per aksi + `v9.app_role_assignments` + audit `kewenangan_pemisahan`.
- **Manipulasi data transaksi** → audit INSERT-only + immutable signature D6 + verifikasi total.
- **Kebocoran rahasia di repo** → `verify-secret-free` + aturan dokumentasi.

## 5. Kesimpulan

Postur keamanan **memadai untuk operasi internal dengan pengawasan**, dengan
celah terdokumentasi di §3 yang semuanya punya pemilik/rekomendasi. Yang HARUS
sebelum produksi penuh: rotasi pepper (3.1), rate limit API (3.3), konfirmasi
backup (3.6). Yang TIDAK BOLEH diklaim sudah aman: tanpa penetration test (3.7).
