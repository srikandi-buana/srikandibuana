import "server-only";

import { getV9Sql, rowsFromResult } from "@/lib/db";

export interface LoginPageHighlight {
  id: string;
  title: string;
  description: string;
}

export interface LoginPageContent {
  schemaVersion: 1;
  backLinkLabel: string;
  leftEyebrow: string;
  leftTitle: string;
  leftDescription: string;
  highlights: LoginPageHighlight[];
  cardEyebrow: string;
  cardTitle: string;
  cardDescription: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  loginButtonLabel: string;
  loginPendingLabel: string;
  securityNote: string;
  footerNote: string;
}

export const DEFAULT_LOGIN_PAGE_CONTENT: LoginPageContent = {
  schemaVersion: 1,
  backLinkLabel: "Kembali ke",
  leftEyebrow: "Portal Srikandi Buana",
  leftTitle: "Semua urusan organisasi\ndalam satu tempat.",
  leftDescription: "Pengurus, anggota, dan mitra bekerja bersama dalam satu tempat, dengan data yang sama, rapi, dan selalu terbaru.",
  highlights: [
    { id: "identity-access", title: "Satu akun untuk semuanya", description: "Setiap orang hanya melihat bagian yang menjadi tugasnya." },
    { id: "native-finance", title: "Keuangan tercatat rapi", description: "Kas, bank, pemasukan, dan laporan tercatat langsung — tanpa aplikasi tambahan." },
    { id: "management-studio", title: "Diatur sendiri", description: "Halaman website, formulir, dan tampilan beranda bisa diubah pengurus tanpa bantuan teknisi." },
  ],
  cardEyebrow: "Masuk ke akun",
  cardTitle: "Selamat datang kembali.",
  cardDescription: "Masukkan email dan kata sandi Anda untuk melanjutkan.",
  emailLabel: "Email",
  emailPlaceholder: "nama@organisasi.id",
  passwordLabel: "Kata sandi",
  loginButtonLabel: "Masuk",
  loginPendingLabel: "Memeriksa akun…",
  securityNote: "Demi keamanan, setiap orang hanya dapat mengakses data sesuai perannya di organisasi.",
  footerNote: "Hanya anggota dengan akun aktif yang dapat masuk.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeLoginPageContent(input: unknown): LoginPageContent {
  const value = isRecord(input) ? input : {};
  const base = DEFAULT_LOGIN_PAGE_CONTENT;
  const stringValue = (key: keyof Omit<LoginPageContent, "schemaVersion" | "highlights">) =>
    typeof value[key] === "string" ? value[key] as string : base[key] as string;
  const highlights = Array.isArray(value.highlights)
    ? value.highlights.filter(isRecord).slice(0, 8).map((item, index) => ({
        id: typeof item.id === "string" ? item.id : "highlight-" + index,
        title: typeof item.title === "string" ? item.title : "",
        description: typeof item.description === "string" ? item.description : "",
      }))
    : base.highlights;

  return {
    schemaVersion: 1,
    backLinkLabel: stringValue("backLinkLabel"),
    leftEyebrow: stringValue("leftEyebrow"),
    leftTitle: stringValue("leftTitle"),
    leftDescription: stringValue("leftDescription"),
    highlights,
    cardEyebrow: stringValue("cardEyebrow"),
    cardTitle: stringValue("cardTitle"),
    cardDescription: stringValue("cardDescription"),
    emailLabel: stringValue("emailLabel"),
    emailPlaceholder: stringValue("emailPlaceholder"),
    passwordLabel: stringValue("passwordLabel"),
    loginButtonLabel: stringValue("loginButtonLabel"),
    loginPendingLabel: stringValue("loginPendingLabel"),
    securityNote: stringValue("securityNote"),
    footerNote: stringValue("footerNote"),
  };
}

interface LoginContentRow { setting_value: unknown; }

/** Read only the public, organization-scoped copy shown on the sign-in screen. */
export async function getLoginPageContent(): Promise<LoginPageContent> {
  try {
    const sql = getV9Sql();
    const result = await sql`
      SELECT setting_value
      FROM v9.system_settings
      WHERE organization_id = (
        SELECT id FROM v9.organizations
        WHERE slug = 'srikandi-buana' AND status = 'active'
        LIMIT 1
      )
        AND setting_key = 'login_page_content'
        AND visibility = 'public'
      LIMIT 1
    `;
    const rows = rowsFromResult<LoginContentRow>(result);
    return normalizeLoginPageContent(rows[0]?.setting_value);
  } catch (reason) {
    const errorType = reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name) ? reason.name : "UnknownError";
    console.warn("[login-page-content] Defaults used", errorType);
    return DEFAULT_LOGIN_PAGE_CONTENT;
  }
}
