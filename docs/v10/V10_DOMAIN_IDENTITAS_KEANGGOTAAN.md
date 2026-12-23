# V10_DOMAIN_IDENTITAS_KEANGGOTAAN.md — Domain D1: Identitas & Keanggotaan

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D1 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#1 dari 12 domain** — risiko keamanan & jangkauan UX tertinggi (semua peran melewati domain ini; auth = larangan ganti). Antrian: D1 → D3 → D5 → D4 → D6 → D8 → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-001/002 (auth & otorisasi) · UX §2.2 (dua jalur) · Foundations §1 (source of truth) · Standards (aturan wajib) · bukti Fase 0.

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| Auth kustom V9 (login, sesi, reset, verifikasi email) | **RETAIN** | ADR-001; larangan ganti tanpa migration plan; audit keamanan menyusul Fase 6 |
| Registrasi komunitas `/daftar` (jalur terbuka) | **RETAIN** | Aturan mutlak: tanpa pengesahan pemerintah; berfungsi |
| Gabung keanggotaan formal (`/gabung`, `registration_pathways`) | **RETAIN + REFACTOR** | UX §2.2: pemisahan dua jalur wajib eksplisit di UI; progress + alasan penolakan |
| Onboarding mandiri organisasi (`organization_applications`, langkah 53) | **RETAIN** | Baru; provision atomik + multi-tenant fix teruji 5/5 |
| Profil orang (`people`, `person_*`, CV) | **RETAIN** | V9.2: output `/app/profil`, input `/app/pengaturan` |
| Keanggotaan (`memberships`, `member_number`, minat) | **RETAIN** | Model data benar (identitas ≠ keanggotaan, mandat §3.3) |
| Peran & delegasi (`role_assignments`, `management_assignments`, `approval_delegations`) | **RETAIN + REFACTOR** | Matrix permission dijabarkan (Standards §4); uji peran otomatis |
| Rekrutmen (`member_recruitment_*`, `member_portal_invitations`) | **RETAIN** | Berfungsi; notifikasi bersumber |
| Rate-limit login (`login_rate_limits`) | **RETAIN** | Keamanan; jangan dilonggarkan |
| Kompatibilitas legacy auth (0020/0021) | **INVESTIGATE → DEPRECATE** | Jangan hapus sebelum dibuktikan tak terpakai (aturan §18.8); target pensiun bertahap |
| Mobile (login/register/onboarding/profile/admin-users) | **RETAIN + REFACTOR** | Parity dengan spesifikasi UX; Fase 5 |

---

## 1. Scope & goal
- **Scope:** pembuatan identitas (orang → akun), autentikasi, keanggotaan (komunitas & formal), peran/izin, profil, rekrutmen, onboarding organisasi baru.
- **Goal:** siapa pun dapat bergabung lewat jalur yang benar dan cepat; pengurus memegang kendali penuh atas peran; tidak ada jalan pintas keamanan; setiap keputusan keanggotaan tercatat.

## 2. Actor & permission
| Actor | Izin inti (contoh) | Scope |
|---|---|---|
| Tamu | daftar komunitas, ajukan organisasi, reset sandi, verifikasi token | publik |
| Anggota | `self:profile:write`, `self:preferences`, lihat direktori sesuai aturan privasi | `self` |
| Pengurus (chair/secretary/org_admin) | keanggotaan: setujui/tolak, `member:*:manage`, rekrutmen | `organization` |
| Super/platform admin | provision organisasi (`organization_application.*`), `portal_grants` | `platform` |
Delegasi (`approval_delegations`) menambah hak sementara + tercatat. Pendaftar ≠ penyetuju (Standards §4.4).

## 3. Data (sumber kanonik: Foundations §1)
`people` (orang) · `person_profiles/educations/experiences/skills/interests` (CV) · `user_accounts` (akun, hash scrypt + pepper) · `sessions` · `password_reset_tokens` (hash) · `login_rate_limits` · `memberships` (+`member_number`) · `membership_interests` · `role_assignments` · `member_portal_invitations` · `member_recruitment_cards/updates` · `organization_applications` (hash sandi hanya saat `menunggu`) · `organizations`/`organization_units` (provision) · `audit_events`/`outbox_events` (infra).
**Aturan:** identitas ≠ akun ≠ keanggotaan; email wajib terverifikasi untuk akun aktif; token/OTP simpan hash; **tanpa DELETE** (status + alasan); semua query ber-`organization_id`.

## 4. Workflow (target = yang berjalan; perubahan = REFACTOR bertahap)
1. **Komunitas:** `/daftar` → data diri + honeypot + persetujuan → verifikasi email (`/verifikasi-email/[token]`) → akun aktif sebagai anggota komunitas. **Tanpa pengesahan pemerintah.**
2. **Formal:** `/gabung` → pilih `registration_pathways` → dokumen persyaratan → review pengurus → (bila berlaku) validasi eksternal → keanggotaan + `member_number`. Penolakan wajib beralasan; status terlacak (UX §2.2).
3. **Aktivasi akun:** `/aktivasi-anggota/[token]` — token kedaluwarsa → alur terbit ulang, bukan jalan buntu.
4. **Reset sandi:** `/lupa-sandi` → token → `/reset-sandi/[token]` → sesi lama digugurkan.
5. **Onboarding organisasi:** `/organisasi-baru` → `ORG-TAHUN-NOMOR` → review super admin di Studio → provision **satu pernyataan CTE atomik** (org + orang + akun + `organization_admin` + 7 unit + 4 registri bidang + langganan Dasar + audit) — uji `test-onboarding-organisasi` 5/5.
6. **Peran:** `management_assignments` + `role_assignments` (scope org/unit/self/field) + `portal_grants`; setiap perubahan = audit sebelum-sesudah.

## 5. UI & navigasi
Publik: `/daftar`, `/gabung`, `/aktivasi-anggota/[token]`, `/verifikasi-email/[token]`, `/lupa-sandi`, `/reset-sandi/[token]`, `/organisasi-baru`, `/gabung` (pathway). Privat: `/app/profil` (output) · `/app/pengaturan` (input) · direktori anggota · admin: keanggotaan/rekrutmen (`/app/pengurus/*`). Studio: `/studio/pengajuan-organisasi`. **REFACTOR:** label dua jalur (komunitas vs formal) eksplisit; progress indicator per jalur (UX §2.2).

## 6. API & kontrak yang dilindungi
`/api/mobile/session`, `/api/mobile/register`, `/api/mobile/account/password`, `/api/mobile/profile(+cv/media)`, `/api/mobile/admin/users`, `/api/mobile/admin/status` — kontrak mundur (Foundations §2). Deep link token verifikasi tidak berubah bentuk. Halaman web memakai server actions (`auth.ts`, `register-account.ts`, `gabung-registration.ts`, `membership*.ts`, `member-*.ts`, `registration-pathways.ts`, `onboarding-organisasi.ts`, `account-settings.ts`, `management-assignments.ts`, `portal-grants.ts`, `register-account.ts`).

## 7. Mobile
Layar: `login`, `register`, `onboarding`, `profile(+edit/cv)`, `admin-users`, `settings-*`. Aturan: setiap alur web punya padanan atau alasan jujur (Standards §9). **REFACTOR Fase 5:** state offline untuk profil (draft), sinkronisasi preferensi.

## 8. State model & validation
Wajib 12 state (UX §7) untuk: login (error kredensial ≠ error jaringan), daftar (conflict email terpakai), token (kedaluwarsa/salah), form formal (partial data unggahan). Validasi: email unik, kata sandi ≥12 karakter (pola langkah 53), dokumen persyaratan per pathway; server otoritatif.

## 9. Error handling
Pesan manusia tanpa membocorkan keberadaan akun (login: pesan netral); rate limit → `429` jujur + waktu tunggu; token salah → aksi terbit ulang; `permission denied` menjelaskan jalur minta akses (§7.9 UX).

## 10. Audit & analytics
`audit_events` (`occurred_at`, aktor, sebelum-sesudah) untuk: login sukses/gagal mencurigakan, perubahan peran, keputusan keanggotaan, provision organisasi. Analytics: angka keanggotaan = query per periode (aturan #2 UX); tanpa angka statis di dashboard.

## 11. Notification
Aktivasi akun (email), status pengajuan (diterima/ditolak + alasan), undangan portal (`member_portal_invitations` + delivery email 0047), keputusan organisasi. **Setiap notifikasi punya sumber kejadian + tautan deep-link.**

## 12. Integration
Email SMTP (aktivasi/reset/undangan) · Vercel env: `MEMBER_ACTIVATION_ORIGIN`, `DOCUMENT_VERIFICATION_ORIGIN` (origin token) · legacy auth 0020/0021 (INVESTIGATE) · langganan (provision organisasi memicu `setLangganan` Dasar).

## 13. Migration & data historis
Tidak ada migrasi baru untuk D1 di fase ini. Saat Fase 6: audit pemakaian tabel legacy auth sebelum usulan DEPRECATE. Perubahan struktur identitas = proposal terpisah + persetujuan (aturan §18.4). Migrasi berikutnya bebas = **0122**.

## 14. Testing (yang ada + yang wajib)
Ada: `test-auth-session`, `test-auto-membership`, `test-journey-member`, `test-onboarding-organisasi` (5/5), `test-fresh-install` (identitas inti). **Wajib ditambah (Fase 4/6):** uji peran otomatis per izin (Standards §4.2), uji dua jalur (komunitas vs formal), uji token kedaluwarsa, uji rate-limit. ✅ (2026-11-29) `verify-identity-guards` (`test:identity-guards`): dua jalur (komunitas vs formal), token kedaluwarsa + hash, kata sandi ≥12. ✅ (2026-12-23) **`test:d1-peran`** (matrix eksak 15 slot + 31 ditolak + wildcard + kontrak super_admin/delegasi) & **`test:d1-rate-limit`** (jendela 15 menit, ambang 8, kunci, reset saat sukses, hash token, isolasi — SQL nyata lawan PGlite) + dokumen `D1_PERMISSION_MATRIX.md` → **sisa jujur §14 TUNTAS.**

## 15. Rollout & release
Perubahan D1 = kontrak sensitif → rilis kecil, urutan migrasi→deploy→smoke (ADR-004), parity tool hijau. Pengujian manual: 1 akun per peran sebelum merge besar.

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Temuan audit keamanan sesi/token (Fase 6) | tinggi | backlog P0 keamanan saat ditemukan |
| Salah jalur (komunitas vs formal) membingungkan calon anggota | sedang | REFACTOR UI dua jalur (UX §2.2) |
| Token aktivasi kedaluwarsa = jalan buntu | sedang | alur terbit ulang (§4.3) |
| Legacy auth 0020/0021 menyimpan pintu lama | sedang | INVESTIGATE pemakaian → DEPRECATE bertahap |

## 17. Acceptance criteria (D1 "selesai")
1. Dua jalur tampil eksplisit + teruji (web + mobile menilai).
2. Permission matrix D1 terjabarkan + uji peran hijau (positif + ditolak).
3. Seluruh token punya perilaku kedaluwarsa/salah yang teruji.
4. Audit terbukti terisi untuk 6 kejadian kunci (login, verifikasi, perubahan peran, keputusan keanggotaan, provision, penolakan).
5. Tidak ada regresi tes domain; parity tool hijau.

## 18. Rollback plan
Perubahan UI/aksi = revert PR (kompatibel mundur). Perubahan data = tanpa DELETE sehingga rollback = catatan koreksi, bukan penghapusan. Kontrak API tidak berubah tanpa versi → rollback aman.

## 19. DECISION PENDING (domain)
1. Rotasi pepper `V9_HASH_PEPPER` (desain rehash massal) — ADR-001.
2. Nasib legacy auth 0020/0021 (butuh bukti pemakaian login lama).
3. Kebijakan privasi direktori anggota (siapa melihat apa) — butuh keputusan organisasi.

## 20. Dokumen terkait
ADR-001/002/005 · UX §2.2/§3/§4 (T1–T3) · Foundations §1/§2/§7 · Standards §4 · dokumen domain lain: D2 (organisasi), D8 (komunitas — penerima migrasi chat), D3 (iuran finansial anggota).
