/**
 * Skema tata letak dashboard (Dashboard Builder — "Tata Letak Beranda").
 * Murni data + fungsi normalisasi (tanpa kueri) agar dapat diuji statis.
 *
 * Satu tata letak = satu baris tersimpan per (dashboard domain, peran) yang
 * mengatur kanvas widget Beranda Aplikasi: widget dashboard domain (audience),
 * widget Beranda (launcher), dan widget bebas (kartu tautan kustom). Widget
 * yang tidak tercantum pada `order` disembunyikan. Layout hanya mengatur
 * tampilan — kueri data dan pembatasan akses tetap diperiksa di server per
 * widget; widget bebas hanyalah kartu tautan, bukan kueri bebas.
 */
import { DASHBOARDS } from "@/lib/dashboard-spec";
import { LAUNCHER_WIDGETS } from "@/lib/launcher-layout-schema";

export interface CustomWidget {
  id: string;
  label: string;
  description: string;
  href: string;
}

export interface DashboardLayoutSettings {
  schemaVersion: 1;
  revision: number;
  columns: 1 | 2;
  /** Kunci widget yang TAMPIL, berurutan (widget tersembunyi tidak tercantum). */
  order: string[];
  customWidgets: CustomWidget[];
}

export type DashboardLayoutSource = "tersimpan" | "dasar-organisasi" | "bawaan-sistem";

export interface DashboardWidgetOption {
  key: string;
  label: string;
  kind: "audience" | "launcher";
}

export interface DashboardDomainOption {
  key: string;
  label: string;
  widgets: DashboardWidgetOption[];
}

export const LAUNCHER_WIDGET_IDS: readonly string[] = LAUNCHER_WIDGETS.map(([id]) => id);

export const MAX_CUSTOM_WIDGETS = 12;

export function audienceWidgetIds(domain: string): string[] {
  const spec = DASHBOARDS.find((dashboard) => dashboard.audience === domain);
  return spec ? spec.widgets.map((widget) => widget.key) : [];
}

export function dashboardLayoutDomains(): DashboardDomainOption[] {
  return DASHBOARDS.map((spec) => ({
    key: spec.audience,
    label: spec.audienceLabel,
    widgets: [
      ...spec.widgets.map((widget) => ({ key: widget.key, label: widget.title, kind: "audience" as const })),
      ...LAUNCHER_WIDGETS.map(([id, label]) => ({ key: id, label, kind: "launcher" as const })),
    ],
  }));
}

export const DASHBOARD_LAYOUT_DOMAIN_KEYS: readonly string[] = DASHBOARDS.map((spec) => spec.audience);

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super User (Pendiri)",
  platform_admin: "Administrator Platform",
  organization_admin: "Administrator Organisasi",
  chair: "Ketua",
  secretary: "Sekretaris",
  treasurer: "Bendahara",
  field_coordinator: "Koordinator Bidang",
  field_staff: "Staf Bidang",
  cashier: "Kasir POS",
  member: "Anggota",
  government_viewer: "Akses Pemerintah",
  ngo_viewer: "Akses Mitra Program",
  partner_viewer: "Akses Mitra Usaha",
};

const roleKeysFromDashboards = (): string[] => {
  const keys = new Set<string>(["super_admin"]);
  for (const spec of DASHBOARDS) {
    for (const role of spec.roles) keys.add(role);
  }
  return [...keys].sort();
};

export const DASHBOARD_ROLE_KEYS: readonly string[] = roleKeysFromDashboards();

export const DASHBOARD_ROLE_OPTIONS: { key: string; label: string }[] = DASHBOARD_ROLE_KEYS.map((key) => ({
  key,
  label: ROLE_LABEL[key] ?? key,
}));

export function tautanSah(href: string): boolean {
  if (href.length > 300) return false;
  return /^\/app(\/|#|$)/.test(href) || /^https:\/\/[^\s]+$/.test(href);
}

export function customWidgetSah(value: unknown): value is CustomWidget {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,38}$/.test(record.id)) return false;
  if (typeof record.label !== "string") return false;
  const label = record.label.trim();
  if (label.length < 1 || label.length > 60) return false;
  if (typeof record.description !== "string" || record.description.length > 140) return false;
  if (typeof record.href !== "string" || !tautanSah(record.href)) return false;
  return true;
}

function builtinWidgetIds(domain: string): Set<string> {
  return new Set([...audienceWidgetIds(domain), ...LAUNCHER_WIDGET_IDS]);
}

/**
 * Normalisasi defensif untuk nilai tersimpan. `order` kosong/tidak sah =
 * semua widget bawaan tampil (widget bebas mengikuti di belakang). Kunci
 * tak dikenal dan duplikat dibuang; widget bebas maksimal
 * {@link MAX_CUSTOM_WIDGETS} dan tidak boleh bertabrakan dengan widget bawaan.
 */
export function normalizeDashboardLayout(value: unknown, domain: string): DashboardLayoutSettings {
  const source = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const builtin = builtinWidgetIds(domain);
  const customWidgets: CustomWidget[] = [];
  const customIds = new Set<string>();
  const rawCustom = Array.isArray(source.customWidgets) ? source.customWidgets : [];
  for (const item of rawCustom) {
    if (customWidgets.length >= MAX_CUSTOM_WIDGETS) break;
    if (!customWidgetSah(item)) continue;
    if (customIds.has(item.id) || builtin.has(item.id)) continue;
    customIds.add(item.id);
    customWidgets.push({
      id: item.id,
      label: item.label.trim(),
      description: item.description.trim(),
      href: item.href,
    });
  }
  const valid = new Set([...builtin, ...customIds]);
  const order: string[] = [];
  const seen = new Set<string>();
  const rawOrder = Array.isArray(source.order) ? source.order : [];
  for (const key of rawOrder) {
    if (typeof key !== "string" || !valid.has(key) || seen.has(key)) continue;
    seen.add(key);
    order.push(key);
  }
  const fallbackOrder = [...LAUNCHER_WIDGET_IDS, ...audienceWidgetIds(domain), ...customWidgets.map((widget) => widget.id)];
  return {
    schemaVersion: 1,
    revision:
      Number.isSafeInteger(source.revision) && Number(source.revision) >= 0 ? Number(source.revision) : 0,
    columns: source.columns === 1 ? 1 : 2,
    order: order.length ? order : fallbackOrder,
    customWidgets,
  };
}

/**
 * Penyelesaian tata letak efektif untuk (domain, peran): baris per peran →
 * baris bawaan domain → susunan dasar organisasi (launcher_layout lama) →
 * bawaan sistem. `rows` memakai kunci `${domain}|${role}` ('' = bawaan domain).
 */
export function resolveDashboardLayout(
  rows: ReadonlyMap<string, DashboardLayoutSettings> | Map<string, DashboardLayoutSettings>,
  domain: string,
  role: string,
  legacy?: { columns: 1 | 2; order: readonly string[] } | null,
): { settings: DashboardLayoutSettings; source: DashboardLayoutSource } {
  const saved = (role ? rows.get(`${domain}|${role}`) : undefined) ?? rows.get(`${domain}|`);
  if (saved) return { settings: saved, source: "tersimpan" };
  if (legacy) {
    const launcherOrder = legacy.order.filter((key) => (LAUNCHER_WIDGET_IDS as readonly string[]).includes(key));
    return {
      settings: normalizeDashboardLayout(
        {
          schemaVersion: 1,
          revision: 0,
          columns: legacy.columns,
          order: [...launcherOrder, ...audienceWidgetIds(domain)],
          customWidgets: [],
        },
        domain,
      ),
      source: "dasar-organisasi",
    };
  }
  return { settings: normalizeDashboardLayout(null, domain), source: "bawaan-sistem" };
}
