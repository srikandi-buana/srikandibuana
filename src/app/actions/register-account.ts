"use server";

import { createPublicAccount } from "@/lib/public-registration";
import { login } from "@/app/actions/auth";

export interface RegisterState {
  ok: boolean;
  message: string;
  name?: string;
}

/**
 * Browser action wrapper around the shared V9 public-account service.
 * Native registration calls the same service through /api/mobile/register.
 */
export async function submitRegistration(
  _prev: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const nama = String(formData.get("nama") ?? "").trim().replace(/\s+/g, " ");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  const setuju = formData.get("setuju") === "on" || formData.get("setuju") === "true";
  const website = String(formData.get("website") ?? "").trim();

  if (website.length > 0) {
    return { ok: false, message: "Formulir tidak dapat diproses. Muat ulang halaman lalu coba kembali." };
  }
  if (password !== confirmation) {
    return { ok: false, message: "Ulangi kata sandi harus sama persis." };
  }
  if (!setuju) {
    return { ok: false, message: "Persetujuan pemrosesan data wajib dicentang." };
  }

  const created = await createPublicAccount({ name: nama, email, password });
  if (!created.ok) return { ok: false, message: created.message };

  try {
    const loginState = await login({ error: "" }, formData);
    return {
      ok: true,
      name: created.name,
      message: loginState?.error
        ? "Akun Anda berhasil dibuat, tetapi auto-masuk gagal. Silakan masuk dengan email dan kata sandi Anda."
        : "Akun Anda berhasil dibuat dan siap digunakan.",
    };
  } catch (error) {
    // NEXT_REDIRECT is the expected successful browser-login control flow.
    if (error && typeof error === "object" && "digest" in error) throw error;
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[register] Browser auto-login failed", errorType);
    return {
      ok: true,
      name: created.name,
      message: "Akun berhasil dibuat, tetapi sesi belum terbentuk. Silakan masuk dengan email dan kata sandi Anda.",
    };
  }
}
