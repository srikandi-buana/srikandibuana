import type { FieldDef } from "@/config/fields";
import { requireIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { muatCitraLahan, muatPilihanPetak } from "@/lib/citra-data";
import { CitraConsole } from "@/components/citra-console";

export async function FieldCitraSection({ field }: { field: FieldDef }) {
  const identity = await requireIdentity(`field:${field.slug}:read`);
  const canWrite = can(identity, `field:${field.slug}:data:write`);
  const canManage = can(identity, `field:${field.slug}:manage`);
  const [captures, plots] = await Promise.all([
    muatCitraLahan(identity.organizationId, field.slug),
    muatPilihanPetak(identity.organizationId, field.slug),
  ]);
  return (
    <CitraConsole
      fieldSlug={field.slug}
      canWrite={canWrite}
      canManage={canManage}
      initialCaptures={captures}
      plotOptions={plots}
    />
  );
}
