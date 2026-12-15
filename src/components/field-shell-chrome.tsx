"use client";

import { AppShell } from "@/components/app-shell";
import { SearchProvider } from "@/components/search-dialog";
import type { DemoIdentity } from "@/lib/identity";
import { FIELDS_BY_SLUG, type FieldDef } from "@/config/fields";
import { fieldNav } from "@/config/field-nav";
import type { AppKey } from "@/config/apps";

const FIELD_APP_KEY: Record<string, AppKey> = {
  organisasi: "organisasi",
  pertanian: "pertanian",
  pelatihan: "pelatihan",
  usaha: "usaha",
};

export function FieldShellChrome({
  identity,
  fieldSlug,
  disabledSections = [],
  menuOrder = [],
  children,
}: {
  identity: DemoIdentity;
  fieldSlug: string;
  /** Kunci seksi yang dimatikan lewat Pengatur Fitur Bidang — sembunyikan dari navigasi. */
  disabledSections?: string[];
  /** Susunan menu tersimpan per instance (Template & Duplikasi) — kosong = urutan kode. */
  menuOrder?: string[];
  children: React.ReactNode;
}) {
  const field: FieldDef | undefined = FIELDS_BY_SLUG[fieldSlug];
  const mati = new Set(disabledSections);
  const nav = field
    ? [
        ...fieldNav(field, menuOrder).map((g) => ({
          label: g.label,
          items: g.items
            .filter((i) => {
              const kunci = i.href === field.appHref ? "" : i.href.slice(field.appHref.length + 1);
              return !mati.has(kunci);
            })
            .map((i) => ({ ...i, badge: undefined })),
        })).filter((g) => g.items.length > 0),
        {
          label: "Lintas aplikasi",
          items: [
            { label: "Keuangan", href: "/app/keuangan" },
            { label: "Pengurus", href: "/app/pengurus" },
            { label: "Semua aplikasi", href: "/app" },
          ],
        },
      ]
    : [{ label: "Bidang", items: [{ label: "Peta bidang", href: "/app/bidang" }] }];

  return (
    <>
      <SearchProvider identity={identity}>
        <AppShell
          identity={identity}
          accounts={[]}
          activeApp={field ? FIELD_APP_KEY[fieldSlug] ?? "organisasi" : "organisasi"}
          nav={nav}
          notices={[]}
        >
          {children}
        </AppShell>
      </SearchProvider>
    </>
  );
}
