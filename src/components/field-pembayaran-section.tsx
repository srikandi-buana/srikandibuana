import type { FieldDef } from "@/config/fields";
import { requireIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { muatAntreanKlaim, muatKanalBayar, muatPesananTerbuka, muatRegisterAktif } from "@/lib/pembayaran-data";
import { PembayaranConsole } from "@/components/pembayaran-console";

export async function FieldPembayaranSection({ field }: { field: FieldDef }) {
  const identity = await requireIdentity(`field:${field.slug}:read`);
  const canManage = can(identity, `field:${field.slug}:manage`);
  const canVerify = can(identity, `field:${field.slug}:business:write`);
  const canClaim = can(identity, "pos:sell") || can(identity, `field:${field.slug}:business:write`);
  const [channels, claims, orders, registers] = await Promise.all([
    muatKanalBayar(identity.organizationId),
    muatAntreanKlaim(identity.organizationId),
    canClaim ? muatPesananTerbuka(identity.organizationId) : Promise.resolve([]),
    canVerify ? muatRegisterAktif(identity.organizationId) : Promise.resolve([]),
  ]);
  return (
    <PembayaranConsole
      canManage={canManage}
      canVerify={canVerify}
      canClaim={canClaim}
      initialChannels={channels}
      initialClaims={claims}
      orderOptions={orders}
      registerOptions={registers}
    />
  );
}
