# V10_DOMAIN_KOMUNITAS_KOMUNIKASI.md — Domain D8: Komunitas & Komunikasi

**Fase:** 4 — Selective Rebuild per Domain (Master Execution Prompt V10.0) · **Tanggal:** 30 November 2026
**Domain:** D8 (peta domain: [`V10_ARCHITECTURE_DECISION_RECORD.md`](./V10_ARCHITECTURE_DECISION_RECORD.md) §1) · **Status dokumen:** AKTIF
**Prioritas:** **#6 dari 12 domain** — **penerima MIGRATE ADR-008** (schema legacy `komunitas.*`/`pesan.*` masih dipakai ratusan titik kode; paling berisiko secara regresi). Antrian: D1 ✅ → D3 ✅ → D5 ✅ → D4 ✅ → D6 ✅ → **D8** → D7 → D2 → D9 → D10 → D11 → D12.
**Basis:** ADR-008 (MIGRATE bertahap, tanpa drop) · UX §2.3/§3/§4 (T9) · Foundations §1 · bukti Fase 0 (14+14 tabel legacy terpakai aktif).

---

## 0. Ringkasan keputusan (status per komponen)

| Komponen | Status | Alasan ringkas |
|---|---|---|
| **Forum legacy** (`komunitas.topik/balasan/suka/kategori/anggota_komunitas`) | **MIGRATE** (ADR-008) | Ratusan referensi kode; target tabel `v9` + lapisan kompatibilitas; **tanpa drop** |
| Sosial legacy (`komunitas.ikuti_pengguna/ikuti_kategori`, kabar+attachments) | **MIGRATE** | Ikut ADR-008 |
| **Chat legacy** (`pesan.pesan/peserta/percakapan`, grup bidang 0108) | **MIGRATE** | Kontrak mobile `messages/*` harus dipertahankan |
| **Web-push legacy** (`pesan.langganan_push`) | **MIGRATE** (bersama chat) | VAPID tetap; tabel pindah ke `v9` |
| Forum v9 (`member_community_topics/replies/reports`, moderasi 0030/0064/0076) | **RETAIN + CONSOLIDATE** | Hasil unifikasi 0069; jadi target migrasi ADR-008 |
| Appreciation & sosial v9 (`member_community_appreciations`, `user_follow`, `riwayat_sosial`, profil status/privasi 0083) | **RETAIN** | Model v9 |
| Notifikasi (`notification_deliveries` 0111, `task_notification_reads` 0044) | **RETAIN + REFACTOR** | Delivery log = sumber kejadian; aturan #3 UX |
| Email outbox & preferensi (`activity_email_outbox`, `activity_email_preferences` 0048/0049) | **RETAIN + REFACTOR** | Event-sourcing: email = turunan kejadian |
| Pesan bidang (`pesan-bidang` grup per bidang) | **RETAIN** (kontrak) | Struktur grup ikut migrasi chat |
| Tanya Srikandi chat (`tanya_*`) | lihat **D11** | Bukan komunikasi antar-manusia |

---

## 1. Scope & goal
- **Scope:** forum komunitas, kabar/umpan sosial, chat/pesan (perorangan, grup bidang), web-push, notifikasi in-app & email transaksional.
- **Goal:** percakapan anggota berjalan andal dengan moderasi yang adil; setiap notifikasi berasal dari kejadian nyata; migrasi ke skema `v9` tanpa kehilangan data/regresi.

## 2. Actor & permission
| Actor | Izin inti | Scope |
|---|---|---|
| Anggota | tulis topik/balasan, suka, ikuti, kirim pesan | `self` + keanggotaan komunitas |
| Moderator komunitas | moderasi konten/laporan (0030/0076 — **moderator tidak boleh meng-override laporan atas kontennya sendiri**) | `organization` |
| Pengurus | pengumuman/agenda (0068), moderasi berat | `organization` |
| Field coordinator | grup bidangnya | `field:<bidang>` |
**Pemisahan tugas:** pelapor ≠ moderator atas kasusnya; pembuat konten ≠ penghapus (alasan wajib).

## 3. Data (legacy 28 tabel + v9)
**Legacy (target MIGRATE):** `komunitas.*` (14: `topik`, `balasan`, `suka`, `kategori`, `anggota_komunitas`, `ikuti_pengguna`, `ikuti_kategori`, kabar + lampiran, minat, …) + `pesan.*` (14: `pesan`, `peserta`, `percakapan`, `langganan_push`, grup, …).
**v9 (kanonik):** `member_community_topics/replies/reports`, `member_community_appreciations`, `community_interests`, `stakeholder_interests`, `user_follow`, `riwayat_sosial`, profil status/privasi, `notification_deliveries`, `task_notification_reads`, `activity_email_outbox`, `activity_email_preferences`.
**Aturan:** data historis chat/forum = arsip abadi (tanpa DELETE); retensi = DECISION PENDING (UX §9.6); semua query ber-`organization_id`.

## 4. Workflow
1. **Forum:** buat topik (moderasi bertahap 0064) → balasan → suka/ikuti → laporan (moderasi terpisah 0030) → keputusan moderator (alasan + audit).
2. **Kabar/umpan:** terbit kabar (+lampiran) → interaksi sosial (0074) → riwayat (`riwayat_sosial`).
3. **Chat:** percakapan perorangan/grup bidang → pesan → notifikasi push (web `langganan_push` / mobile `mobile_push_tokens`) → riwayat.
4. **Notifikasi:** kejadian (tugas, persetujuan, sensor, klaim, …) → `notification_deliveries` (status kirim) → in-app + email/push preferensi pengguna.
5. **Email transaksional:** outbox (`activity_email_outbox`) → kirim (SMTP) → kontrol pengguna (`activity_email_preferences`) — cron `activity-email` harian.

## 5. UI & navigasi
`/forum` (+`/forum/topik/[id]`, `/forum/laporan`, `/forum/tulis`) · `/komunitas` (+kelola) · `/app/pesan` · mobile `community*` (forum/new/reports), `messages*`, `notifications`. **REFACTOR:** setiap notifikasi dapat diklik ke sumbernya (aturan #3); empty state forum (UX §7.2).

## 6. API & kontrak yang dilindungi
Mobile: `/api/mobile/community(+follow)`, `/api/mobile/member/follow`, `/api/mobile/forum/*` (8 rute), `/api/mobile/messages/*`, `/api/mobile/notifications`, `/api/mobile/push-token` — **kontrak tidak berubah** selama MIGRATE (lapisan kompatibilitas). Web-push: VAPID + `pesan.langganan_push` (selama transisi). Deep link notifikasi → objek.

## 7. Mobile
`community(+slug/new/reports)`, `messages(+id)`, `notifications` — parity dijaga. **Fase 5:** kirim pesan offline (antre + status), push notification payload konsisten.

## 8. State model & validation
12 state wajib; kritis: **optimistic** (boleh untuk suka/ikuti — mudah dibalik), **failed network** (kirim pesan antre/retry idempotent), **conflict** (moderasi vs edit konten — jangan menimpa), **stale** (umpan: "diperbarui X lalu"), **permission denied** (bukan anggota grup bidang). Validasi: panjang konten, lampiran (kategori + batas), anti-spam dasar.

## 9. Error handling
Pesan gagal kirim = status gagal + retry (bukan hilang diam-diam); laporan ganda = ditolak beralasan; konten dimoderasi = alasan ke penulis (bukan penghapusan sunyi).

## 10. Audit & analytics
Keputusan moderasi = audit (`occurred_at`, alasan); penghapusan konten = status + alasan (bukan DELETE). Analytics: keaktifan forum/chat = query per periode (aturan #2).

## 11. Notification
Inti domain: **setiap notifikasi = kejadian + sumber + waktu** (`notification_deliveries`). Kategori: tugas, persetujuan, balasan forum, pesan chat, peringatan sensor (D5), klaim (D4). Preferensi per kanal (in-app/email/push) = milik pengguna.

## 12. Integration
D1 (identitas pengguna), D5 (`pesan-bidang`), D11 (tanya), D12 (email engine), push (VAPID web + Expo), cron `activity-email`.

## 13. Migration (inti domain — ADR-008, MIGRATE bertahap)
**Urutan yang ditetapkan (keputusan, implementasi = PR terpisah):**
1. Pemetaan field-per-field `komunitas.*`/`pesan.*` → tabel `v9` baru (`v9.forum_*`, `v9.messages_*`, `v9.push_subscriptions` — nama final saat PR) di `V10_TECHNICAL_FOUNDATION.md` lampiran.
2. Buat tabel `v9` + **lapisan kompatibilitas** (view/dual-read) — migrasi `0122+` (idempoten, aditif, self-registration; parity tool hijau).
3. Pindahkan kode domain D8 per endpoint (urutan: baca → tulis → moderasi → push).
4. Dual-run beberapa rilis → hentikan tulis lama → arsip schema lama (**tanpa DROP**; larangan #3/8).
**Data historis tidak pernah dihapus**; kueri lama tetap sah selama lapisan kompatibilitas ada.

## 14. Testing (ada + wajib)
Ada: `verify-komunitas-feed-contract`, `verify-pesan-contract`, `test-pesan`, `test-pesan-e2e`, `test-pesan-bidang`, `test-notifikasi-push`, `test-mobile-push-biometrik-luring`. **Wajib:** uji kontrak mobile identik pra/selama migrasi (regresi golden), uji dual-read (data sama), uji moderasi (moderator ≠ konten sendiri), uji notifikasi bersumber (setiap notif punya baris pemicu). ✅ (batch 3) `verify-moderation-notifications` (`test:moderation-notifications`): moderasi (moderator ≠ konten sendiri, guard + pesan jujur + audit) + notifikasi bersumber (satu pintu `kirimNotifikasi`, kind+url sumber NOT NULL, status jujur sent|skipped|failed|unavailable). ✅ (Fase 5, 30 Nov 2026) regresi golden = `test:mobile-golden-contract` (45 rute identik `scripts/golden/mobile-api-contract.json`) + peta migrasi ADR-008 terverifikasi `test:mobile-migration-map` (28/28 tabel legacy, kolom kunci cocok DDL) + dokumen `V10_MOBILE_CONTRACTS.md` & `V10_MOBILE_MIGRATION.md` (alternatif lapisan kompatibilitas dibandingkan ≥2, invarian dual-read, gerbang golden per endpoint). ✅ (Batch B, 30 Nov 2026) uji dual-read **runtime** = `test:mobile-dual-read` (pilot `0122_v9_forum_categories_compat.sql` Tahap A: backfill identik + cermin legacy→v9 INSERT/UPDATE/DELETE + paritas akhir + ledger — data sama, PASS). ✅ (Batch C) **Tahap B pilot** = `0123_v9_forum_categories_tahap_b.sql`: arsip `komunitas.kategori_arsip` (rename TANPA DROP) + view `komunitas.kategori` kunci kolom lama (kueri kode **nol-ubah**, kontrak golden tetap) + cermin DUA ARAH (guard `pg_trigger_depth()` anti-lingkaran) + RESTRICT topik terjaga — diuji `test:mobile-dual-write` 8/8 (tulis view/v9/arsip semua sinkron; hapus kategori terpakai gagal & data utuh). ✅ (Batch D) **inti forum** = `0124_v9_forum_topics_replies_compat.sql` (Tahap A+B gabungan): `komunitas.topik`→`v9.forum_topics` + `komunitas.balasan`→`v9.forum_replies` (27 situs tulis kode nol-ubah — tanpa ON CONFLICT, diperiksa; RETURNING id utuh; guard moderasi 0069 hidup di jalur view & v9; cascade paritas hapus topik→balasan) — diuji `test:forum-dual-write` 7/7.✅ (Batch E) **lapisan sosial** = `0125_v9_community_social_compat.sql` (5 tabel: anggota_komunitas, ikuti_kategori, ikuti_pengguna, favorit_profil, suka): pola sama + **11 situs `ON CONFLICT DO NOTHING` diubah ke `WHERE NOT EXISTS`** (kompatibel tabel mentah & view; do-nothing + RETURNING kosong saat skip dipertahankan; trigger telan unique_violation) — diuji `test:social-dual-write` 6/6. ✅ (Batch F) **lapisan moderasi** = `0126_v9_reports_compat.sql` (2 tabel: laporan→v9.forum_reports, laporan_akun→v9.community_account_reports): pola sama + **dua kontrak tulis berbeda dijaga** — (a) INSERT laporan bergantung exception (catch nama index `laporan_topik_pelapor_once`/`laporan_balasan_pelapor_once` → "sudah melaporkan") → INSTEAD OF TIDAK menelan duplikat, exception digulungkan apa adanya, nama index unik v9 sengaja = nama arsip; (b) laporan_akun `ON CONFLICT … WHERE status<>'selesai'` diubah ke `WHERE NOT EXISTS` + trigger telan unique_violation (do-nothing; laporan baru boleh setelah yang lama 'selesai'); guard 0069 (lapor diri sendiri, peninjau = pelapor/penulis, ditindak_oleh wajib) hidup ganda lewat view — diuji `test:laporan-dual-write` 9/9. ✅ (Batch G) **sisa klaster komunitas** = `0127_v9_community_wadah_compat.sql` (4 tabel: pengumuman→v9.community_announcements, agenda→v9.community_agenda, lampiran→v9.forum_attachments, riwayat_sosial→v9.community_social_history): tanpa ON CONFLICT & tanpa guard (diperiksa) → INSTEAD OF polos, exception `lampiran_sumber_check` menggulung lewat view; soft-delete `aktif=false` sinkron dua sisi; cascade paritas hapus topik→lampiran & hapus pengguna→riwayat (target_id tanpa FK = semantik legacy dipertahankan) — diuji `test:wadah-dual-write` 7/7. ✅ (Batch H) **batang PESAN** = `0128_v9_messages_trunk_compat.sql` (6 tabel: percakapan→v9.messages_threads, peserta→v9.messages_participants, pesan→v9.messages, pembaca→v9.messages_reads, lampiran→v9.messages_attachments, sembunyi→v9.messages_hidden): **dua kontrak tulis dijaga** — (a) 8 situs `ON CONFLICT DO NOTHING` → `WHERE NOT EXISTS` + trigger telan unique_violation (percakapan/peserta/pembaca) dengan RETURNING kosong saat skip (pola "pastikan percakapan" + fallback pemenang; situs bidang: exception-atau-kosong → pemenang indeks); (b) 3 situs `ON CONFLICT DO UPDATE` (rejoin anggota, tanda-baca `COALESCE(lama,now())`, sinkron anggota grup tanpa menimpa peran) → CTE `UPDATE … lalu INSERT … WHERE NOT EXISTS` (semantik upsert identik di tabel mentah & view); self-FK balas/teruskan SET NULL + cascade paritas pesan→pembaca/lampiran/sembunyi & percakapan→semua — diuji `test:pesan-dual-write` 7/7. ✅ (Batch I) **8 tabel pesan.* terakhir + TUNTAS Tahap A+B** = `0129_v9_messages_rest_compat.sql` (permintaan→v9.messages_requests [unique parsial satu-terbuka-per-percakapan — RAISE identik tabel mentah], preferensi→v9.messages_preferences, blokir→v9.messages_blocks, kehadiran→v9.messages_presence, langganan_push→v9.messages_push_subscriptions [endpoint unik], email_ringkasan→v9.messages_email_digests [dedupe unik, state sentuh-kembali], reaksi→v9.messages_reactions, pin→v9.messages_pins): 14 situs patch = **6 situs luputan batch H** (ON CONFLICT pada view = error — upsert percakapan pribadi & komunitas CTE dengan RETURNING id kedua jalur + fallback, pembaca ×2, lampiran teruskan, sembunyi) + 8 situs upsert batch I (CTE UPDATE-then-INSERT); **koreksi tabrakan nama fungsi `v9.mirror_attachment_*` antara 0127 (komunitas) dan 0128 (pesan)** — penimpaan tubuh lintas domain membuat semua unggah lampiran kabar komunitas gagal (temuan kasus K test:form-interactions); fungsi pesan → `mirror_msg_attachment_*`, nama lama dipulihkan ke tubuh komunitas — diuji `test:pesan-sisa-dual-write` 8/8 (termasuk penjaga lintas-domain) + `test:form-interactions` 21/21 (L diselaraskan kebijakan creator≠verifier: swa-moderasi DITOLAK, sesuai §7.4 + guard 0069). Peta: **28/28 migrated (status 'done') — Tahap A+B TUNTAS**; berikutnya masa pantau + Tahap C = kode menulis v9 langsung per `V10_MOBILE_MIGRATION.md` §5. ✅ (Tahap C-1, pilot kategori) 23 situs baca `komunitas.kategori` di 10 file src → `v9.forum_categories` langsung (alias kolom `name AS nama` dst. → bentuk baris & kode hilir nol-ubah; klaster tanpa situs tulis) — diuji `test:tahap-c-kategori` 6/6: baca ekuivalen view-rollback ↔ v9 · **arah tulis Tahap C** (tulis v9 langsung → cermin arsip → view lama terbaca) · jalur rollback tulis-view hidup · RESTRICT terjaga · paritas + ledger; golden kontrak 45 rute identik. ✅ (Tahap C-2, klaster topik+balasan) 91 situs `komunitas.topik`/`komunitas.balasan` di 13 file src → `v9.forum_topics`/`v9.forum_replies` langsung (string-persis per pernyataan + parser sadar-literal SQL; proyeksi/RETURNING rename ber-`AS nama-lama` → konsumen JS nol-ubah) — diuji `test:tahap-c-topik` 7/7 (ekuivalen view↔v9 · tulis v9 langsung → arsip → view · rollback hidup · guard moderasi penulis≠moderator di jalur v9 · RESTRICT · paritas + ledger) + golden identik. ✅ (Tahap C-3, klaster sosial) 115 situs 5 tabel sosial di 21 file src → `v9.community_members`/`community_category_follows`/`community_user_follows`/`community_profile_favorites`/`forum_likes` langsung (binding alias per literal utuh — literal campur pesan.* aman; proyeksi ber-`AS nama-lama`) — diuji `test:tahap-c-sosial` 7/7 (ekuivalen · tulis v9 langsung → arsip → view · rollback · do-nothing · cascade · paritas + ledger) + golden identik. ✅ (Tahap C-4, klaster moderasi) 16 situs `laporan`/`laporan_akun` di 6 file → `v9.forum_reports`/`v9.community_account_reports` langsung — diuji `test:tahap-c-moderasi` 6/6: kontrak exception 0126 terjaga di jalur v9 (nama index `laporan_*_pelapor_once` menggulung, guard lapor-diri-sendiri/handled_by/peninjau≠pelapor/moderator≠penulis, laporan_akun do-nothing+izin) + rollback identik; regresi Tahap C-2 (`RETURNING id, topik_id` mengenai INSERT laporan → alur lapor konten gagal senyap) ditemukan lewat inventaris klaster ini & diperbaiki konsisten. ✅ (Tahap C-5, klaster wadah) 21 situs `pengumuman`/`agenda`/`lampiran`/`riwayat_sosial` di 5 file → `v9.community_announcements`/`community_agenda`/`forum_attachments`/`community_social_history` langsung — diuji `test:tahap-c-wadah` 7/7 (ekuivalen 4 tabel · tulis v9 langsung → arsip → view · soft-delete `aktif`↔`active` dua arah · rollback · cascade topik→lampiran · paritas + ledger) + golden identik. ✅ (Tahap C-6, klaster pesan trunk) 173 situs 6 tabel `percakapan`/`peserta`/`pesan`/`pembaca`/`lampiran`/`sembunyi` di 14 file → `v9.messages_threads`/`messages_participants`/`messages`/`messages_reads`/`messages_attachments`/`messages_hidden` langsung (proyeksi/RETURNING ber-`AS nama-lama` — kunci baris JS & CTE utuh; binding alias per literal utuh + bare rename ter-gate trunk — kolom tabel rest ber-nama sama `reaksi.pesan_id`/`pin.percakapan_id`/`kehadiran.aktif_pada`/`permintaan.*` tak tersentuh) — diuji `test:tahap-c-pesan-trunk` 7/7 (ekuivalen 6 tabel · tulis v9 langsung → arsip → view · dua arah · rollback · cascade percakapan→turunan · paritas + ledger) + golden identik; migrasi 0130 memperbaiki bug pra-ada `preferensi_view_write` (`NEW.updated_at` bukan kolom view). Sisa Tahap C per klaster PR terpisah (pesan rest), lalu §5 langkah 5 (pantau N rilis tanpa baca legacy → arsip TANPA DROP).

## 15. Rollout & release
Migrasi D8 = **per langkah kecil** (per endpoint), lapisan kompatibilitas hidup selama transisi; rollback per langkah; uji beban ringan umpan/chat sebelum pindah tulisan (Fase 6).

## 16. Risk register
| Risiko | Dampak | Mitigasi |
|---|---|---|
| Regresi kontrak mobile saat migrasi | tinggi | golden contract test + dual-read |
| Kehilangan data chat/forum | tinggi | tanpa DELETE; arsip; backup sebelum tiap langkah |
| Ratusan titik referensi terlewat | tinggi | pemetaan field wajib dulu; grep inventory per langkah |
| Notifikasi tanpa sumber (melanggar aturan #3) | sedang | uji §14 + delivery log |
| Retensi belum diputuskan → data tumbuh tanpa kebijakan | sedang | DECISION PENDING §19 |

## 17. Acceptance criteria (D8 "selesai" — tahap akhir migrasi)
1. Seluruh endpoint D8 membaca/menulis `v9` (lapisan kompatibilitas dapat dimatikan tanpa perubahan perilaku).
2. Kontrak mobile lulus golden test identik.
3. Data legacy terbukti lengkap terpetakan (baris-per-baris rekonsiliasi hitungan).
4. Notifikasi 100% punya baris sumber kejadian (uji).
5. Schema legacy diarsipkan (masih ada, tidak dipakai tulis) — **tanpa DROP**; parity tool hijau.

## 18. Rollback plan
Setiap langkah migrasi = PR terpisah dengan lapisan kompatibilitas → rollback = kembali baca/tulis lama (data tidak hilang karena dual-write/rekonsiliasi). Backup sebelum tiap langkah (aturan §18.2).

## 19. DECISION PENDING (domain)
1. **Retensi chat/forum** (UX §9.6) — kebijakan organisasi sebelum arsip akhir.
2. Skema final tabel `v9` chat/forum (nama + indeks) — diputuskan di PR migrasi tahap 1 (alternatif dibandingkan di sana).
3. Moderasi konten: kebijakan retensi laporan & sanksi.

## 20. Dokumen terkait
ADR-008 (keputusan MIGRATE) · UX §2.3/§3/§4 (T9) · Foundations §1/§2/§5 · Standards §4/§5/§9 · domain: D1 (identitas), D5 (pesan-bidang), D11 (tanya), D12 (email/push engine).
