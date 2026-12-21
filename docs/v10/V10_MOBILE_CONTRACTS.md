# V10_MOBILE_CONTRACTS.md — Kontrak API Mobile (Golden Contract)

**Fase:** 5 — `V10_MOBILE_*` (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Status dokumen:** AKTIF · **Basis:** ADR-001 (auth V9 TETAP) · ADR-008 (migrasi legacy) · Domain D8 · `apps/mobile` (Gelombang K)
**Gerbang uji:** `npm run test:mobile-golden-contract` (regresi golden, baseline `scripts/golden/mobile-api-contract.json`) + `npm run test:mobile-migration-map` (paritas peta migrasi).

---

## 0. Ringkasan keputusan

| Keputusan | Isi | Alasan |
|---|---|---|
| Status kontrak | **GOLDEN — identik pra/selama migrasi ADR-008** | Aplikasi mobile (rilis toko) tidak dapat diperbarui serentak; respons berubah = pengguna terdampak |
| Perubahan kontrak | Hanya dengan **niat eksplisit + review**: perbarui `scripts/golden/mobile-api-contract.json` pada commit yang sama | Snapshot tak sengaja = kegagalan uji |
| Amplop respons | `{ ok: false, pesan }` + `no-store` untuk kegagalan; `{ ok: true, ... }` untuk keberhasilan; `paywall: true` bila terkunci langganan | Konsisten lintas 45 rute; pesan berbahasa Indonesia, jujur |
| Autentikasi | Bearer token perangkat **opak sekali-tampil** (POST `/api/mobile/session`) — hash disimpan, bukan token mentah | ADR-001; pola sama dengan sesi web |
| Semantik status | 200/201 sukses · 400 isian · 401 tanpa/salah sesi · 403 izin · 404 tidak ada · 409 konflik (sudah ada/sudah diproses) · 415 bukan JSON · 429 batas laju/harian · 503 layanan turun (jujur, bukan 200 palsu) | Kontrak yang sama di seluruh rute |

## 1. Prinsip

1. **Kontrak adalah produk.** Bentuk JSON, nama kunci, dan kode status adalah bagian dari produk mobile — bukan detail implementasi.
2. **Identik selama migrasi.** ADR-008 memindahkan `komunitas.*`/`pesan.*` ke `v9` — sumber data boleh berubah, **respons mobile tidak**. Golden test adalah penjaganya.
3. **Tidak ada angka/kunci dekoratif.** Setiap kunci respons punya sumber; kunci baru = perubahan kontrak (review).
4. **Kegagalan selalu jujur.** Tidak pernah `{ok:true}` atas kegagalan; tidak pernah menyembunyikan 4xx/5xx di balik 200.

## 2. Model autentikasi

| Aspek | Kontrak |
|---|---|
| Daftar | `POST /api/mobile/register` (publik; JSON `{name,email,phone?,interest,note?,password,passwordConfirmation,acceptTerms}`) → 201 |
| Masuk | `POST /api/mobile/session` `{email,password}` → `{ok:true, token}` — token **sekali tampil** (hanya hash yang disimpan) |
| Pakai | `Authorization: Bearer <token>` pada semua rute ber-`auth: bearer` |
| Identitas | `GET /api/mobile/session` → identitas hasil resolusi server (bukan klaim klien) |
| Tamat | Sesi kedaluwarsa → **401** dengan pesan jujur; token salah/lenyap → 401, tidak pernah 500 |

## 3. Amplop respons (kontrak)

```
Sukses : { "ok": true, ...muatan }                     + Cache-Control: no-store
Gagal  : { "ok": false, "pesan": "<kalimat jujur>" }   + status HTTP semantik
Paywall: { "ok": false, "pesan": "...", "paywall": true }
```

Pengecualian yang sah tercatat di golden (mis. aliran unduhan berkas = `Response` non-JSON).

## 4. Inventaris rute (45) — tercatat di golden

| Kelompok | Rute | Sumber data |
|---|---|---|
| Sesi & akun | `register`, `session`, `account/password`, `profile(+cv,media)` | v9 |
| Beranda & materi | `home`, `materials` | v9 |
| Tugas | `tasks`, `tasks/:id(+comments,attachments)` | v9 |
| Absensi & pelatihan | `checkins`, `trainings/(enroll,cancel,attendance)` | v9 |
| Iuran & persetujuan | `contributions`, `approvals(+decision)` | v9 |
| Sekretariat | `secretariat/(documents,letters,meetings)+:id/*` | v9 |
| Komunitas & forum | `community(+follow)`, `member/follow`, `forum/*` | **legacy `komunitas.*`** (ADR-008) |
| Notifikasi & push | `notifications`, `push-token` | v9 + `pesan.langganan_push` (legacy) |
| Produk & admin | `products`, `admin/(users,audit)` | v9 |

Detail per rute (method, auth, dinamis) = **`scripts/golden/mobile-api-contract.json`** — sumber kebenaran mesin.

## 5. Aturan perubahan kontrak

1. Perubahan **disengaja**: perbarui golden + dokumen ini pada **commit yang sama**, dengan alasan di deskripsi PR; lakukan review (aturan #15).
2. Perubahan **tak sengaja** (regresi) = `test:mobile-golden-contract` gagal — perbaiki kodenya, jangan golden-nya.
3. Penambahan rute baru = entri golden baru (uji memaksa hal ini).
4. Selama migrasi ADR-008: rute yang memakai sumber legacy **wajib** lulus golden **sebelum dan sesudah** pemindahan sumber (lihat `V10_MOBILE_MIGRATION.md` §5).

## 6. Testing (ada + wajib)

Ada: `test-mobile-member` (5/5), `test-mobile-admin` (5/5), `test-mobile-push-biometrik-luring` (5/5), `test-mobile-secretariat-*`, `test-mobile-task-db-integration`, `test:e2e-http` (9 pemeriksaan stack lokal). ✅ **`test:mobile-golden-contract`** (45 rute identik golden + amplop no-store) + ✅ **`test:mobile-migration-map`** (28/28 tabel legacy terpetakan, kolom kunci cocok DDL).

**Wajib saat migrasi 0122+ dimulai:** uji dual-read runtime (data sama antara baca lama dan baca baru per endpoint) — belum ada karena lapisan kompatibilitas belum diterapkan (lihat `V10_MOBILE_MIGRATION.md` §4).

## 7. Sisa jujur

- Uji dual-read runtime **menunggu lapisan kompatibilitas** (0122+) — bukan uji yang hilang, melainkan belum ada yang diuji.
- Kontrak pesan/chat (`messages/*` di aplikasi lama) belum semua punya padanan endpoint mobile V10 — inventaris endpoint berjalan mengikuti kebutuhan rilis.
- Golden merekam **struktur** (path/method/auth), bukan skema JSON per kunci muatan — penguatan per-kunci menyusul bila regresi nyata menuntutnya (proporsional, jangan over-engineer).
