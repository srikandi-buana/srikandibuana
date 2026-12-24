import { serializeJsonLd } from "@/lib/public-jsonld";

/**
 * JsonLd — merender satu blok `<script type="application/ld+json">` di server.
 * SELURUH nilai melewati `serializeJsonLd` (escape `<` → `\u003c`) sehingga konten
 * CMS/DB tidak dapat memecah keluar dari tag script. Komponen tak terlihat oleh
 * pengguna (tanpa dampak visual/a11y).
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
