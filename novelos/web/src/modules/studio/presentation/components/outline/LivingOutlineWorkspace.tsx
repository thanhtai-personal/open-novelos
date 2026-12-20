import { Check, GitBranch, Orbit, Sparkles } from "lucide-react";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { candidateAverageScore, type LivingOutlineSession } from "@/modules/studio/presentation/utils/livingOutlineSession.mjs";

const STATUS_STEPS = ["CANDIDATES_READY", "ROUTE_SELECTED", "ENGINEERING_REVIEW", "APPROVED_TO_SOURCE"] as const;

export function LivingOutlineWorkspace({
  session,
  busy,
  onSelect,
}: {
  session: LivingOutlineSession;
  busy: boolean;
  onSelect: (candidateId: string) => void;
}) {
  const { t } = useUiLanguage();
  const activeStep = Math.max(0, STATUS_STEPS.indexOf(session.status));
  const vectorById = new Map(session.liveVectors.map((vector) => [vector.id, vector]));

  return (
    <div className="grid gap-4 border-t border-slate-800/80 pt-4">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.22em] text-indigo-ink/70">
            <Orbit className="h-3.5 w-3.5" />
            {t("Không gian khả năng đang sống", "Living possibility space")}
            <span className="rounded-full border border-slate-700 px-2 py-0.5 normal-case tracking-normal text-slate-400">NON_CANON</span>
          </div>
          <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-300">{session.currentCausalState}</p>
          <p className="mt-1 text-xs text-slate-500">
            {t("Horizon", "Horizon")}: <span className="text-slate-300">{session.targetHorizon}</span>
          </p>
        </div>
        <ol className="flex items-center gap-1 text-[11px] uppercase tracking-[.12em] text-slate-600" aria-label={t("Tiến trình Living Outline", "Living Outline progress")}>
          {[t("Khám phá", "Explore"), t("Chọn", "Select"), t("Engineering", "Engineer"), t("Duyệt", "Approve")].map((label, index) => (
            <li key={label} className="flex items-center gap-1">
              <span className={`grid h-6 min-w-6 place-items-center rounded-full border px-1 transition-colors duration-300 ${index <= activeStep ? "border-indigo-ink/40 bg-indigo-ink/10 text-indigo-ink" : "border-slate-800 bg-slate-950 text-slate-600"}`}>
                {index < activeStep ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              <span className="hidden xl:inline">{label}</span>
              {index < 3 ? <span className={`h-px w-4 ${index < activeStep ? "bg-indigo-ink/40" : "bg-slate-800"}`} /> : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap gap-2">
        {session.liveVectors.map((vector) => (
          <span key={vector.id} aria-label={`${vector.actor}: ${vector.independentAction}`} className="rounded-full border border-info/15 bg-info/5 px-2.5 py-1 text-[11px] text-info/80">
            {vector.label}
          </span>
        ))}
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        {session.candidates.map((candidate, index) => {
          const selected = session.selectedCandidateId === candidate.id;
          const recommended = session.recommendedCandidateId === candidate.id;
          return (
            <article
              key={candidate.id}
              className={`group relative overflow-hidden rounded-xl border p-4 transition-[border-color,background-color,transform] duration-300 hover:-translate-y-0.5 ${selected ? "border-indigo-ink/45 bg-indigo-ink/[.07]" : "border-slate-800 bg-slate-950/45 hover:border-slate-700"}`}
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-ink/25 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-600">F{String(index + 1).padStart(2, "0")}</span>
                  <h3 className="truncate text-sm font-semibold text-slate-100">{candidate.title}</h3>
                </div>
                <span className="shrink-0 font-mono text-xs text-indigo-ink">{candidateAverageScore(candidate.evaluation).toFixed(1)}</span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {recommended ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-100"><Sparkles className="h-3 w-3" />{t("AI đề xuất", "AI pick")}</span> : null}
                {candidate.independentInitiative ? <span className="rounded-full bg-emerald-300/10 px-2 py-0.5 text-[11px] text-emerald-100">{t("Thế giới giành initiative", "World initiative")}</span> : null}
              </div>

              <p className="mt-3 text-xs leading-5 text-slate-300">{candidate.story}</p>
              <div className="mt-3 border-l border-indigo-ink/25 pl-3">
                <div className="text-[11px] uppercase tracking-[.16em] text-slate-600">{t("Khác biệt cấu trúc", "Structural difference")}</div>
                <p className="mt-1 text-xs leading-5 text-slate-400">{candidate.structuralDifference}</p>
              </div>
              <dl className="mt-3 grid gap-2 text-[11px] leading-4">
                <div><dt className="inline text-slate-600">{t("Vector", "Vectors")}: </dt><dd className="inline text-slate-400">{candidate.vectorIds.map((id) => vectorById.get(id)?.label ?? id).join(" · ")}</dd></div>
                <div><dt className="inline text-slate-600">{t("Residue", "Residue")}: </dt><dd className="inline text-slate-400">{candidate.residue}</dd></div>
              </dl>
              <ActionButton
                size="sm"
                variant={selected ? "success" : recommended ? "warning" : "secondary"}
                disabled={busy || session.status === "ENGINEERING_REVIEW" || session.status === "APPROVED_TO_SOURCE"}
                icon={selected ? <Check className="h-3.5 w-3.5" /> : <GitBranch className="h-3.5 w-3.5" />}
                className="mt-4 w-full"
                onClick={() => onSelect(candidate.id)}
              >
                {selected ? t("Route đã chọn", "Selected route") : t("Chọn future này", "Select this future")}
              </ActionButton>
            </article>
          );
        })}
      </div>

      <div className="rounded-lg border border-slate-800/80 bg-black/15 px-3 py-2 text-xs leading-5 text-slate-500">
        <span className="text-slate-300">{t("Lý do đề xuất", "Recommendation")}: </span>{session.selectionReason}
        <span className="mx-2 text-slate-700">/</span>
        <span className="text-slate-300">{t("Cố ý để sống", "Intentional residue")}: </span>{session.intentionalResidues.join(" · ")}
      </div>
    </div>
  );
}
