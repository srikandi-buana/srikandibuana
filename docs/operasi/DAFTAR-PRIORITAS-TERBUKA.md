# Daftar Prioritas Terbuka — Program V10 (register)

> V10 · register resmi item terbuka setelah INTI TUNTAS (2026-12). Diperbarui tiap pass DP.
> Aturan: keputusan produksi = `DECISION PENDING` sampai ada persetujuan eksplisit.

| # | Item | Bidang | Status | Bukti / temuan | Tindakan berikutnya |
|---|---|---|---|---|---|
| 1 | Backup Dashboard / PITR | Data | **BLOCKED** | Butuh paket Pro Supabase | Putuskan paket (budget) → aktifkan → uji restore |
| 2 | Retensi `backup_pra_0122`/`backup_pra_0132` | Data | Kebijakan ditetapkan (90 hari / ≥180 hari) | `DP-PASS-1.md` §3 | Eksekusi penghapusan = **izin terpisah** (paling cepat 2026-03) |
| 3 | Default privileges `public` (anon) | DB | **DECISION PENDING** | `DP-PASS-1.md` §2 — risiko teoritis (public 0 objek) | Opsional: REVOKE default; prioritas rendah |
| 4 | **D12** env Neon vs Supabase | Infra | **Sebagian TUNTAS** — 22 var dihapus 2026-12-23; deploy pasca hijau (dpl_AzLF…) | `DP-PASS-1.md` §1 — **integrasi masih suntik ulang nama var ke deploy** (bukti build.env) | **WAJIB (user): disconnect integrasi di dashboard** untuk Opsi A penuh |
| 5 | Flag `readable-secret` Vercel | Keamanan | Rekomendasi (4 var: VAPID_PRIVATE_KEY, CRON_SECRET, V9_HASH_PEPPER, V9_DATABASE_URL) | `DP-PASS-1.md` §1 eksekusi temuan (a) | Ubah tipe `encrypted`→`sensitive` (izin konfigurasi) |
| 6 | **D1** peran + rate-limit | Keamanan | **TUNTAS** (2026-12-23) — matrix terjabarkan + uji peran (positif+ditolak) + uji rate-limit | `D1_PERMISSION_MATRIX.md` · `test:d1-peran` (15 slot eksak + 31 ditolak) · `test:d1-rate-limit` (6 kelompok, SQL nyata) | Sisa domain D1 lain = DECISION PENDING terpisah (§19 domain) |
| 7 | **D6** ttd digital deterministik | Keamanan | **TUNTAS (repo)** 2026-12-23 — hash kanonik deterministik + peran tanda tangan aktif penuh (valid_from/valid_until) | `test:d6-ttd-deterministik` PASS 7/7 · `document-content-hash.ts` | Sisa: uji asap serah-terima **produksi** (§17.1) = butuh izin tulis data produksi |
| 8 | **D5** offline queue + **D3** offline kasir | Fungsional | **Fondasi TUNTAS (Pass 1)** 2026-12-24 — desain (3 alternatif → A), antrean murni, banner jujur, kontrak 409 idempoten | `D5_D3_OFFLINE_QUEUE.md` · `test:offline-queue` PASS 6/6 | Pass 2: integrasi layar mobile/kasir (repo mobile); tanpa migrasi s/d kini |
| 9 | Staging environment | Proses | **DECISION PENDING** | Butuh sumber daya (project/DB kedua) | Usulkan bila ada budget; alternatif = e2e lokal (sudah ada) |
| 10 | E2e produksi berkelanjutan | Kualitas | **TUNTAS (repo)** 2026-12-24 — rutin GitHub Actions tiap 6 jam (read-only) + smoke diperkuat | `E2E-PRODUKSI-BERKELANJUTAN.md` · `e2e-produksi.yml` · `smoke-produksi --menyeluruh --json` | Jalannya run pertama pasca-merge = bukti eksekusi; Vercel cron (opsi B) = izin terpisah |
| 11 | Mobile-QA (6 item) | Kualitas | **Kerangka siap** 2026-12-24 — checklist sesi nyata bersumber gerbang rilis repo | `MOBILE_QA_CHECKLIST.md` (provenance jujur: dokumen mandat §2.1 tak ada di repo) | Eksekusi = perangkat+akun nyata (user); konfirmasi bila 6 item mandat berbeda |
| 12 | Cloudinary (upload) | Fungsional | **Terbukti TIDAK terisi** — `CLOUDINARY_*` tidak ada di env Vercel (2026-12-23) | Uji perilaku tanpa kunci (fallback kode?) atau isi kunci = keputusan terpisah |
| 13 | Kunci LLM (`AI_*`) | Infra | **Terbukti TIDAK terisi** — `AI_MODEL/BASE_URL/API_KEY` tidak ada di env Vercel | Sama: uji perilaku / isi kunci = keputusan terpisah (AI mode jujur) |
| 14 | Rotasi `V9_HASH_PEPPER` | Keamanan | Tertunda (wajar) | Rotasi = rehash seluruh sandi = proyek terpisah | Bila wajib: rencana migrasi rehash |
| 15 | RLS massal Supabase | Keamanan | Tertunda (aman) | Model aman: nol GRANT anon/authenticated; trigger guard | Tetap butuh policy design + uji sebelum aktifkan |

**Konvensi status:** `Siap dikerjakan` = bisa masuk jalur kerja repo/dokumen dengan "lanjut" ·
`DECISION PENDING` = butuh keputusan/persetujuan eksplisit · `BLOCKED` = butuh sumber daya luar ·
`Tertunda (wajar)` = penundaan sadar.
| 16 | Mandat website publik + produk + editorial + portal mitra/NGO + Partner Workspace | Produk | **Pass 1 TUNTAS (dokumen)** 2026-12-24 — audit bukti + IA + register | `AUDIT_WEBSITE_PUBLIK_MANDAT.md` · `ARSITEKTUR_INFORMASI_PUBLIK.md` · `docs/publik/REGISTER_EKSEKUSI_PUBLIK.md` | Menunggu user: 8 DECISION PENDING (#E1–#E6 + riset pengunjung + identitas visual); 0 modul READY FOR CODING (gate §13) |
| 17 | Mandat Document Center `/app/berkas` (rekonstruksi) | Produk | **Pass 1 TUNTAS (dokumen)** 2026-12-24 — audit bukti + gap A–L + rancangan 9 bagian + register DG1–DG15 | `DOKUMEN_CENTER_AUDIT.md` · `DOKUMEN_CENTER_RANCANGAN.md` · `REGISTER_EKSEKUSI_DOKUMEN.md` | Menunggu user: persetujuan audit+rancangan (§M) + DP #D1–#D8; eksekusi bertahap T1–T8 hanya setelah T0 |
