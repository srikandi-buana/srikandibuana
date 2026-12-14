import { requireIdentity } from "@/lib/session";
import { FieldShellChrome } from "@/components/field-shell-chrome";
import { disabledSectionsSet } from "@/lib/field-modules";

export default async function BidangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ field: string }>;
}) {
  const { field } = await params;
  const identity = await requireIdentity(`field:${field}:read`);
  const mati = await disabledSectionsSet(identity.organizationId, field);

  return (
    <FieldShellChrome identity={identity} fieldSlug={field} disabledSections={[...mati]}>
      {children}
    </FieldShellChrome>
  );
}
