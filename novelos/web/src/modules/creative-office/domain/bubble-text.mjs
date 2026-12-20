/**
 * Speech-bubble text mapped from real workflow state (spec §4.3).
 *
 * The engine stores a bubble key on each worker; the presentation layer
 * resolves it here. Text is never generated randomly to fake activity:
 * every key corresponds to a step stage + status the engine actually emitted.
 */

const BUBBLES = Object.freeze({
  "intake.RUNNING": Object.freeze({
    vi: "Đang tiếp nhận yêu cầu",
    en: "Receiving the request",
  }),
  "coordinate.RUNNING": Object.freeze({
    vi: "Đang phân loại và xác định phạm vi",
    en: "Classifying the task and scoping it",
  }),
  "read-lineage.RUNNING": Object.freeze({
    vi: "Đang đọc chapter card và outline đã duyệt",
    en: "Reading the chapter card and approved outline",
  }),
  "read-previous.RUNNING": Object.freeze({
    vi: "Đang đọc chương trước",
    en: "Reading the previous chapter",
  }),
  "research-gap.RUNNING": Object.freeze({
    vi: "Đang tra cứu chất liệu cho khoảng trống",
    en: "Looking up material for the gap",
  }),
  "scene-plan.RUNNING": Object.freeze({
    vi: "Đang chia chương thành từng cảnh",
    en: "Breaking the chapter into scenes",
  }),
  "write-prose.RUNNING": Object.freeze({
    vi: "Đang sáng tác",
    en: "Writing the draft",
  }),
  "critic-diagnose.RUNNING": Object.freeze({
    vi: "Đang đọc phản biện, đối chiếu evidence",
    en: "Critiquing against the evidence",
  }),
  "revise.RUNNING": Object.freeze({
    vi: "Đang xử lý finding",
    en: "Working through the findings",
  }),
  "evaluate.RUNNING": Object.freeze({
    vi: "Đang đánh giá và rà soát câu chữ",
    en: "Evaluating and polishing the prose",
  }),
  "narrative-delta.RUNNING": Object.freeze({
    vi: "Đang tạo Narrative Delta",
    en: "Building the Narrative Delta",
  }),
  "resolve-source.RUNNING": Object.freeze({
    vi: "Đang xác định đúng bản nguồn",
    en: "Resolving the correct source version",
  }),
  "scope-intent.RUNNING": Object.freeze({
    vi: "Đang xác định ý đồ và phạm vi sửa",
    en: "Pinning down the intent and scope of the fix",
  }),
  "narrow-fix.RUNNING": Object.freeze({
    vi: "Đang sửa hẹp lỗi diễn đạt",
    en: "Applying the narrow wording fix",
  }),
  "structural-analysis.RUNNING": Object.freeze({
    vi: "Đang phân tích thay đổi cấu trúc",
    en: "Analysing the structural change",
  }),
  "revise-structural.RUNNING": Object.freeze({
    vi: "Đang sửa theo phân tích cấu trúc",
    en: "Revising from the structural analysis",
  }),
  "continuity-check.RUNNING": Object.freeze({
    vi: "Đối chiếu trạng thái nhân vật và world facts",
    en: "Cross-checking characters and world facts",
  }),
  "save-version.RUNNING": Object.freeze({
    vi: "Đang lưu đúng nhánh và bàn giao",
    en: "Saving to the right branch and handing over",
  }),
  "save-raw.RUNNING": Object.freeze({
    vi: "Đang lưu bản RAW",
    en: "Saving the RAW draft",
  }),
  "read-parent.RUNNING": Object.freeze({
    vi: "Đang đọc node cha đã duyệt",
    en: "Reading the approved parent node",
  }),
  "define-deliverable.RUNNING": Object.freeze({
    vi: "Đang xác định deliverable ngữ nghĩa",
    en: "Defining the semantic deliverable",
  }),
  "link-sources.RUNNING": Object.freeze({
    vi: "Đang liên kết nguồn bổ sung",
    en: "Linking the additional sources",
  }),
  "draft-proposal.RUNNING": Object.freeze({
    vi: "Đang soạn proposal dàn ý",
    en: "Drafting the outline proposal",
  }),
  "validate-proposal.RUNNING": Object.freeze({
    vi: "Đang validate proposal",
    en: "Validating the proposal",
  }),
  "re-read-current.RUNNING": Object.freeze({
    vi: "Đang đọc lại bản CURRENT sau duyệt",
    en: "Re-reading CURRENT after approval",
  }),
  "chapterize-decision.RUNNING": Object.freeze({
    vi: "Đang xét có chapterize hay không",
    en: "Deciding whether to chapterize",
  }),
  "author-review.WAITING": Object.freeze({
    vi: "Chờ tác giả duyệt",
    en: "Waiting for the author to decide",
  }),
  "author-decision.APPROVED": Object.freeze({
    vi: "Tác giả đã duyệt ✓",
    en: "The author approved ✓",
  }),
  "author-decision.REJECTED": Object.freeze({
    vi: "Tác giả từ chối",
    en: "The author declined",
  }),
  "generic.BLOCKED": Object.freeze({
    vi: "Đang bị chặn — thiếu điều kiện",
    en: "Blocked — a condition is unmet",
  }),
  "generic.FAILED": Object.freeze({
    vi: "Bước này đã lỗi",
    en: "This step failed",
  }),
  "generic.COMPLETED": Object.freeze({
    vi: "Xong bước này",
    en: "Step done",
  }),
  "generic.IDLE": Object.freeze({
    vi: "Đang chờ việc",
    en: "Waiting for work",
  }),
});

export function resolveBubbleText(bubbleKey, locale = "vi") {
  const entry = BUBBLES[bubbleKey];
  if (!entry) return null;
  return locale === "en" ? entry.en : entry.vi;
}

/** Bubble key for a step in a given status; falls back to the generic status text. */
export function bubbleKeyForStep(stage, status) {
  const specific = `${stage}.${status}`;
  if (BUBBLES[specific]) return specific;
  const generic = `generic.${status}`;
  if (BUBBLES[generic]) return generic;
  return null;
}
