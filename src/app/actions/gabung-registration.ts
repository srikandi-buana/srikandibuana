"use server";

import { submitRegistration, type RegisterState } from "@/app/actions/register-account";
import { submitCommunityInterest, type PathwayState } from "@/app/actions/registration-pathways";
import { ensureAnggotaKomunitas } from "@/lib/community-forum";

export interface GabungState {
  ok: boolean;
  message: string;
  name?: string;
  ref?: string;
  email?: string;
  akunAktif?: boolean;
}

/**
 * Pendaftaran gabungan halaman /gabung — SATU formulir, satu alur:
 * data + kata sandi + persetujuan S&K → pencatatan Kontributor + email verifikasi
 * otomatis → pembuatan akun (langsung aktif, sesi masuk). Setelah tautan
 * verifikasi diklik pendaftar otomatis tercatat sebagai Kontributor, lalu bebas
 * memilih langkah lanjutan (Keanggotaan Resmi / Mitra & Pemangku Kepentingan).
 * Data akun (`v9.user_accounts`) dan pencatatan Kontributor
 * (`v9.community_interests`) tetap terpisah di sistem — status Kontributor
 * bukan keanggotaan resmi.
 */
export async function submitGabungGabungan(
  _prev: GabungState,
  formData: FormData,
): Promise<GabungState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  const setuju = formData.get("setuju_syarat") === "on" || formData.get("setuju_syarat") === "true";

  // Validasi murah aturan akun lebih dulu — jangan buat pencatatan komunitas
  // bila data akun belum lolos.
  if (nama.length < 3 || nama.length > 160) {
    return { ok: false, message: "Nama lengkap harus terdiri dari 3–160 karakter." };
  }
  if (password.length < 12 || password.length > 256) {
    return { ok: false, message: "Kata sandi minimal 12 karakter." };
  }
  if (password !== confirmation) {
    return { ok: false, message: "Ulangi kata sandi harus sama persis." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan Syarat & Ketentuan wajib dicentang." };
  }

  // Satu persetujuan mencakup S&K + Kebijakan Privasi + pemrosesan akun;
  // teruskan juga ke aksi akun, dan isi default partisipasi komunitas.
  formData.set("setuju", "on");
  if (!formData.get("minat")) formData.set("minat", "komunitas");

  // 1) Pencatatan komunitas + email verifikasi otomatis (48 jam, sekali pakai).
  const kom: PathwayState = await submitCommunityInterest({ ok: false, message: "" }, formData);
  if (!kom.ok) {
    return { ok: false, message: kom.message };
  }

  // 2) Pembuatan akun — langsung aktif, sekaligus memasukkan sesi (auto-login).
  const akun: RegisterState = await submitRegistration({ ok: false, message: "" }, formData);

  // 3) Satu pintu masuk: Kontributor (KMT-) langsung tercatat sebagai Anggota
  //    Komunitas (aplikasi Forum — docs/ARSITEKTUR-KOMUNITAS.md). Kegagalan
  //    catatan komunitas TIDAK membatalkan pendaftaran (idempoten saat verifikasi).
  if (akun.ok) {
    try {
      await ensureAnggotaKomunitas({ email: String(formData.get("email") ?? "").trim().toLowerCase() });
    } catch (reason) {
      console.warn("[gabung-registration] anggota_komunitas belum tercatat", reason instanceof Error ? reason.name : "UnknownError");
    }
  }

  return {
    ok: true,
    name: kom.name,
    ref: kom.ref,
    email: kom.email,
    akunAktif: akun.ok,
    message: akun.ok
      ? `${kom.message} Akun Anda juga sudah aktif — silakan masuk kapan saja.`
      : `${kom.message} Catatan pembuatan akun: ${akun.message}`,
  };
}
