import type { Metadata } from "next";

type PublicPageMetadataInput = {
  path: `/${string}`;
  title: string;
  description: string;
};

/**
 * Keep canonical URLs and complete social-preview metadata in one contract.
 * Next.js child-segment metadata can replace a parent's nested Open Graph object,
 * so each public page must emit its complete share card rather than only og:url.
 */
export function publicPageMetadata({
  path,
  title,
  description,
}: PublicPageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      siteName: "Srikandi Buana",
      locale: "id_ID",
      title: `${title} | Srikandi Buana`,
      description,
      images: [
        {
          url: "/social/srikandi-buana-1200x630.png",
          width: 1200,
          height: 630,
        },
      ],
    },
  };
}
