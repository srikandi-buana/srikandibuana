# Srikandi Buana Mobile — Arsitektur Native

Status: fondasi aplikasi native (isolated branch), belum production-ready.
Tanggal keputusan: 10 Desember 2026.

## 1. Keputusan produk

Aplikasi Android dibuat sebagai aplikasi React Native dengan Expo SDK 58 dan Expo Router. Ini bukan PWA baru, bukan WebView, dan bukan salinan layout desktop. Website Next.js tetap menjadi kanal publik dan workspace web; aplikasi native mempunyai komposisi layar, navigasi, state, dan pola interaksi tersendiri.

Expo SDK 58 dirilis 15 Oktober 2026, menggunakan React Native 0.88 dan React 19.3. Minimum Node.js yang didokumentasikan untuk SDK ini adalah 22.13.x. Versi framework harus diverifikasi terhadap matriks SDK dan Expo CLI sebelum build.

## 2. Peta sistem

Website Srikandi Buana (Next.js 16)
- Situs publik dan CMS
- Workspace web
- API HTTPS dan autentikasi server
        |
        v
V9.2 Application Core
- v9 identity, sessions, role_assignments
- komunitas
- pesan
- sekretariat, keuangan, bidang, POS
- file service dan audit
        ^
        |
Srikandi Buana Mobile (Expo / React Native)
- Native authentication
- Native tab dan stack navigation
- Secure token storage
- Native chat, community, activity
- Android notification integration

Aplikasi native tidak boleh mengakses PostgreSQL, Supabase service-role key, Neon URL, atau secret server secara langsung. Semua akses data melewati API server Srikandi Buana. Satu sumber identitas dan otorisasi tetap dipertahankan.

## 3. Temuan repository yang menjadi dasar

- Repository: srikandi-buana/srikandibuana, branch main, V9.2.0.
- Web stack: Next.js 16, React 19, TypeScript.
- Database runtime: V9_DATABASE_URL; src/lib/db.ts mendukung Neon dan PostgreSQL Supabase melalui driver server-only postgres.js.
- Catatan deployment docs/DEPLOY-SUPABASE-VERCEL.md menyebut Supabase pooler dan role runtime v9_app.
- Identitas aplikasi: v9.user_accounts, v9.sessions, v9.role_assignments; cookie web sb_v9_session dan selector konteks sb_v9_ctx.
- Permission dihitung server-side oleh src/lib/session.ts dan src/lib/identity.ts.
- Chat existing mempunyai endpoint REST, SSE, reaksi, pin, forward, arsip, voice note browser, dan Web Push VAPID. Native push Android harus menjadi kanal tersendiri; Web Push tidak disamakan dengan FCM.
- UI web src/components/app-shell.tsx masih memakai topbar + drawer/sidebar pada viewport kecil. Navigasi mobile APK tidak boleh mewarisi pola tersebut.

## 4. Navigasi aplikasi

Lima tab utama yang selalu terjangkau:
1. Beranda
2. Komunitas
3. Aktivitas
4. Jelajahi
5. Lainnya

Tab adalah prioritas navigasi, bukan daftar seluruh fitur. Modul pengurus, sekretariat, keuangan, bidang, POS, dan studio berada di workspace kontekstual yang hanya ditampilkan berdasarkan permission aktif. Perpindahan konteks role harus divalidasi server-side terhadap assignment yang benar-benar dimiliki akun.

## 5. Autentikasi native — persyaratan wajib sebelum integrasi data

Web saat ini memakai cookie HTTP-only. React Native tidak boleh mengandalkan cookie browser sebagai satu-satunya session transport.

Desain native yang dituju:
- POST /api/mobile/session menerima kredensial dan memanggil layanan autentikasi V9 yang sama dengan web. Implementasi saat ini berada pada src/app/api/mobile/session/route.ts dan src/lib/auth-service.ts.
- Token acak berentropi tinggi dikembalikan satu kali ke aplikasi native; hanya hash SHA-256 yang disimpan pada v9.sessions.
- Aplikasi menyimpan token hanya menggunakan expo-secure-store, bukan AsyncStorage, file konfigurasi, atau log. AuthProvider dan src/api.ts mengelola pemuatan identitas, status offline, login, serta logout.
- Permintaan native mengirim Authorization: Bearer ...; src/lib/session.ts memprioritaskan Bearer dan menolak fallback ke cookie jika header Authorization tidak valid. Server mengubah bearer menjadi identitas V9 yang sama dan menjalankan pemeriksaan session/role/permission.
- Mutasi API Pesan dengan Bearer tidak bergantung pada cookie ambient; jagaApi hanya melewati pemeriksaan Origin/CSRF jika identitas berhasil di-resolve dari sesi Bearer yang sama. Guard modul lain tetap harus diaudit satu per satu.
- DELETE /api/mobile/session mencabut sesi server-side sebelum token lokal dihapus. GET /api/mobile/session mengembalikan identitas yang sudah divalidasi server.
- Peralihan role memakai assignment ID yang divalidasi terhadap identity.contexts, tidak menerima permission dari payload klien.
- Token tidak boleh dimasukkan ke URL, analytics, crash report, atau log.

Jangan menerbitkan token mobile sebelum rate limit, verifikasi email, status akun, role aktif, expiry, revocation, dan audit flow sama dengan login web. Endpoint mobile harus menggunakan satu layanan autentikasi bersama, bukan menyalin aturan login menjadi sistem kedua.

## 6. Integrasi API dan domain

Tahap pertama endpoint yang perlu tersedia:
- Session, identity, dan current role context.
- Bootstrap beranda dan daftar workspace menurut permission.
- Chat: reuse /api/pesan/* setelah bearer auth didukung dan CSRF guard dibedakan dengan benar.
- Komunitas dan forum: endpoint read/write dengan moderation dan role guard existing.
- Profil dan pengaturan: endpoint khusus untuk operasi yang saat ini masih memakai Server Actions.
- File service: upload dan download melalui endpoint berotorisasi.
- Notification registry: native device token terpisah dari subscription Web Push.

Jangan memanggil Server Action dari React Native. Operasi mobile harus mempunyai API contract HTTP yang eksplisit, tervalidasi, dan diuji.

## 7. Push, realtime, dan perangkat

- Android push menggunakan FCM melalui jalur native yang didukung Expo Notifications/EAS.
- Tabel Web Push pesan.langganan_push tetap terpisah dari registry token FCM.
- Jangan menyimpan private service-account key di APK.
- Chat dapat memakai SSE/polling fallback sampai transport native diuji pada jaringan nyata.
- Camera, photo picker, microphone, file picker, biometric, share sheet, haptic, dan deep link hanya meminta permission ketika fitur terkait digunakan.
- Semua layar menghormati safe area, keyboard, Android back gesture, dan ukuran tap target.

## 8. Keamanan database — temuan audit

Supabase linter menandai 108 tabel dengan RLS nonaktif. Pemeriksaan hak PostgreSQL yang dilakukan terpisah menunjukkan schema v9, komunitas, dan pesan tidak memberikan USAGE kepada role anon/authenticated, serta tidak ada table privilege yang terdeteksi untuk kedua role tersebut pada schema yang diperiksa. Karena itu temuan ini dicatat sebagai hardening RLS, bukan bukti bahwa seluruh tabel dapat dibaca publik. Jangan menjalankan ENABLE ROW LEVEL SECURITY massal tanpa rancangan policy yang cocok dengan model akses v9_app.

## 9. Build dan release

- Development: Expo development build.
- Internal QA: EAS Android APK melalui profile preview.
- Distribusi Play Store: Android App Bundle (AAB), bukan APK.
- Build ditahan sampai application ID, app icon/brand asset, API production URL, Expo/EAS ownership, Firebase/FCM project, privacy declaration, dan signing strategy disahkan.
- APK tidak boleh dinyatakan siap hanya karena bundler berhasil.

## 10. Tahap implementasi

1. Repository audit dan arsitektur — selesai sebagai audit awal.
2. Isolated native project + design foundation — initial foundation and key routes committed; production data workflows remain pending.
3. Shared mobile authentication API + bearer session — implemented in branch; regression execution still pending.
4. Native navigation, member home, community, activity, profile, settings.
5. Chat dan native push integration.
6. Role-based workspaces dan operational APIs.
7. Device QA, security review, EAS APK build, lalu production release.

## 11. Guard rails

- Jangan mengubah schema production sampai migration ledger, grants, policies, dan rollback diperiksa.
- Jangan mengganti database/backend eksisting hanya demi menyesuaikan framework mobile.
- Jangan menyentuh main langsung.
- Jangan mengklaim fitur aktif bila baru UI.
- Setiap endpoint baru harus memiliki contract test dan authorization test.
- Semua perubahan disampaikan melalui pull request agar bisa ditinjau sebelum merge.
