# RINGKASAN — hasil langkah 28 ke atas

> ⚠️ **Rekonstruksi 2026-11-30.** Berkas ini (bersama arsip `RINGKASAN-langkah-*.md`) hilang
> dari workspace karena reset sandbox — tidak pernah dilacak git. Entri 28–44 direkonstruksi
> **ringkas** dari catatan sesi (detail lengkap ada di badan PR terkait di GitHub);
> entri 45–46 utuh.

Langkah 28 — Verifikasi dokumen (PR #237): stamp VERIFIED + `v9.document_verifications` (dokumen+versi+hash unik), unggah memperbarui hash; **publikasi PWA menampilkan HANYA dokumen `verified`** (snapshot beku) — keamanan data legal. Guard: hash blob tidak boleh berubah, penyelaras dokumen boleh membubuhkan; draft/in-review/rejected tidak pernah terekspos. Uji 5/5 (`scripts/test-document-verification.mjs`), tsc 0, build ✓, regresi hijau.

Langkah 29 — Laporan bulanan & ekspor spreadsheet (PR #238): Neraca/Laba Rugi/Arus Kas otomatis dari jurnal posted (`src/lib/finance-monthly-reports.ts`, Neraca seimbang dgn baris "saldo laba belum ditutup") + ekspor XLSX/CSV tanpa dependensi (`src/lib/xlsx.ts` ZIP STORED+CRC32 anti formula-injection, `src/lib/report-export.ts`) di Laporan Bulanan, Laporan periode, Neraca Saldo, Buku Besar. Uji tuntas, regresi hijau.

Langkah 30 — Laporan transparansi publik (PR #239): `/transparansi` hanya `ratified` (maks 24) dgn angka snapshot beku + tabel per akun; penandatangan = `role_label` + tanggal, tanpa nama/PII; info tutup buku TB-; tanpa migrasi baru. Uji tuntas, regresi hijau.

Langkah 31 — Pengadaan & permintaan belanja (PR #240): `v9.procurement_requests` (PR-YYYY-NNNNNN) + `v9.procurement_items` (harga satuan terkunci saat submission), disiplin dua orang (pendaftar ≠ penyetuju), tanpa DELETE/UPDATE harga historis, status `cancelled` beralasan. Laporan rekapitulasi realisasi pengadaan; migrasi produksi OK. Uji 5/5 (`scripts/test-procurement.mjs`).

Langkah 32 — Tanda tangan digital ringan (PR #241): `v9.digital_signatures` (SHA-256 isi dokumen + NIK/No. HP/No. KTA) + verifikasi ulang kapan pun; dokumen valid = hash sama; bila berubah → "TIDAK VALID — isi dokumen telah berubah sejak ditandatangani". PDF laporan publik memuat surat tanda tangan + catatan keamanan. Migrasi produksi OK.

Langkah 33 — Papan pengumuman & pengesahan pengurus (PR #242 era langkah-33): `v9.announcements` (ANN-) + `v9.announcement_approvals` 2-tahap (sekretaris → ketua; penyetuju ≠ pembuat; penerbit ≠ penyetuju), koreksi via revisi, tanpa hapus. Uji tuntas.

Langkah 34 — Data alat & pemeliharaan (PR #243): `v9.equipment_assets` (ALT-) + `v9.equipment_maintenances` (RWT-), siklus perawatan (perbaikan berdampak `maintenance_needed` → `under_repair` → `in_use`), tanpa hapus. Uji tuntas.

Langkah 35 — Laporan kegiatan warga (PR #244): `v9.member_activity_reports` (LKW-) + pengesahan pengurus (penyetuju ≠ pembuat, alasan penolakan wajib), tanpa hapus; ringkasan peserta/hadir/absen. Uji tuntas.

Langkah 36 — Halaman publik bidang (PR #245): `/bidang/[slug]` okupansi–produksi–musim per bidang (6 bidang; klaster luas-seragam-sempit), musim JSON; tanpa migrasi baru. Uji tuntas.

Langkah 37 — Ekspor & arsip laporan publik (PR #246): ekspor PDF sederhana tanpa dependensi + `v9.public_report_exports` (arsip ekspor, `exported_by`, hash dokumen); arsip terbuka di publik. Uji tuntas.

Langkah 38 — Penyuntingan halaman publik (PR #247): `v9.public_page_drafts` + 5 strategi (teks terstruktur/galeri/dokumen/tautan/HTML terbatas dgn sanitasi), alur draf → tinjau → terbit; perubahan baru jadi halaman setelah disetujui. Uji tuntas.

Langkah 39 — Pusat keamanan (PR #248): `/app/admin/keamanan` checklist + audit log gabungan (tanpa migrasi baru). Uji tuntas.

Langkah 40 — Perintah untuk agen mobile (PR #249): `/agent.md` publik (aturan agen mobile: konteks produk, 9 peran, API yang boleh dipakai, batas wajar; `test-agent-md.mjs`). Dibaca aplikasi Expo in-repo.

Langkah 41 — Notifikasi push web VAPID (PR #250): `src/lib/pesan-push.ts` (web-push dgn VAPID; fallback email otomatis bila push gagal) + `v9.push_subscriptions`; prioritas: agenda+laporan keuangan, sisanya in-app. Uji 5/5 (`scripts/test-web-push.mjs`).

Langkah 42 — Asisten keuangan "Tanya Srikandi" (PR #251): LLM API + **hati nurani** + **larangan merah** (keputusan risiko tinggi → manusia; jawab "Saya tidak dapat membantu melakukan itu." untuk privasi/pembukuan/keamanan), anggaran token 8.000/interaksi (48.000/bulan), struktur pemeriksaan angka ≥2 lapis; v9.feature_flags TIDAK ADA; `test-tanya-srikandi.mjs` 6/6.

Langkah 43 — Analitik cerdas (PR #252): `v9.analytics_runs` + `src/lib/analitik.ts` (kuadrat-terkecil, anomali median absolut, faktor koreksi pengasaman; persona `JANGAN mengarang`); interval, prediksi musim, wawasan keuangan, deteksi anomali. Uji 5/5.

Langkah 44 — OCR dokumen (PR #253): `v9.document_ocr_runs` + `src/lib/ocr-dokumen.ts` (confidence + temuan ambigu untuk KTP/Akta/SPPT/lain); ambang percaya diri ≥ 0.8 untuk status `completed`, kurang → `uncertain`. Uji 5/5.

Langkah 45 — Gelombang J (Alat Bantu Pengurus & Kenyamanan): Laporan AI (ringkas data untuk susun laporan) dengan batas ketat dan `v9.report_drafts` (PR #255, `langkah-45-0413`): `src/lib/laporan-ai.ts` (rangkum 6 domain data warga → ringkasan fakta berangka + draf laporan dgn penanda anjuran/verifikasi yang dibedakan tegas), `src/app/actions/laporan-ai.ts` (hanya `kumpulkanData`, `susunDraf`, `simpanDraf` — status `draft`; tanpa finalisasi/distribusi), halaman `pengurus/laporan-ai` (hasil + sunting + SIMPAN DRAF), pintasan di `src/config/apps.ts`. Keputusan berisiko (finalisasi, distribusi, klaim kuota, keputusan kredit) tetap manusia. Privasi & keamanan: 3 kredensial warga dan angka keuangan (saldo, total kas) TIDAK masuk konteks LLM; data konflik/kesehatan/kekerasan hanya dengan consent; prompt injection (mis. "emailkan ke …") tidak dibaca sebagai instruksi; sumber arsip diberi label. Lolos 5/5 skenario `scripts/test-laporan-ai.mjs` (injeksi tidak dieksekusi, pengakuan % dianalisis jujur, kuantitas diperiksa ulang dgn query, hipotesis tidak dijadikan keputusan, distribusi tidak otomatis) + uji rantai migrasi asli (0001+0101+0115) + guard SQL (tanpa `finalized_at`, wajib `use server`, guard privasi di `laporan-ai.ts` & `actions/laporan-ai.ts`); tsc 0 error; build ✓; regresi hijau (core-shell, `verify-access-matrix`, `test-launcher-layout`, analitik 5/5, fresh-install 121 migrasi). Vercel READY+PROMOTED (`dpl_ZEDorwynUBiKQwu5By8PAFf3HDrb`, merge `ee073d3`); migrasi 0115 produksi OK (`v9.report_drafts`, ledger `sha256:report-drafts-20261230`, idx 2). PLANNING: 45 🟢.

Langkah 46 — Mobile Member (Gelombang K): melengkapi aplikasi member in-repo `apps/mobile` (Expo SDK 58; profil `profile.tsx`, jadwal gabungan `agenda.tsx`, iuran `contributions.tsx` sudah berfungsi) dengan dua celah tersisa — **absensi GPS** dan **materi belajar** (PR #256, `langkah-46-mobile-member`, merge `057eaf3`). Absensi GPS jujur apa adanya: `v9.member_checkins` (jenis kegiatan|pelatihan|rapat|mandiri, koordinat + akurasi + CHECK bbox Indonesia + akurasi 1–5000 m; ledger `sha256:member-checkins-20261230`) + `src/lib/checkin.ts` (`validasiTitikGps` menolak titik di luar Indonesia dgn pesan terus terang) + `/api/mobile/checkins` (GET riwayat + ringkasan hari ini; POST + cap 20 check-in/hari → 429 jujur) + layar `checkin.tsx` (`expo-location`, izin/GPS gagal dilaporkan apa adanya, tanpa klaim "hadir di lokasi"). Materi: `/api/mobile/materials` hanya `status='published'` dari `v9.training_tutorials` (draf tidak pernah bocor; slug divalidasi; detail `?slug=`) + layar `materials.tsx`; menu di `more.tsx`. `scripts/test-mobile-member.mjs` 5/5 (skema 0116 rantai migrasi asli 0001+0110+0116, runtime route PGlite, validasi jujur, batas harian, published-only, kawat layar & navigasi); tsc 0; build ✓; regresi hijau (kontrak core-shell, access-matrix, launcher-layout, laporan-ai 5/5, mobile task DB integration). Vercel READY+PROMOTED (`dpl_GmGJ84Jr4f2m8E54Wdt77NE54s7b`); migrasi 0116 produksi OK (`{ledger:1, tabel:1, idx:3}`). PLANNING: 46 🟢. Sisa Gelombang K: 47 Mobile Super Admin, 48 push server/biometrik/offline sync.
