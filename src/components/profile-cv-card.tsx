"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, Plus, Save, Sparkles, Trash2, Briefcase, Wrench } from "lucide-react";
import { Card, CardHeader, Badge } from "@/components/ui";
import { Btn, Field, TextInput, TextArea, Select } from "@/components/act";
import { saveProfileCv } from "@/app/actions/profile-cv";
import type { ProfileCvData } from "@/lib/self-profile";

type EducationDraft = {
  key: string;
  institution: string;
  level: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
  notes: string;
};

type ExperienceDraft = {
  key: string;
  organizationName: string;
  roleTitle: string;
  kind: string;
  description: string;
  startYear: string;
  endYear: string;
};

const EXPERIENCE_KIND_LABELS: Record<string, string> = {
  pekerjaan: "Pekerjaan",
  organisasi: "Organisasi",
  relawan: "Relawan",
  lainnya: "Lainnya",
};

function draftKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

function toEducationDraft(item: ProfileCvData["educations"][number]): EducationDraft {
  return {
    key: draftKey(),
    institution: item.institution,
    level: item.level,
    fieldOfStudy: item.fieldOfStudy,
    startYear: item.startYear ? String(item.startYear) : "",
    endYear: item.endYear ? String(item.endYear) : "",
    notes: item.notes,
  };
}

function toExperienceDraft(item: ProfileCvData["experiences"][number]): ExperienceDraft {
  return {
    key: draftKey(),
    organizationName: item.organizationName,
    roleTitle: item.roleTitle,
    kind: item.kind,
    description: item.description,
    startYear: item.startYear ? String(item.startYear) : "",
    endYear: item.endYear ? String(item.endYear) : "",
  };
}

export function ProfileCvCard({ cv }: { cv: ProfileCvData }) {
  const router = useRouter();
  const [summary, setSummary] = useState(cv.summary);
  const [educations, setEducations] = useState<EducationDraft[]>(() => cv.educations.map(toEducationDraft));
  const [experiences, setExperiences] = useState<ExperienceDraft[]>(() => cv.experiences.map(toExperienceDraft));
  const [skills, setSkills] = useState<string[]>(() => [...cv.skills]);
  const [skillInput, setSkillInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const dirty = useMemo(() => {
    const snapshot = JSON.stringify({
      summary: cv.summary,
      educations: cv.educations.map((item) => [item.institution, item.level, item.fieldOfStudy, item.startYear, item.endYear, item.notes]),
      experiences: cv.experiences.map((item) => [item.organizationName, item.roleTitle, item.kind, item.description, item.startYear, item.endYear]),
      skills: cv.skills,
    });
    const current = JSON.stringify({
      summary,
      educations: educations.map((item) => [item.institution, item.level, item.fieldOfStudy, item.startYear || null, item.endYear || null, item.notes]),
      experiences: experiences.map((item) => [item.organizationName, item.roleTitle, item.kind, item.description, item.startYear || null, item.endYear || null]),
      skills,
    });
    return snapshot !== current;
  }, [summary, educations, experiences, skills, cv]);

  // Konfirmasi saat meninggalkan halaman dengan perubahan yang belum disimpan.
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  function addEducation() {
    setError(null);
    setEducations((items) => [...items, { key: draftKey(), institution: "", level: "", fieldOfStudy: "", startYear: "", endYear: "", notes: "" }]);
  }

  function updateEducation(key: string, patch: Partial<EducationDraft>) {
    setEducations((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function addExperience() {
    setError(null);
    setExperiences((items) => [...items, { key: draftKey(), organizationName: "", roleTitle: "", kind: "pekerjaan", description: "", startYear: "", endYear: "" }]);
  }

  function updateExperience(key: string, patch: Partial<ExperienceDraft>) {
    setExperiences((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function addSkill() {
    const label = skillInput.trim().replace(/\s+/g, " ");
    if (!label) return;
    if (skills.includes(label) || skills.length >= 30) return;
    setSkills((items) => [...items, label]);
    setSkillInput("");
  }

  async function save() {
    if (pending) return;
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await saveProfileCv({
        summary,
        educations: educations
          .filter((item) => item.institution.trim())
          .map((item) => ({
            institution: item.institution,
            level: item.level,
            fieldOfStudy: item.fieldOfStudy,
            startYear: item.startYear ? Number(item.startYear) : null,
            endYear: item.endYear ? Number(item.endYear) : null,
            notes: item.notes,
          })),
        experiences: experiences
          .filter((item) => item.organizationName.trim())
          .map((item) => ({
            organizationName: item.organizationName,
            roleTitle: item.roleTitle,
            kind: item.kind,
            description: item.description,
            startYear: item.startYear ? Number(item.startYear) : null,
            endYear: item.endYear ? Number(item.endYear) : null,
          })),
        skills,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      router.refresh();
    } catch {
      setError("Data diri belum dapat disimpan. Periksa koneksi lalu coba kembali.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Tentang"
        subtitle="Ringkasan diri, pendidikan, pengalaman, dan keterampilan"
        action={dirty ? <Badge tone="warning">Belum disimpan</Badge> : <Badge tone="success">Tersimpan</Badge>}
      />
      <div className="space-y-5 p-4">
        <Field label="Ringkasan diri" hint="Gambaran singkat tentang Anda — maksimal 2000 karakter">
          {(id) => (
            <TextArea
              id={id}
              value={summary}
              maxLength={2000}
              rows={4}
              onChange={(e) => { setSummary(e.target.value); setMessage(null); setError(null); }}
            />
          )}
        </Field>

        <div id="cv-pendidikan" className="scroll-mt-24">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
              <GraduationCap size={15} /> Pendidikan
            </div>
            <Btn variant="outline" size="sm" icon={<Plus size={13} />} onClick={addEducation}>
              Tambah pendidikan
            </Btn>
          </div>
          {educations.length === 0 ? (
            <p className="rounded-sb-sm border border-dashed border-line bg-paper px-3 py-2.5 text-[11.5px] text-muted">
              Belum ada data pendidikan. Tambahkan riwayat pendidikan Anda.
            </p>
          ) : (
            <div className="space-y-3">
              {educations.map((item) => (
                <div key={item.key} className="rounded-sb-sm border border-line bg-paper p-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Field label="Institusi" required>
                      {(id) => <TextInput id={id} value={item.institution} maxLength={160} onChange={(e) => updateEducation(item.key, { institution: e.target.value })} />}
                    </Field>
                    <Field label="Jenjang (mis. S1)">
                      {(id) => <TextInput id={id} value={item.level} maxLength={40} onChange={(e) => updateEducation(item.key, { level: e.target.value })} />}
                    </Field>
                    <Field label="Jurusan/bidang">
                      {(id) => <TextInput id={id} value={item.fieldOfStudy} maxLength={120} onChange={(e) => updateEducation(item.key, { fieldOfStudy: e.target.value })} />}
                    </Field>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Mulai">
                        {(id) => <TextInput id={id} value={item.startYear} maxLength={4} inputMode="numeric" placeholder="2018" onChange={(e) => updateEducation(item.key, { startYear: e.target.value })} />}
                      </Field>
                      <Field label="Selesai">
                        {(id) => <TextInput id={id} value={item.endYear} maxLength={4} inputMode="numeric" placeholder="2022" onChange={(e) => updateEducation(item.key, { endYear: e.target.value })} />}
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Catatan">
                        {(id) => <TextInput id={id} value={item.notes} maxLength={500} onChange={(e) => updateEducation(item.key, { notes: e.target.value })} />}
                      </Field>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <Btn variant="ghost" size="sm" icon={<Trash2 size={13} />} onClick={() => setEducations((items) => items.filter((row) => row.key !== item.key))}>
                      Hapus
                    </Btn>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div id="cv-pengalaman" className="scroll-mt-24">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
              <Briefcase size={15} /> Pengalaman kerja &amp; organisasi
            </div>
            <Btn variant="outline" size="sm" icon={<Plus size={13} />} onClick={addExperience}>
              Tambah pengalaman
            </Btn>
          </div>
          {experiences.length === 0 ? (
            <p className="rounded-sb-sm border border-dashed border-line bg-paper px-3 py-2.5 text-[11.5px] text-muted">
              Belum ada data pengalaman. Tambahkan riwayat pekerjaan, organisasi, atau kegiatan relawan.
            </p>
          ) : (
            <div className="space-y-3">
              {experiences.map((item) => (
                <div key={item.key} className="rounded-sb-sm border border-line bg-paper p-3">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Field label="Instansi/organisasi" required>
                      {(id) => <TextInput id={id} value={item.organizationName} maxLength={160} onChange={(e) => updateExperience(item.key, { organizationName: e.target.value })} />}
                    </Field>
                    <Field label="Peran/jabatan">
                      {(id) => <TextInput id={id} value={item.roleTitle} maxLength={120} onChange={(e) => updateExperience(item.key, { roleTitle: e.target.value })} />}
                    </Field>
                    <Field label="Jenis">
                      {(id) => (
                        <Select id={id} value={item.kind} onChange={(e) => updateExperience(item.key, { kind: e.target.value })}>
                          {Object.entries(EXPERIENCE_KIND_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="Mulai">
                        {(id) => <TextInput id={id} value={item.startYear} maxLength={4} inputMode="numeric" placeholder="2019" onChange={(e) => updateExperience(item.key, { startYear: e.target.value })} />}
                      </Field>
                      <Field label="Selesai">
                        {(id) => <TextInput id={id} value={item.endYear} maxLength={4} inputMode="numeric" placeholder="kosong = sekarang" onChange={(e) => updateExperience(item.key, { endYear: e.target.value })} />}
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Deskripsi">
                        {(id) => <TextArea id={id} value={item.description} maxLength={1000} rows={2} onChange={(e) => updateExperience(item.key, { description: e.target.value })} />}
                      </Field>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <Btn variant="ghost" size="sm" icon={<Trash2 size={13} />} onClick={() => setExperiences((items) => items.filter((row) => row.key !== item.key))}>
                      Hapus
                    </Btn>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div id="cv-keterampilan" className="scroll-mt-24">
          <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
            <Wrench size={15} /> Keterampilan
          </div>
          <div className="flex flex-wrap gap-1.5">
            {skills.map((label) => (
              <button
                key={label}
                type="button"
                aria-label={`Hapus keterampilan ${label}`}
                onClick={() => setSkills((items) => items.filter((item) => item !== label))}
                className="min-h-[30px] rounded-full border border-primary-600 bg-primary-600 px-3 text-[11.5px] font-semibold text-white"
              >
                {label} <span aria-hidden>×</span>
              </button>
            ))}
            {skills.length === 0 ? (
              <p className="text-[11.5px] text-muted">Belum ada keterampilan tersimpan.</p>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <TextInput
              value={skillInput}
              maxLength={60}
              placeholder="mis. Pengolahan data"
              className="max-w-[240px]"
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSkill();
                }
              }}
            />
            <Btn variant="outline" size="sm" icon={<Plus size={13} />} onClick={addSkill}>
              Tambah
            </Btn>
          </div>
        </div>

        {error ? <p className="rounded-sb-sm border border-[var(--sb-danger)] bg-[var(--sb-danger-bg)] px-3 py-2 text-[12px] text-[var(--sb-danger)]" role="alert">{error}</p> : null}
        {message ? <p className="rounded-sb-sm border border-[var(--sb-success)] bg-[var(--sb-success-bg)] px-3 py-2 text-[12px] text-[var(--sb-success)]" role="status">{message}</p> : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Btn variant="primary" icon={<Save size={14} />} onClick={() => void save()} disabled={!dirty || pending} loading={pending}>
            Simpan perubahan
          </Btn>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted2">
            <Sparkles size={13} /> Data ini hanya terlihat oleh Anda dan pengurus yang berwenang.
          </span>
        </div>
      </div>
    </Card>
  );
}
