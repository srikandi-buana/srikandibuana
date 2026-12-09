import { GraduationCap, Briefcase, Wrench } from "lucide-react";
import { Card, CardHeader, Badge } from "@/components/ui";
import type { ProfileCvData } from "@/lib/self-profile";

const EXPERIENCE_KIND_LABELS: Record<string, string> = {
  pekerjaan: "Pekerjaan",
  organisasi: "Organisasi",
  relawan: "Relawan",
  lainnya: "Lainnya",
};

function yearSpan(start: number | null, end: number | null): string {
  const parts = [start, end].filter(Boolean);
  return parts.length ? `${start ?? "?"} – ${end ?? "Sekarang"}` : "";
}

/**
 * Tampilan baca-saja bagian "Tentang" (ringkasan diri, pendidikan, pengalaman,
 * keterampilan). Seluruh pengisian dan perubahan berada di halaman Pengaturan.
 */
export function ProfileCvView({ cv }: { cv: ProfileCvData }) {
  const hasEducation = cv.educations.length > 0;
  const hasExperience = cv.experiences.length > 0;
  const hasSkills = cv.skills.length > 0;

  return (
    <Card>
      <CardHeader
        title="Tentang"
        subtitle="Ringkasan diri, pendidikan, pengalaman, dan keterampilan"
        action={<Badge tone="success">Tersimpan</Badge>}
      />
      <div className="space-y-5 p-4">
        <div>
          <h3 className="mb-1.5 text-[12px] font-semibold text-ink2">Ringkasan diri</h3>
          {cv.summary ? (
            <p className="whitespace-pre-wrap rounded-sb-sm border border-line bg-paper px-3.5 py-3 text-[12.5px] leading-relaxed text-ink2">
              {cv.summary}
            </p>
          ) : (
            <p className="rounded-sb-sm border border-dashed border-line px-3.5 py-3 text-[12px] text-muted">
              Belum ada ringkasan diri. Lengkapi melalui menu Pengaturan.
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
            <GraduationCap size={14} className="text-muted2" /> Pendidikan
          </h3>
          {hasEducation ? (
            <ul className="space-y-2">
              {cv.educations.map((item) => (
                <li key={item.id} className="rounded-sb-sm border border-line px-3.5 py-3">
                  <p className="text-[12.5px] font-semibold text-ink">{item.institution}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {[item.level, item.fieldOfStudy].filter(Boolean).join(" · ")}
                    {yearSpan(item.startYear, item.endYear) ? ` · ${yearSpan(item.startYear, item.endYear)}` : ""}
                  </p>
                  {item.notes ? <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{item.notes}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-sb-sm border border-dashed border-line px-3.5 py-3 text-[12px] text-muted">
              Belum ada data pendidikan. Tambahkan riwayat pendidikan melalui menu Pengaturan.
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
            <Briefcase size={14} className="text-muted2" /> Pengalaman kerja &amp; organisasi
          </h3>
          {hasExperience ? (
            <ul className="space-y-2">
              {cv.experiences.map((item) => (
                <li key={item.id} className="rounded-sb-sm border border-line px-3.5 py-3">
                  <p className="text-[12.5px] font-semibold text-ink">{item.roleTitle || item.organizationName}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {[item.organizationName, EXPERIENCE_KIND_LABELS[item.kind] ?? item.kind]
                      .filter(Boolean)
                      .join(" · ")}
                    {yearSpan(item.startYear, item.endYear) ? ` · ${yearSpan(item.startYear, item.endYear)}` : ""}
                  </p>
                  {item.description ? (
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{item.description}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-sb-sm border border-dashed border-line px-3.5 py-3 text-[12px] text-muted">
              Belum ada data pengalaman. Tambahkan riwayat pekerjaan, organisasi, atau kegiatan relawan
              melalui menu Pengaturan.
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink2">
            <Wrench size={14} className="text-muted2" /> Keterampilan
          </h3>
          {hasSkills ? (
            <div className="flex flex-wrap gap-1.5">
              {cv.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-[11.5px] font-semibold text-primary-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="rounded-sb-sm border border-dashed border-line px-3.5 py-3 text-[12px] text-muted">
              Belum ada keterampilan tersimpan.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
