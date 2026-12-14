import { requireIdentity } from "@/lib/session";
import { FieldShellChrome } from "@/components/field-shell-chrome";
import { disabledSectionsSet } from "@/lib/field-modules";
import { menuOrderFor } from "@/lib/application-menus";

export default async function BidangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ field: string }>;
}) {
  const { field } = await params;
  const identity = await requireIdentity(`field:${field}:read`);
  const [mati, urutan] = await Promise.all([
    disabledSectionsSet(identity.organizationId, field),
    menuOrderFor(identity.organizationId, field),
  ]);

  return (
    <FieldShellChrome identity={identity} fieldSlug={field} disabledSections={[...mati]} menuOrder={urutan}>
      {children}
    </FieldShellChrome>
  );
}
