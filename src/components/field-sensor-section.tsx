import type { FieldDef } from "@/config/fields";
import { requireIdentity } from "@/lib/session";
import { can } from "@/lib/identity";
import { muatRingkasanSensor } from "@/lib/sensor-data";
import { SensorConsole } from "@/components/sensor-console";

export async function FieldSensorSection({ field }: { field: FieldDef }) {
  const identity = await requireIdentity(`field:${field.slug}:read`);
  const canManage = can(identity, `field:${field.slug}:manage`);
  const devices = await muatRingkasanSensor(identity.organizationId, field.slug);
  return <SensorConsole fieldSlug={field.slug} canManage={canManage} initialDevices={devices} />;
}
