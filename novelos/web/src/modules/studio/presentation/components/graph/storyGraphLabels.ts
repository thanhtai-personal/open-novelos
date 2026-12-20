import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

export function nodeSearchText(node: StoryGraphNode) {
  let data = "";
  try { data = JSON.stringify(node.data); } catch { data = ""; }
  return `${node.id} ${node.kind} ${node.subtype} ${node.label} ${node.status} ${data}`.toLocaleLowerCase("vi");
}

type Translate = (vi: string, en: string) => string;

export function kindLabel(kind: string, t?: Translate) {
  const labels: Record<string, readonly [string, string]> = {
    outline: ["Dàn ý", "Outline"],
    chapter: ["Chương", "Chapter"],
    foreshadow: ["Phục bút", "Foreshadowing"],
    character: ["Nhân vật", "Character"],
    geography: ["Địa lý", "Geography"],
    faction: ["Thế lực", "Faction"],
    world: ["Thế giới", "World"],
    canon: ["Tàng Thư Các", "Library Pavilion"],
    style: ["Phong cách", "Style"],
    fact: ["Dữ kiện", "Fact"],
    timeline: ["Dòng thời gian", "Timeline"],
  };
  const pair = labels[kind];
  if (!pair) return t ? localizeUiEnum(kind, t) : kind || "Mục";
  return t ? t(pair[0], pair[1]) : pair[0];
}

export function statusLabel(status: string, t: Translate) {
  const labels: Record<string, readonly [string, string]> = {
    ACTIVE: ["Đang dùng", "Active"],
    CURRENT: ["Hiện hành", "Current"],
    DRAFT: ["Bản nháp", "Draft"],
    READY: ["Sẵn sàng", "Ready"],
    PROPOSED: ["Đề xuất", "Proposed"],
    CANDIDATE: ["Ứng viên", "Candidate"],
    ARCHIVED: ["Đã lưu trữ", "Archived"],
    DEPRECATED: ["Ngừng khuyến nghị", "Deprecated"],
    PLANNED: ["Đã lên kế hoạch", "Planned"],
    SETTLED: ["Đã chốt", "Settled"],
    OPEN: ["Đang mở", "Open"],
    CLOSED: ["Đã đóng", "Closed"],
    APPROVED: ["Đã duyệt", "Approved"],
    PENDING_REVIEW: ["Chờ bạn duyệt", "Awaiting your review"],
    SPINE: ["Trục chính", "Spine"],
    PHASE: ["Giai đoạn", "Phase"],
    ARC: ["Mạch truyện", "Arc"],
    SEQUENCE: ["Chuỗi sự kiện", "Sequence"],
    CHAPTER_LIST: ["Danh sách chương", "Chapter list"],
    RAW: ["Bản thô", "Raw draft"],
    EDIT: ["Bản đang sửa", "Edit"],
    PUBLIC: ["Bản độc giả", "Reader version"],
    PAID_OFF: ["Đã trả", "Paid off"],
  };
  const pair = labels[status.trim().toUpperCase()];
  return pair ? t(pair[0], pair[1]) : status ? localizeUiEnum(status, t) : "—";
}

export function nodeBadgeClass(kind: string) {
  if (kind === "outline") return "border-jade/25 bg-jade/8 text-jade";
  if (kind === "chapter") return "border-info/25 bg-info/8 text-info";
  if (kind === "foreshadow" || kind === "style") return "border-indigo-ink/25 bg-indigo-ink/8 text-indigo-ink";
  return "border-border bg-muted text-muted-foreground";
}
