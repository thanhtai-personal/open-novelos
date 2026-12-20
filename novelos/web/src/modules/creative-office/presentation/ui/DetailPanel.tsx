/**
 * Detail panel for the Creative Office Simulator.
 *
 * Shows, in priority order: the selected step, the selected worker, the
 * selected room, or the active run overview. Everything shown comes from the
 * workflow snapshot — the panel never invents state.
 */
import { AlertTriangle, History, Info, MapPin, User, X } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import type { WorkflowSnapshot } from "@/modules/creative-office/domain/workflow-store.mjs";
import type {
  WorkflowEventRecord,
  WorkflowStepState,
} from "@/modules/creative-office/domain/workflow-types.mjs";
import { resolveBubbleText } from "@/modules/creative-office/domain/bubble-text.mjs";
import { getOfficeRoom } from "@/modules/creative-office/domain/office-rooms.mjs";
import { getDemoScenario } from "@/modules/creative-office/domain/workflow-definitions.mjs";
import {
  RUN_STATUS_CHIP_CLASS,
  STEP_STATUS_CHIP_CLASS,
  getEventLabel,
  getOutcomeLabel,
  getRoleLabel,
  getRunStatusLabel,
  getStepStageLabel,
  getStepStatusLabel,
  getWorkerStatusLabel,
} from "./workflow-labels";

type DetailPanelProps = {
  snapshot: WorkflowSnapshot;
  selectedRoomId: string | null;
  onCloseRoom: () => void;
};

function formatTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString("vi-VN", { hour12: false });
  } catch {
    return String(timestamp);
  }
}

function EventHistory({
  events,
  steps,
  emptyLabel,
}: {
  events: WorkflowEventRecord[];
  steps: WorkflowStepState[];
  emptyLabel: string;
}) {
  const { t } = useUiLanguage();
  const latest = [...events].reverse().slice(0, 20);
  if (latest.length === 0) {
    return <p className="mt-2 text-xs text-slate-500">{emptyLabel}</p>;
  }
  return (
    <ol className="mt-2 grid gap-1">
      {latest.map((event) => {
        const step = event.stepId ? steps.find((candidate) => candidate.id === event.stepId) : undefined;
        return (
          <li key={event.id} className="flex items-baseline gap-2 text-[11px] text-slate-400">
            <span className="shrink-0 tabular-nums text-slate-500">{formatTime(event.timestamp)}</span>
            <span className="min-w-0">
              <span className="font-semibold text-slate-200">{getEventLabel(event.eventType, t)}</span>
              {step ? ` · ${getStepStageLabel(step.stage, t)}` : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function DetailPanel({ snapshot, selectedRoomId, onCloseRoom }: DetailPanelProps) {
  const { t } = useUiLanguage();
  const run = snapshot.run;

  if (!run) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Info className="h-4 w-4 text-slate-400" aria-hidden="true" />
          {t("Chi tiết", "Details")}
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-400">
          {t(
            "Chưa có workflow nào. Chạy một workflow ở trên, rồi chọn một bước, một nhân vật hoặc một phòng để xem chi tiết và lịch sử sự kiện.",
            "No workflow yet. Run a workflow above, then select a step, a worker or a room to see its details and event history.",
          )}
        </p>
      </div>
    );
  }

  const selectedStep = snapshot.selectedStepId
    ? run.steps.find((step) => step.id === snapshot.selectedStepId)
    : undefined;
  const selectedWorker = snapshot.selectedWorkerId
    ? run.workers.find((worker) => worker.id === snapshot.selectedWorkerId)
    : undefined;
  const selectedRoom = selectedRoomId ? getOfficeRoom(selectedRoomId) : undefined;

  // 1) Selected step
  if (selectedStep) {
    const room = getOfficeRoom(selectedStep.roomId);
    const stepEvents = run.events.filter((event) => event.stepId === selectedStep.id);
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-100">
            {getStepStageLabel(selectedStep.stage, t)}
          </div>
          <span className={STEP_STATUS_CHIP_CLASS[selectedStep.status]}>
            {getStepStatusLabel(selectedStep.status, t)}
          </span>
        </div>
        <dl className="mt-3 grid gap-2 text-xs">
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Phòng", "Room")}</dt>
            <dd className="text-slate-200">
              {room ? `${room.id} · ${t(room.nameVi, room.nameEn)}` : selectedStep.roomId}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Vai trò", "Role")}</dt>
            <dd className="text-slate-200">{getRoleLabel(selectedStep.role, t)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Phụ thuộc", "Depends on")}</dt>
            <dd className="text-slate-200">
              {selectedStep.dependencies.length > 0
                ? selectedStep.dependencies
                    .map((dependencyId) => {
                      const dependency = run.steps.find((step) => step.id === dependencyId);
                      return dependency ? getStepStageLabel(dependency.stage, t) : dependencyId;
                    })
                    .join(", ")
                : t("Không có", "None")}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Đầu vào", "Inputs")}</dt>
            <dd className="text-slate-200">
              {selectedStep.inputRefs.length > 0 ? selectedStep.inputRefs.join(", ") : "—"}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Đầu ra", "Outputs")}</dt>
            <dd className="text-slate-200">
              {selectedStep.outputRefs.length > 0 ? selectedStep.outputRefs.join(", ") : "—"}
            </dd>
          </div>
          {selectedStep.attempts > 1 && (
            <div className="flex gap-2">
              <dt className="w-28 shrink-0 text-slate-500">{t("Lần chạy", "Attempt")}</dt>
              <dd className="text-slate-200">{selectedStep.attempts}</dd>
            </div>
          )}
        </dl>
        {selectedStep.skipReason && (
          <p className="mt-3 rounded-md border border-slate-400/30 bg-slate-400/10 p-2 text-xs text-slate-300">
            {t("Lý do bỏ qua", "Skip reason")}: {selectedStep.skipReason}
          </p>
        )}
        {selectedStep.error && (
          <p className="mt-3 rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200">
            {selectedStep.error}
          </p>
        )}
        {selectedStep.diagnostics.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {selectedStep.diagnostics.map((code) => (
              <span
                key={code}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200"
                title={t("Cảnh báo — không chặn workflow", "Warning — does not block the workflow")}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {code}
              </span>
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <History className="h-4 w-4" aria-hidden="true" />
          {t("Lịch sử sự kiện của bước", "Step event history")}
        </div>
        <EventHistory
          events={stepEvents}
          steps={run.steps}
          emptyLabel={t("Bước này chưa có sự kiện.", "No events for this step yet.")}
        />
      </div>
    );
  }

  // 2) Selected worker
  if (selectedWorker) {
    const room = getOfficeRoom(selectedWorker.currentRoom);
    const currentStep = selectedWorker.currentStep
      ? run.steps.find((step) => step.id === selectedWorker.currentStep)
      : undefined;
    const bubble = selectedWorker.displayMessageKey
      ? resolveBubbleText(selectedWorker.displayMessageKey, "vi")
      : null;
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {getRoleLabel(selectedWorker.role, t)}
          </div>
          <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
            {getWorkerStatusLabel(selectedWorker.status, t)}
          </span>
        </div>
        <dl className="mt-3 grid gap-2 text-xs">
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Phòng hiện tại", "Current room")}</dt>
            <dd className="text-slate-200">
              {room ? `${room.id} · ${t(room.nameVi, room.nameEn)}` : selectedWorker.currentRoom}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Bước hiện tại", "Current step")}</dt>
            <dd className="text-slate-200">
              {currentStep ? getStepStageLabel(currentStep.stage, t) : t("Không có", "None")}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Phòng ban xử lý", "Handling department")}</dt>
            <dd className="text-slate-200">
              {currentStep ? getRoleLabel(currentStep.role, t) : "—"}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Artifact đang giữ", "Holding")}</dt>
            <dd className="text-slate-200">
              {selectedWorker.currentArtifactRefs.length > 0
                ? selectedWorker.currentArtifactRefs.join(", ")
                : "—"}
            </dd>
          </div>
        </dl>
        {bubble && (
          <p className="mt-3 rounded-md border border-white/10 bg-white/5 p-2 text-xs italic text-slate-300">
            “{bubble}”
          </p>
        )}
        <p className="mt-3 text-[11px] leading-5 text-slate-500">
          {t(
            "Người đưa yêu cầu mang yêu cầu đi qua từng phòng; nhân viên mỗi phòng xử lý phần việc của mình.",
            "The requester carries the request from room to room; each room's staff handles its own part of the work.",
          )}
        </p>
      </div>
    );
  }

  // 3) Selected room
  if (selectedRoom) {
    const workersHere = run.workers.filter((worker) => worker.currentRoom === selectedRoom.id);
    const stepsHere = run.steps.filter((step) => step.roomId === selectedRoom.id);
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />
            {selectedRoom.id} · {t(selectedRoom.nameVi, selectedRoom.nameEn)}
          </div>
          <button
            type="button"
            onClick={onCloseRoom}
            aria-label={t("Đóng chi tiết phòng", "Close room details")}
            className="inline-flex min-h-8 items-center gap-1 rounded-md border border-white/15 px-2 text-xs text-slate-200 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Đóng", "Close")}
          </button>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-400">
          {t(selectedRoom.functionVi, selectedRoom.functionEn)}
        </p>
        <dl className="mt-3 grid gap-2 text-xs">
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Khối", "Block")}</dt>
            <dd className="text-slate-200">{selectedRoom.block}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Sức chứa", "Capacity")}</dt>
            <dd className="text-slate-200">
              {workersHere.length}/{selectedRoom.capacity} {t("nhân vật", "workers")}
              {" · "}
              {selectedRoom.workPoints} {t("điểm làm việc", "work points")}
            </dd>
          </div>
        </dl>
        <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t("Nhân vật trong phòng", "Workers in this room")}
        </div>
        {workersHere.length > 0 ? (
          <ul className="mt-2 grid gap-1">
            {workersHere.map((worker) => (
              <li key={worker.id} className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>{getRoleLabel(worker.role, t)}</span>
                <span className="text-slate-500">{getWorkerStatusLabel(worker.status, t)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-500">{t("Hiện không có nhân vật nào.", "No workers here right now.")}</p>
        )}
        <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t("Các bước tại phòng này", "Steps in this room")}
        </div>
        {stepsHere.length > 0 ? (
          <ul className="mt-2 grid gap-1">
            {stepsHere.map((step) => (
              <li key={step.id} className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>{getStepStageLabel(step.stage, t)}</span>
                <span className={STEP_STATUS_CHIP_CLASS[step.status]}>{getStepStatusLabel(step.status, t)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-500">{t("Workflow này không có bước nào tại phòng này.", "This workflow has no step in this room.")}</p>
        )}
      </div>
    );
  }

  // 4) Run overview (default)
  let scenarioLabel = run.scenarioId;
  let scenarioDescription = "";
  try {
    const scenario = getDemoScenario(run.scenarioId);
    scenarioLabel = t(scenario.labelVi, scenario.labelEn);
    scenarioDescription = t(scenario.descriptionVi, scenario.descriptionEn);
  } catch {
    // Keep the raw scenario id when the scenario is unknown.
  }
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-slate-100">{t(run.titleVi, run.titleEn)}</div>
        <span className={RUN_STATUS_CHIP_CLASS[run.status]}>{getRunStatusLabel(run.status, t)}</span>
      </div>
      <dl className="mt-3 grid gap-2 text-xs">
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-slate-500">{t("Kịch bản", "Scenario")}</dt>
          <dd className="text-slate-200">{scenarioLabel}</dd>
        </div>
        {scenarioDescription && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-slate-500">{t("Mô tả", "About")}</dt>
            <dd className="text-slate-400">{scenarioDescription}</dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-slate-500">{t("Bắt đầu", "Started")}</dt>
          <dd className="text-slate-200">{new Date(run.createdAt).toLocaleString("vi-VN")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-slate-500">{t("Kết quả", "Outcome")}</dt>
          <dd className="text-slate-200">{getOutcomeLabel(run.outcome, t) ?? t("Chưa có", "None yet")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-28 shrink-0 text-slate-500">{t("Tiến độ", "Progress")}</dt>
          <dd className="text-slate-200">
            {t("Hoàn tất", "Completed")} {run.summary.completed} · {t("Bỏ qua", "Skipped")} {run.summary.skipped} ·{" "}
            {t("Bị chặn", "Blocked")} {run.summary.blocked} · {t("Lỗi", "Failed")} {run.summary.failed} ·{" "}
            {t("Tổng", "Total")} {run.summary.total}
          </dd>
        </div>
      </dl>
      <div className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <History className="h-4 w-4" aria-hidden="true" />
        {t("Lịch sử sự kiện", "Event history")}
      </div>
      <EventHistory
        events={run.events}
        steps={run.steps}
        emptyLabel={t("Chưa có sự kiện nào.", "No events yet.")}
      />
    </div>
  );
}
