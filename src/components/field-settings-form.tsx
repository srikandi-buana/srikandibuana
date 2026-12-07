"use client";

import { RichTextEditor } from "@/components/rich-text-editor";

import { useActionState } from "react";
import { saveFieldSettings } from "@/app/actions/field-settings";

export function FieldSettingsForm({ field, name, shortName, mandate, version }: {
  field: string; name: string; shortName: string; mandate: string; version: string;
}) {
  const [state, action, pending] = useActionState(saveFieldSettings, { message: "" });
  return <form action={action} className="space-y-3 p-4">
    <input type="hidden" name="field_key" value={field} />
    <input type="hidden" name="version" value={version} />
    <label className="block text-sm">Nama resmi<input name="name" defaultValue={name} required minLength={3} maxLength={200} className="sb-input mt-1" /></label>
    <label className="block text-sm">Nama singkat<input name="short_name" defaultValue={shortName} required minLength={2} maxLength={80} className="sb-input mt-1" /></label>
    <label className="block text-sm">Mandat<RichTextEditor name="mandate" defaultValue={mandate} required minLength={3} maxLength={5000} className="w-full"  /></label>
    <p className="text-xs text-muted">Perubahan ini tidak mengubah unit, role, koordinator, atau status aktif aplikasi.</p>
    <button type="submit" className="sb-btn sb-btn-primary" disabled={pending}>{pending ? "Menyimpan…" : "Simpan pengaturan"}</button>
    <p role="status" className="text-sm text-muted">{state.message}</p>
  </form>;
}
