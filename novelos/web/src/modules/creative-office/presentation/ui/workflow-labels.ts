/**
 * Shared labels and status-chip styles for the Creative Office UI.
 *
 * All user-facing strings go through the `t(vi, en)` translator from
 * `useUiLanguage`; Vietnamese first. Stage/role/status keys come from the
 * workflow domain — this file only translates them for display.
 */
import type {
  RunOutcome,
  RunStatus,
  StepStatus,
  WorkerDisplayStatus,
  WorkerRole,
  WorkflowEventType,
} from "../../domain/workflow-types.mjs";

export type Translate = (vi: string, en: string) => string;

const STEP_STAGE_LABELS: Record<string, [string, string]> = {
  intake: ["Tiếp nhận yêu cầu", "Intake"],
  coordinate: ["Điều phối", "Coordination"],
  "read-lineage": ["Đọc chapter card & lineage", "Read chapter card & lineage"],
  "read-previous": ["Đọc chương trước", "Read previous chapter"],
  "research-gap": ["Tra cứu khoảng trống sáng tạo", "Research the creative gap"],
  "scene-plan": ["Chia cảnh", "Scene breakdown"],
  "write-prose": ["Viết bản thảo", "Write the draft"],
  "critic-diagnose": ["Critic chẩn đoán", "Critic diagnosis"],
  revise: ["Reviser xử lý finding", "Revise findings"],
  evaluate: ["Đánh giá & hoàn thiện", "Evaluate & polish"],
  "narrative-delta": ["Tạo Narrative Delta", "Build Narrative Delta"],
  "author-review": ["Tác giả duyệt", "Author review"],
  "save-raw": ["Lưu bản RAW", "Save RAW draft"],
  "resolve-source": ["Xác định bản nguồn", "Resolve source version"],
  "scope-intent": ["Xác định ý đồ & phạm vi", "Define intent & scope"],
  "narrow-fix": ["Sửa hẹp lỗi diễn đạt", "Narrow wording fix"],
  "structural-analysis": ["Phân tích thay đổi cấu trúc", "Structural analysis"],
  "revise-structural": ["Sửa theo phân tích cấu trúc", "Structural revision"],
  "continuity-check": ["Rà continuity", "Continuity check"],
  "save-version": ["Lưu đúng nhánh & bàn giao", "Save version & hand over"],
  "read-parent": ["Đọc node cha đã duyệt", "Read approved parent node"],
  "define-deliverable": ["Xác định deliverable ngữ nghĩa", "Define semantic deliverable"],
  "link-sources": ["Liên kết nguồn bổ sung", "Link additional sources"],
  "draft-proposal": ["Soạn proposal dàn ý", "Draft outline proposal"],
  "validate-proposal": ["Validate proposal", "Validate proposal"],
  "re-read-current": ["Đọc lại bản CURRENT", "Re-read CURRENT"],
  "chapterize-decision": ["Xét chapterize", "Chapterize decision"],
};

export function getStepStageLabel(stage: string, t: Translate): string {
  const labels = STEP_STAGE_LABELS[stage];
  return labels ? t(labels[0], labels[1]) : stage;
}

/**
 * Department / role labels. Step roles name the DEPARTMENT that handles a
 * step; `requester` is the run's single worker — the person who carries the
 * request from room to room (WORKER_ROLE.REQUESTER in workflow-types.mjs).
 * Keyed by string so the record stays valid even if the .d.mts lags the .mjs.
 */
const ROLE_LABELS: Record<string, [string, string]> = {
  requester: ["Người đưa yêu cầu", "Requester"],
  coordinator: ["Điều phối viên", "Coordinator"],
  librarian: ["Thủ thư", "Librarian"],
  researcher: ["Nghiên cứu viên", "Researcher"],
  architect: ["Kiến trúc sư truyện", "Story architect"],
  planner: ["Người chia cảnh", "Scene planner"],
  writer: ["Writer", "Writer"],
  critic: ["Critic", "Critic"],
  reviser: ["Reviser", "Reviser"],
  evaluator: ["Writing evaluator", "Writing evaluator"],
  continuity: ["Continuity editor", "Continuity editor"],
};

export function getRoleLabel(role: WorkerRole, t: Translate): string {
  const labels = ROLE_LABELS[role];
  return labels ? t(labels[0], labels[1]) : role;
}

const STEP_STATUS_LABELS: Record<StepStatus, [string, string]> = {
  PENDING: ["Chờ", "Pending"],
  READY: ["Sẵn sàng", "Ready"],
  RUNNING: ["Đang chạy", "Running"],
  WAITING: ["Đang chờ", "Waiting"],
  SKIPPED: ["Đã bỏ qua", "Skipped"],
  COMPLETED: ["Hoàn tất", "Completed"],
  BLOCKED: ["Bị chặn", "Blocked"],
  FAILED: ["Lỗi", "Failed"],
};

export function getStepStatusLabel(status: StepStatus, t: Translate): string {
  return t(...STEP_STATUS_LABELS[status]);
}

const RUN_STATUS_LABELS: Record<RunStatus, [string, string]> = {
  RUNNING: ["Đang chạy", "Running"],
  WAITING_AUTHOR: ["Chờ tác giả", "Waiting for author"],
  COMPLETED: ["Hoàn tất", "Completed"],
  BLOCKED: ["Bị chặn", "Blocked"],
  FAILED: ["Lỗi", "Failed"],
};

export function getRunStatusLabel(status: RunStatus, t: Translate): string {
  return t(...RUN_STATUS_LABELS[status]);
}

const WORKER_STATUS_LABELS: Record<WorkerDisplayStatus, [string, string]> = {
  IDLE: ["Chờ việc", "Idle"],
  RECEIVING: ["Đang tiếp nhận", "Receiving"],
  READING: ["Đang đọc", "Reading"],
  ANALYZING: ["Đang phân tích", "Analyzing"],
  RESEARCHING: ["Đang nghiên cứu", "Researching"],
  PLANNING: ["Đang lên kế hoạch", "Planning"],
  WRITING: ["Đang viết", "Writing"],
  CRITIQUING: ["Đang phản biện", "Critiquing"],
  REVISING: ["Đang sửa", "Revising"],
  EVALUATING: ["Đang đánh giá", "Evaluating"],
  SETTLING: ["Đang chốt & bàn giao", "Settling & handing over"],
  WAITING_AUTHOR: ["Chờ tác giả duyệt", "Waiting for author"],
  COMPLETED: ["Hoàn tất", "Completed"],
  BLOCKED: ["Bị chặn", "Blocked"],
  FAILED: ["Lỗi", "Failed"],
};

export function getWorkerStatusLabel(status: WorkerDisplayStatus, t: Translate): string {
  return t(...WORKER_STATUS_LABELS[status]);
}

const EVENT_LABELS: Record<WorkflowEventType, [string, string]> = {
  WORKFLOW_CREATED: ["Workflow được tạo", "Workflow created"],
  STEP_READY: ["Bước sẵn sàng", "Step ready"],
  STEP_STARTED: ["Bước bắt đầu", "Step started"],
  STEP_COMPLETED: ["Bước hoàn tất", "Step completed"],
  STEP_SKIPPED: ["Bước bị bỏ qua", "Step skipped"],
  STEP_BLOCKED: ["Bước bị chặn", "Step blocked"],
  STEP_FAILED: ["Bước lỗi", "Step failed"],
  AUTHOR_REVIEW_REQUIRED: ["Cần tác giả duyệt", "Author review required"],
  AUTHOR_DECISION_RECEIVED: ["Đã nhận quyết định tác giả", "Author decision received"],
  ARTIFACT_SAVED: ["Đã lưu artifact", "Artifact saved"],
  WORKFLOW_COMPLETED: ["Workflow hoàn tất", "Workflow completed"],
};

export function getEventLabel(eventType: WorkflowEventType, t: Translate): string {
  return t(...EVENT_LABELS[eventType]);
}

export function getOutcomeLabel(outcome: RunOutcome | null, t: Translate): string | null {
  if (outcome === "delivered") return t("Đã bàn giao", "Delivered");
  if (outcome === "rejected") return t("Tác giả từ chối", "Rejected by author");
  return null;
}

const DECISION_TYPE_LABELS: Record<string, [string, string]> = {
  "approve-raw": ["Duyệt bản RAW", "Approve RAW draft"],
  "approve-revision": ["Duyệt bản sửa", "Approve revision"],
  "approve-outline": ["Duyệt proposal dàn ý", "Approve outline proposal"],
};

export function getDecisionTypeLabel(decisionType: string, t: Translate): string {
  const labels = DECISION_TYPE_LABELS[decisionType];
  return labels ? t(labels[0], labels[1]) : decisionType;
}

const CHIP_BASE =
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap";

export const STEP_STATUS_CHIP_CLASS: Record<StepStatus, string> = {
  COMPLETED: `${CHIP_BASE} border-emerald-400/40 bg-emerald-400/10 text-emerald-300`,
  SKIPPED: `${CHIP_BASE} border-slate-400/40 bg-slate-400/10 text-slate-300`,
  BLOCKED: `${CHIP_BASE} border-red-400/40 bg-red-400/10 text-red-300`,
  FAILED: `${CHIP_BASE} border-red-400/40 bg-red-400/10 text-red-300`,
  RUNNING: `${CHIP_BASE} border-amber-300/40 bg-amber-300/10 text-amber-200`,
  WAITING: `${CHIP_BASE} border-violet-400/40 bg-violet-400/10 text-violet-300`,
  READY: `${CHIP_BASE} border-sky-400/40 bg-sky-400/10 text-sky-300`,
  PENDING: `${CHIP_BASE} border-zinc-500/40 bg-zinc-500/10 text-zinc-400`,
};

export const RUN_STATUS_CHIP_CLASS: Record<RunStatus, string> = {
  RUNNING: `${CHIP_BASE} border-amber-300/40 bg-amber-300/10 text-amber-200`,
  WAITING_AUTHOR: `${CHIP_BASE} border-violet-400/40 bg-violet-400/10 text-violet-300`,
  COMPLETED: `${CHIP_BASE} border-emerald-400/40 bg-emerald-400/10 text-emerald-300`,
  BLOCKED: `${CHIP_BASE} border-red-400/40 bg-red-400/10 text-red-300`,
  FAILED: `${CHIP_BASE} border-red-400/40 bg-red-400/10 text-red-300`,
};

/** Dot colors for the landing progress rail — same palette as the status chips. */
export const STEP_DOT_CLASS: Record<StepStatus, string> = {
  COMPLETED: "bg-emerald-400",
  SKIPPED: "bg-slate-400",
  BLOCKED: "bg-red-400",
  FAILED: "bg-red-400",
  RUNNING: "bg-amber-300",
  WAITING: "bg-violet-400",
  READY: "bg-sky-400",
  PENDING: "bg-zinc-600",
};
