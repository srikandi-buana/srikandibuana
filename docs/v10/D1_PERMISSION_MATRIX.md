# D1_PERMISSION_MATRIX.md — Matrix Peran & Izin D1 (terjabarkan)

> V10 · Fase 4 · **sumber kebenaran implementasi = `permissionsFor()` di
> [`src/lib/session.ts`](../../src/lib/session.ts)**; dokumen ini = ekspansi tabel
> penuh yang dijanjikan `V10_TECHNICAL_STANDARDS.md` §4 ("ekspansi detail per aksi
> menyusul sebagai tabel penuh"). **Setara dengan kode dijamin oleh uji otomatis
> `npm run test:d1-peran`** (perubahan kode tanpa memperbarui tabel = tes merah).
> Berlaku 2026-12-23.

## 1. Aturan umum

- Grant datang dari `role_assignments` (satu konteks aktif per sesi; `valid_from`/
  `valid_until` + `is_active` diverifikasi server tiap request).
- Wildcard `can()`: `*` = semua; `foo:*` = prefiks `foo:`; `field:read` = semua
  `field:<bidang>:read` (TIDAK `manage`/`activity:write`).
- Scope `self`/`organization`/`unit`/`field:<bidang>` ditegakkan di server
  (Standards §4.3); matrix ini = lapisan izin-nya.
- **Prinsip pemisahan tugas (permanen):** P3 pembuat ≠ penyetuju · P5 Ketua-only
  approve tim · P6 platform admin tanpa data bisnis · super_admin hanya via
  migrasi bootstrap pendiri (tidak ada di `ASSIGNMENT_ROLE_KEYS`).

## 2. Matrix penuh per peran (15 slot; ekuivalen himpunan)

| Peran (`role_key`) | Izin (`permissionsFor`) | Scope |
|---|---|---|
| `super_admin` | `*` | platform |
| `platform_admin` | `cms:publish`, `files:manage`, `files:upload`, `files:read`, `files:share`, `portal:read`, `catalog:read`, `member:self` | platform |
| `organization_admin` | `organization:read`, `organization:tasks:write`, `secretariat:*`, `documents:*`, `files:*`, `cms:publish`, `membership:activate`, `member:self`, `member:community:moderate`, `approval:read`, `field:read`, `finance:read`, `catalog:read`, `portal:read` | organization |
| `chair` (Ketua) | `organization:read`, `organization:tasks:write`, `organization:team:approve`, `secretariat:read`, `documents:read`, `documents:publish`, `finance:read`, `finance:journal:approve`, `finance:accounts:approve`, `finance:budget:approve`, `finance:period:close`, `approval:read`, `field:read`, `files:upload`, `files:read`, `files:share`, `member:self`, `catalog:read`, `portal:read` | organization |
| `secretary` | `secretariat:*`, `documents:*`, `files:*`, `cms:publish`, `approval:read`, `field:read`, `organization:read`, `finance:read`, `membership:activate`, `member:community:moderate` | organization |
| `treasurer` (Bendahara) | `finance:read`, `finance:accounts:write`, `finance:journal:write`, `finance:journal:post`, `finance:budget:write`, `finance:period:write`, `finance:period:close`, `finance:request`, `files:upload`, `files:read`, `files:share`, `approval:read`, `organization:read` | organization |
| `field_coordinator` + bidang | `field:<bidang>:*`, `files:upload`, `files:read`, `files:share`, `approval:submit`, `finance:request` | field |
| `field_coordinator` tanpa bidang | `field:read`, `approval:submit` | organization |
| `field_staff` + bidang | `field:<bidang>:read`, `field:<bidang>:activity:write`, `files:upload`, `files:read`, `files:share` | field |
| `field_staff` tanpa bidang | `field:read` | organization |
| `cashier` | `pos:sell`, `catalog:read`, `files:upload`, `files:read` | unit |
| `member` | `member:self`, `files:upload`, `files:read`, `files:share` | self |
| `government_viewer` | `portal:read`, `documents:read` | portal |
| `ngo_viewer` | `portal:read`, `documents:read` | portal |
| `partner_viewer` | `portal:read`, `documents:read` | portal |
| *(peran tak dikenal)* | *(kosong — semua ditolak)* | — |

## 3. Ditolak eksplisit (31 kasus uji; pokoknya)

| Prinsip | Ditolak |
|---|---|
| P3 maker ≠ approver | `treasurer` × `finance:journal:approve`, `finance:accounts:approve`, `finance:budget:approve` |
| P5 Ketua-only | `organization_admin`/`secretary`/`treasurer` × `organization:team:approve` |
| P6 platform tanpa data bisnis | `platform_admin` × `finance:read`, `secretariat:read`, `membership:activate`, `organization:read`, `pos:sell`, `member:community:moderate` |
| Kewenangan minimum | `member` × `pos:sell`, `finance:read`, `secretariat:read`, `membership:activate`, `cms:publish`; `cashier` × `finance:journal:write`, `pos:sell:refund`, `member:community:moderate` |
| Isolasi scope bidang | `field_coordinator(usaha)` × `field:pertanian:*`; `field_staff(usaha)` × `field:usaha:manage`; keduanya × `finance:journal:approve` |
| Penonton portal | `government_viewer` × `member:self`, `finance:read`; `ngo_viewer` × `organization:tasks:write`; `partner_viewer` × `secretariat:read` |

## 4. Delegasi (`DELEGATABLE_POWERS`, `src/lib/governance.ts`)

`organization:team:approve`, `finance:journal:approve`, `finance:accounts:approve`,
`finance:budget:approve` — semuanya dimiliki Ketua (pemberi delegasi), tercatat,
beralasan, berbatas waktu (Blueprint 7.4). Uji: delegasi ⊆ Ketua.

## 5. Rate-limit login (`v9.login_rate_limits`) — batas teruji

| Parameter | Nilai | Bukti uji (`npm run test:d1-rate-limit`) |
|---|---|---|
| Jendela hitungan | 15 menit | reset ke 1 setelah jendela lewat |
| Ambang kunci | 8 kegagalan | ke-8 mengisi `locked_until` |
| Lama kunci | 15 menit | `locked_until ≈ now()+15m` |
| Saat terkunci | tolak "15 menit" bahkan dengan kredensial benar; hitungan tidak bertambah | ✓ |
| Sukses | baris penghitung DIHAPUS (reset) | ✓ |
| Isolasi | kunci per (email HMAC + IP HMAC) — tidak menular | ✓ |
| Penyimpanan sesi | token acak base64url; hanya SHA-256-nya tersimpan | ✓ |

Pesan kegagalan netral ("belum tepat") tanpa membocorkan keberadaan akun (UX §8).

## 6. Pemeliharaan

Izin baru wajib (Standards §4.2): (a) masuk tabel §2; (b) uji positif + ditolak di
`scripts/test-d1-peran.mjs`; (c) disebut di PR. Rate-limit = RETAIN (D1 §0 — jangan
dilonggarkan).
