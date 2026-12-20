/**
 * Dashboard overlay for the Creative Office Simulator.
 *
 * Thin shell: it starts runs, drives playback and submits author decisions
 * through the demo runner, and renders whatever state the Workflow Engine
 * reports. It never decides workflow rules itself.
 */
import { useState, type RefObject } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  FilePlus2,
  GitBranch,
  ListChecks,
  Package,
  Pause,
  PencilLine,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import type { DemoRunner } from "@/modules/creative-office/adapters/demo-workflow-adapter.mjs";
import {
  getLifecycleReport,
} from "@/modules/creative-office/domain/workflow-engine.mjs";
import {
  WORKFLOW_DEFINITIONS,
  getDemoScenario,
  getDemoScenariosForKind,
} from "@/modules/creative-office/domain/workflow-definitions.mjs";
import type { WorkflowSnapshot } from "@/modules/creative-office/domain/workflow-store.mjs";
import {
  ARTIFACT_LIFECYCLE,
  AUTHOR_DECISION,
  MAX_GATE_REWORK_ATTEMPTS,
  WORKFLOW_KIND,
  type WorkflowKind,
} from "@/modules/creative-office/domain/workflow-types.mjs";
import { getOfficeRoom } from "@/modules/creative-office/domain/office-rooms.mjs";
import {
  RUN_STATUS_CHIP_CLASS,
  STEP_STATUS_CHIP_CLASS,
  getDecisionTypeLabel,
  getEventLabel,
  getOutcomeLabel,
  getRoleLabel,
  getRunStatusLabel,
  getStepStageLabel,
  getStepStatusLabel,
} from "./workflow-labels";

type OfficeDashboardProps = {
  runner: DemoRunner;
  snapshot: WorkflowSnapshot;
  onSelectStep: (stepId: string | null) => void;
  /** Ref attached to the author-gate panel so the canvas can scroll it into view. */
  gatePanelRef?: RefObject<HTMLDivElement | null>;
  /** Gamified sound toggle (shown when the handler is given). */
  soundEnabled?: boolean;
  onToggleSound?: () => void;
};

const KIND_ICONS: Record<WorkflowKind, typeof FilePlus2> = {
  [WORKFLOW_KIND.WRITE]: FilePlus2,
  [WORKFLOW_KIND.REVISE]: PencilLine,
  [WORKFLOW_KIND.OUTLINE]: GitBranch,
};

const SPEEDS = [1, 2, 4] as const;

export function OfficeDashboard({
  runner,
  snapshot,
  onSelectStep,
  gatePanelRef,
  soundEnabled = false,
  onToggleSound,
}: OfficeDashboardProps) {
  const { t } = useUiLanguage();
  const [selectedKind, setSelectedKind] = useState<WorkflowKind>(WORKFLOW_KIND.WRITE);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    () => getDemoScenariosForKind(WORKFLOW_KIND.WRITE)[0]?.id ?? "",
  );
  const [gateNote, setGateNote] = useState("");

  const run = snapshot.run;
  const scenarios = getDemoScenariosForKind(selectedKind);
  const selectedScenario = scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? scenarios[0];
  // The runner drives only the latest run; playback and gate decisions are
  // live only while the viewed run is the one the runner is driving.
  const isLiveRun = run !== null && runner.getActiveRunId() === run.id;
  const hasActiveRun = run !== null;
  const isTerminal =
    run !== null && (run.status === "COMPLETED" || run.status === "BLOCKED" || run.status === "FAILED");
  const progress = run
    ? Math.round(((run.summary.completed + run.summary.skipped) / Math.max(1, run.summary.total)) * 100)
    : 0;
  const lifecycle = run ? getLifecycleReport(run) : null;

  const handleKindChange = (kind: WorkflowKind) => {
    setSelectedKind(kind);
    const first = getDemoScenariosForKind(kind)[0];
    setSelectedScenarioId(first?.id ?? "");
  };

  const handleStart = () => {
    if (!selectedScenario) return;
    runner.start(selectedKind, selectedScenario.id);
    setGateNote("");
  };

  const handleGateDecision = (decision: (typeof AUTHOR_DECISION)[keyof typeof AUTHOR_DECISION]) => {
    if (!snapshot.pendingGate) return;
    runner.submitAuthorDecision(snapshot.pendingGate.stepId, decision, gateNote.trim() || null);
    setGateNote("");
  };

  const soundToggle = onToggleSound ? (
    <button
      type="button"
      onClick={onToggleSound}
      aria-pressed={soundEnabled}
      aria-label={t("Bật/tắt âm thanh", "Toggle sound")}
      title={t("Âm thanh", "Sound")}
      className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/15 px-2.5 text-xs font-semibold text-slate-100 hover:bg-white/10"
    >
      {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </button>
  ) : null;

  return (
    <div className="border-b border-white/10 bg-[#172329] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-100">
            {t("Mô phỏng quy trình sáng tác", "Creative workflow simulator")}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Workflow Engine quyết định từng bước; văn phòng chỉ trình diễn trạng thái thật.",
              "The Workflow Engine decides every step; the office only presents real state.",
            )}
          </p>
        </div>
        {run && (
          <span className={RUN_STATUS_CHIP_CLASS[run.status]}>{getRunStatusLabel(run.status, t)}</span>
        )}
      </div>

      {/* (a) Workflow picker */}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Chọn workflow", "Choose a workflow")}>
          {(Object.keys(WORKFLOW_DEFINITIONS) as WorkflowKind[]).map((kind) => {
            const definition = WORKFLOW_DEFINITIONS[kind];
            const Icon = KIND_ICONS[kind];
            const active = kind === selectedKind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => handleKindChange(kind)}
                aria-pressed={active}
                className={
                  active
                    ? "inline-flex min-h-10 items-center gap-2 rounded-md bg-amber-300 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-200"
                    : "inline-flex min-h-10 items-center gap-2 rounded-md border border-white/15 px-3 text-xs font-semibold text-slate-100 hover:bg-white/10"
                }
              >
                <Icon className="h-4 w-4" />
                {t(definition.titleVi, definition.titleEn)}
              </button>
            );
          })}
        </div>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-slate-400">
          {t("Kịch bản demo", "Demo scenario")}
          <select
            value={selectedScenario?.id ?? ""}
            onChange={(event) => setSelectedScenarioId(event.target.value)}
            className="min-h-10 w-full min-w-56 rounded-md border border-white/15 bg-[#101820] px-2 text-xs text-slate-100"
          >
            {scenarios.map((scenario) => (
              <option key={scenario.id} value={scenario.id}>
                {t(scenario.labelVi, scenario.labelEn)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={handleStart}
          disabled={!selectedScenario}
          className="inline-flex min-h-10 items-center gap-2 rounded-md bg-emerald-300 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Play className="h-4 w-4" />
          {t("Chạy workflow", "Run workflow")}
        </button>
      </div>
      {selectedScenario && (
        <p className="mt-2 text-xs text-slate-400">{t(selectedScenario.descriptionVi, selectedScenario.descriptionEn)}</p>
      )}

      {/* (b) Playback */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (snapshot.playback.paused ? runner.resume() : runner.pause())}
          disabled={!hasActiveRun || !isLiveRun || isTerminal}
          className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/15 px-3 text-xs font-semibold text-slate-100 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {snapshot.playback.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {snapshot.playback.paused ? t("Tiếp tục", "Resume") : t("Tạm dừng", "Pause")}
        </button>
        <div className="flex items-center gap-1" role="group" aria-label={t("Tốc độ mô phỏng", "Simulation speed")}>
          <FastForward className="h-4 w-4 text-slate-400" aria-hidden="true" />
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              onClick={() => runner.setSpeed(speed)}
              disabled={!hasActiveRun || !isLiveRun || isTerminal}
              aria-pressed={snapshot.playback.speed === speed}
              className={
                snapshot.playback.speed === speed
                  ? "inline-flex min-h-9 items-center rounded-md bg-amber-300 px-2.5 text-xs font-semibold text-slate-950"
                  : "inline-flex min-h-9 items-center rounded-md border border-white/15 px-2.5 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
              }
            >
              {speed}x
            </button>
          ))}
        </div>
        {soundToggle}
        {snapshot.playback.paused && (
          <span className="text-xs text-amber-200">{t("Đã tạm dừng", "Paused")}</span>
        )}
        {hasActiveRun && !isLiveRun && (
          <span className="text-xs text-slate-400">
            {t("Đang xem một run cũ — điều khiển phát lại chỉ áp dụng cho run hiện tại.", "Viewing a past run — playback controls apply to the current run only.")}
          </span>
        )}
      </div>

      {/* (c) Run status line */}
      <div className="mt-3" aria-live="polite">
        {run ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span className="min-w-0">
                {t(run.titleVi, run.titleEn)}
                {" · "}
                {(() => {
                  try {
                    const scenario = getDemoScenario(run.scenarioId);
                    return t(scenario.labelVi, scenario.labelEn);
                  } catch {
                    return run.scenarioId;
                  }
                })()}
                {getOutcomeLabel(run.outcome, t) ? ` · ${getOutcomeLabel(run.outcome, t)}` : ""}
              </span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-amber-300 transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                {t("Hoàn tất", "Completed")}: <strong className="text-slate-200">{run.summary.completed}</strong>
              </span>
              <span>
                {t("Bỏ qua", "Skipped")}: <strong className="text-slate-200">{run.summary.skipped}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5 text-red-300" aria-hidden="true" />
                {t("Bị chặn", "Blocked")}: <strong className="text-slate-200">{run.summary.blocked}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <XCircle className="h-3.5 w-3.5 text-red-300" aria-hidden="true" />
                {t("Lỗi", "Failed")}: <strong className="text-slate-200">{run.summary.failed}</strong>
              </span>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-400">
            {t("Chưa có workflow nào đang chạy. Chọn một workflow và kịch bản rồi bấm “Chạy workflow”.", "No workflow is running yet. Pick a workflow and scenario, then press “Run workflow”.")}
          </p>
        )}
      </div>

      {/* (e) Author gate panel */}
      {snapshot.pendingGate && run && (
        <div
          ref={gatePanelRef}
          tabIndex={-1}
          className="mt-4 rounded-lg border border-violet-400/40 bg-violet-400/10 p-3 focus:outline-none focus:ring-2 focus:ring-violet-300"
          role="region"
          aria-label={t("Cổng duyệt của tác giả", "Author gate")}
        >
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-violet-200">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {t("Cần quyết định của tác giả", "Author decision required")}
          </div>
          <p className="mt-1 text-xs text-slate-300">
            {getDecisionTypeLabel(snapshot.pendingGate.decisionType, t)}
            {" · "}
            {t("Mục tiêu", "Target")}: {snapshot.pendingGate.targetRef}
            {snapshot.pendingGate.reworkAttempts > 0 &&
              ` · ${t("Đã yêu cầu sửa", "Change requests")}: ${snapshot.pendingGate.reworkAttempts}/${MAX_GATE_REWORK_ATTEMPTS}`}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Workflow đã dừng tại đây và sẽ không tự tiếp tục. Quyết định của bạn là cuối cùng.",
              "The workflow has stopped here and will not continue on its own. Your decision is final.",
            )}
          </p>
          {isLiveRun ? (
            <>
              <label className="mt-3 flex flex-col gap-1 text-xs text-slate-400">
                {t("Ghi chú cho quyết định (tùy chọn)", "Note for the decision (optional)")}
                <input
                  type="text"
                  value={gateNote}
                  onChange={(event) => setGateNote(event.target.value)}
                  placeholder={t("Ví dụ: duyệt, nhưng cần rà lại đoạn mở đầu", "e.g. approved, but re-check the opening")}
                  className="min-h-9 rounded-md border border-white/15 bg-[#101820] px-2 text-xs text-slate-100 placeholder:text-slate-500"
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleGateDecision(AUTHOR_DECISION.APPROVE)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md bg-emerald-300 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-200"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t("Duyệt", "Approve")}
                </button>
                <button
                  type="button"
                  onClick={() => handleGateDecision(AUTHOR_DECISION.REQUEST_CHANGES)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md border border-amber-300/50 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-300/10"
                >
                  <AlertTriangle className="h-4 w-4" />
                  {t("Yêu cầu sửa", "Request changes")}
                </button>
                <button
                  type="button"
                  onClick={() => handleGateDecision(AUTHOR_DECISION.REJECT)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md border border-red-400/50 px-3 text-xs font-semibold text-red-300 hover:bg-red-400/10"
                >
                  <XCircle className="h-4 w-4" />
                  {t("Từ chối", "Reject")}
                </button>
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              {t("Đang xem một run cũ — quay lại run hiện tại để quyết định.", "Viewing a past run — return to the current run to decide.")}
            </p>
          )}
        </div>
      )}

      {/* (d) Step list */}
      {run && (
        <div className="mt-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            {t("Các bước", "Steps")}
          </div>
          <ol className="mt-2 grid gap-1.5">
            {run.steps.map((step, index) => {
              const room = getOfficeRoom(step.roomId);
              const selected = snapshot.selectedStepId === step.id;
              const isGate = snapshot.pendingGate?.stepId === step.id;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => onSelectStep(step.id)}
                    aria-current={selected}
                    className={
                      selected
                        ? "w-full rounded-lg border border-amber-300/60 bg-amber-300/10 px-3 py-2 text-left"
                        : "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left hover:bg-white/10"
                    }
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="w-6 shrink-0 text-[11px] tabular-nums text-slate-500">{index + 1}.</span>
                      <span className="min-w-0 flex-1 text-xs font-semibold text-slate-100">
                        {getStepStageLabel(step.stage, t)}
                      </span>
                      {isGate && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-400/10 px-2 py-0.5 text-[11px] font-semibold text-violet-300">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {t("Cần duyệt", "Needs decision")}
                        </span>
                      )}
                      <span className={STEP_STATUS_CHIP_CLASS[step.status]}>{getStepStatusLabel(step.status, t)}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-8 text-[11px] text-slate-400">
                      <span>
                        {room ? `${room.id} · ${t(room.nameVi, room.nameEn)}` : step.roomId}
                      </span>
                      <span>{getRoleLabel(step.role, t)}</span>
                      {step.attempts > 1 && (
                        <span>{t("Lần chạy", "Attempt")}: {step.attempts}</span>
                      )}
                    </span>
                    {step.diagnostics.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1 pl-8">
                        {step.diagnostics.map((code) => (
                          <span
                            key={code}
                            className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200"
                            title={t("Cảnh báo — không chặn workflow", "Warning — does not block the workflow")}
                          >
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            {code}
                          </span>
                        ))}
                      </span>
                    )}
                    {step.status === "SKIPPED" && step.skipReason && (
                      <span className="mt-1 block pl-8 text-[11px] text-slate-400">
                        {t("Lý do bỏ qua", "Skip reason")}: {step.skipReason}
                      </span>
                    )}
                    {(step.status === "BLOCKED" || step.status === "FAILED") && step.error && (
                      <span className="mt-1 block pl-8 text-[11px] text-red-300">
                        {step.error}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* (f) Lifecycle report: RAW / EDIT / PUBLIC stay distinct */}
      {run && lifecycle && (
        <div className="mt-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <Package className="h-4 w-4" aria-hidden="true" />
            {t("Bản lưu theo vòng đời", "Saved artifacts by lifecycle")}
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {(
              [ARTIFACT_LIFECYCLE.RAW, ARTIFACT_LIFECYCLE.EDIT, ARTIFACT_LIFECYCLE.PUBLIC] as const
            ).map((stage) => {
              const artifact = lifecycle[stage];
              return (
                <div key={stage} className="rounded-lg border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] font-semibold tracking-wide text-slate-400">{stage}</div>
                  {artifact ? (
                    <>
                      <p className="mt-1 text-xs font-semibold text-slate-100">{artifact.type}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {t("Nguồn", "Source")}: {artifact.sourceVersion ?? "—"}
                        {" · "}
                        {artifact.provenance.toUpperCase()}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">{t("Chưa có", "None yet")}</p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {t(
              "RAW, EDIT và PUBLIC là ba trạng thái riêng biệt — không trạng thái nào tự chuyển thành trạng thái khác.",
              "RAW, EDIT and PUBLIC are three distinct states — none of them turns into another on its own.",
            )}
          </p>
        </div>
      )}

      {/* Latest event, for at-a-glance traceability */}
      {run && run.events.length > 0 && (
        <p className="mt-3 text-[11px] text-slate-500">
          {t("Sự kiện mới nhất", "Latest event")}:{" "}
          {getEventLabel(run.events[run.events.length - 1].eventType, t)}
          {run.events[run.events.length - 1].stepId
            ? ` · ${getStepStageLabel(
                run.steps.find((step) => step.id === run.events[run.events.length - 1].stepId)?.stage ?? "",
                t,
              )}`
            : ""}
        </p>
      )}
    </div>
  );
}
