/**
 * Task queue: the demo runs created in this session, newest first.
 *
 * Selecting a run only changes which run the panels show (read-only viewing);
 * the demo runner keeps driving the latest run.
 */
import { History } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import {
  WORKFLOW_DEFINITIONS,
  getDemoScenario,
} from "@/modules/creative-office/domain/workflow-definitions.mjs";
import type {
  RunOutcome,
  RunStatus,
  WorkflowKind,
} from "@/modules/creative-office/domain/workflow-types.mjs";
import {
  RUN_STATUS_CHIP_CLASS,
  getOutcomeLabel,
  getRunStatusLabel,
} from "./workflow-labels";

export type RunHistoryEntry = {
  id: string;
  kind: WorkflowKind;
  scenarioId: string;
  status: RunStatus;
  outcome: RunOutcome | null;
  createdAt: number;
};

type TaskQueueProps = {
  history: RunHistoryEntry[];
  activeRunId: string | null;
  onSelectRun: (runId: string) => void;
};

export function TaskQueue({ history, activeRunId, onSelectRun }: TaskQueueProps) {
  const { t } = useUiLanguage();
  const entries = [...history].reverse();

  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
        {t("Hàng đợi workflow (phiên này)", "Workflow queue (this session)")}
      </div>
      {entries.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-slate-400">
          {t(
            "Chưa có workflow nào trong phiên này. Các run demo bạn tạo sẽ xuất hiện tại đây để xem lại.",
            "No workflows in this session yet. The demo runs you start will appear here for review.",
          )}
        </p>
      ) : (
        <ol className="mt-3 grid gap-1.5">
          {entries.map((entry) => {
            const definition = WORKFLOW_DEFINITIONS[entry.kind];
            let scenarioLabel = entry.scenarioId;
            try {
              const scenario = getDemoScenario(entry.scenarioId);
              scenarioLabel = t(scenario.labelVi, scenario.labelEn);
            } catch {
              // Keep the raw scenario id when the scenario is unknown.
            }
            const active = entry.id === activeRunId;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onSelectRun(entry.id)}
                  aria-current={active}
                  className={
                    active
                      ? "w-full rounded-lg border border-amber-300/60 bg-amber-300/10 px-3 py-2 text-left"
                      : "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left hover:bg-white/10"
                  }
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-xs font-semibold text-slate-100">
                      {definition ? t(definition.titleVi, definition.titleEn) : entry.kind}
                    </span>
                    <span className={RUN_STATUS_CHIP_CLASS[entry.status]}>
                      {getRunStatusLabel(entry.status, t)}
                    </span>
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                    <span>{scenarioLabel}</span>
                    <span className="tabular-nums">
                      {new Date(entry.createdAt).toLocaleTimeString("vi-VN", { hour12: false })}
                    </span>
                    {getOutcomeLabel(entry.outcome, t) && <span>{getOutcomeLabel(entry.outcome, t)}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
