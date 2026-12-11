import { NextResponse } from "next/server";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { isSameOrigin } from "@/lib/request-origin";
import { submitCommunityInterest } from "@/app/actions/registration-pathways";
import { createPublicAccount } from "@/lib/public-registration";
import { ensureAnggotaKomunitas } from "@/lib/community-forum";
import { authenticateCredentials } from "@/lib/auth-service";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const PARTICIPATION = new Set(["kegiatan", "belajar", "kontribusi", "relawan", "komunitas", "lainnya"]);

function fail(status: number, pesan: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, pesan, ...extra }, { status, headers: NO_STORE });
}

/** Public native registration reuses the same V9 interest/account services as web. */
export async function POST(request: Request) {
  let participationRef: string | null = null;
  let accountCreated = false;
  const origin = request.headers.get("origin");
  if (origin && !isSameOrigin(origin, [
    request.headers.get("host"),
    request.headers.get("x-forwarded-host")
  ])) return fail(403, "Permintaan pendaftaran ditolak karena asal tidak dikenal.");

  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return fail(415, "Gunakan pengiriman JSON untuk pendaftaran.");
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return fail(400, "Format pendaftaran tidak valid."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail(400, "Format pendaftaran tidak valid.");
  }

  const data = body as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const phone = typeof data.phone === "string" ? data.phone.trim() : "";
  const interest = typeof data.interest === "string" ? data.interest : "komunitas";
  const note = typeof data.note === "string" ? data.note.trim() : "";
  const password = typeof data.password === "string" ? data.password : "";
  const confirmation = typeof data.passwordConfirmation === "string" ? data.passwordConfirmation : "";
  const consent = data.acceptTerms === true;

  if (name.length < 3 || name.length > 160) return fail(400, "Nama lengkap harus terdiri dari 3–160 karakter.");
  if (!EMAIL_RE.test(email) || email.length > 254) return fail(400, "Alamat email tidak valid.");
  if (phone && (phone.length < 8 || phone.length > 20)) return fail(400, "Nomor telepon tidak valid.");
  if (!PARTICIPATION.has(interest)) return fail(400, "Pilihan minat partisipasi tidak dikenali.");
  if (note.length > 1000) return fail(400, "Catatan maksimal 1.000 karakter.");
  if (password.length < 12 || password.length > 256) return fail(400, "Kata sandi minimal 12 karakter.");
  if (password !== confirmation) return fail(400, "Ulangi kata sandi harus sama persis.");
  if (!consent) return fail(400, "Persetujuan Syarat & Ketentuan wajib disetujui.");

  try {
    const sql = getV9Sql();
    const existing = rowsFromResult<{ id: string }>(await sql`
      SELECT id FROM v9.user_accounts WHERE lower(email) = ${email} LIMIT 1
    `);
    if (existing[0]) return fail(409, "Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.");

    // Preserve the web order: interest record and one-time email verification first.
    const form = new FormData();
    form.set("nama", name);
    form.set("email", email);
    form.set("telepon", phone);
    form.set("minat", interest);
    form.set("catatan", note);
    form.set("setuju_syarat", "on");
    form.set("website", "");
    const interestResult = await submitCommunityInterest({ ok: false, message: "" }, form);
    if (!interestResult.ok) return fail(400, interestResult.message);
    participationRef = interestResult.ref ?? null;

    const account = await createPublicAccount({ name, email, password });
    if (!account.ok) {
      return fail(
        account.code === "email_exists" ? 409 : 503,
        account.code === "email_exists"
          ? "Catatan partisipasi sudah tersimpan, tetapi email baru saja terdaftar. Silakan masuk."
          : "Catatan partisipasi tersimpan, tetapi akun belum berhasil dibuat. Hubungi Sekretariat dengan nomor pencatatan " + (interestResult.ref ?? "") + ".",
        { participationRef: interestResult.ref ?? null, partialRegistration: true }
      );
    }

    accountCreated = true;
    try {
      await ensureAnggotaKomunitas({ email });
    } catch (error) {
      console.warn("[mobile-register] community forum link pending", error instanceof Error ? error.name : "UnknownError");
    }

    const forwardedIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const session = await authenticateCredentials(email, password, {
      ipAddress: forwardedIp,
      userAgent: request.headers.get("user-agent")
    });

    if (!session.ok) {
      return NextResponse.json({
        ok: true,
        accountCreated: true,
        sessionCreated: false,
        participationRef: interestResult.ref ?? null,
        message: "Akun berhasil dibuat. Masuk kembali dengan email dan kata sandi; verifikasi email tetap diperlukan untuk menerbitkan No ID anggota.",
        verificationMessage: interestResult.message
      }, { status: 201, headers: NO_STORE });
    }

    return NextResponse.json({
      ok: true,
      accountCreated: true,
      sessionCreated: true,
      token: session.token,
      expiresIn: session.expiresIn,
      userId: session.userId,
      participationRef: interestResult.ref ?? null,
      message: "Akun berhasil dibuat dan sesi masuk sudah aktif. Verifikasi tautan email untuk menerbitkan keanggotaan dan No ID anggota.",
      verificationMessage: interestResult.message
    }, { status: 201, headers: NO_STORE });
  } catch (error) {
    const errorType =
      error instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.name)
        ? error.name
        : "UnknownError";
    console.error("[mobile-register] Registration API failed", errorType);
    if (accountCreated) {
      return fail(503, "Akun berhasil dibuat, tetapi sesi masuk belum dapat diterbitkan. Masuk kembali dengan email dan kata sandi Anda.", {
        accountCreated: true,
        partialRegistration: true,
        participationRef
      });
    }
    if (participationRef) {
      return fail(503, "Pencatatan partisipasi sudah tersimpan, tetapi akun belum dipastikan berhasil dibuat. Hubungi Sekretariat dengan nomor pencatatan ini.", {
        partialRegistration: true,
        participationRef
      });
    }
    return fail(503, "Layanan pendaftaran sedang tidak tersedia. Silakan coba kembali.");
  }
}
