import { ArrowRight, FileCheck2, Workflow } from "lucide-react";

export interface WorkflowGuideStep {
  title: string;
  detail: string;
  owner?: string;
}

export function WorkflowGuide({
  title,
  summary,
  steps,
  input,
  output,
  note,
}: {
  title: string;
  summary: string;
  steps: WorkflowGuideStep[];
  input: string;
  output: string;
  note?: string;
}) {
  return (
    <section aria-label={`Panduan alur kerja: ${title}`} className="mt-4 overflow-hidden rounded-[18px] border border-[#dfe9df] bg-white shadow-[0_1px_2px_rgba(24,55,34,0.035)]">
      <div className="flex items-start gap-3 border-b border-[#edf1ec] px-4 py-3.5 sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#edf5ed] text-[#17603b]"><Workflow size={17} aria-hidden /></span>
        <div className="min-w-0">
          <div className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-[#62806a]">Panduan proses</div>
          <h2 className="mt-0.5 text-[14px] font-bold text-[#1d3a28]">{title}</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-[#66766b]">{summary}</p>
        </div>
      </div>
      <div className="px-4 py-4 sm:px-5">
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="flex min-w-0 gap-2.5 rounded-xl border border-[#edf1ec] bg-[#fafcf9] p-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#d8e7d8] bg-white text-[11px] font-bold tabular-nums text-[#17603b]">{index + 1}</span>
              <div className="min-w-0">
                <div className="text-[12px] font-bold leading-snug text-[#294532]">{step.title}</div>
                {step.owner ? <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-[#7b8b7f]">{step.owner}</div> : null}
                <p className="mt-1 text-[11px] leading-relaxed text-[#66766b]">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e5ece3] bg-[#f7faf6] p-3">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#64776a]">Input · data yang diperlukan</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#3e5545]">{input}</p>
          </div>
          <div className="rounded-xl border border-[#e5ece3] bg-[#f7faf6] p-3">
            <div className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.13em] text-[#64776a]"><FileCheck2 size={12} aria-hidden />Output · hasil proses</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#3e5545]">{output}</p>
          </div>
        </div>
        {note ? <p className="mt-3 flex items-start gap-1.5 border-t border-[#edf1ec] pt-2.5 text-[10.5px] leading-relaxed text-[#68796d]"><ArrowRight size={12} className="mt-0.5 shrink-0 text-[#b18a31]" aria-hidden /><span>{note}</span></p> : null}
      </div>
    </section>
  );
}
