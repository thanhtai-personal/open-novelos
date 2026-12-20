import type { IdeaCreativeScope, IdeaPriority, IdeaStatus, IdeaType } from "@/modules/studio/domain/studio.types";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import { translateLegacyMessage } from "@/shared/i18n/catalog";

export const IDEA_STATUS_LABELS = {
  ALL: "Mọi trạng thái",
  NEW: "Mới",
  CANDIDATE: "Đề xuất",
  ADOPTED: "Đã chọn",
  PARKED: "Tạm gác",
  REJECTED: "Đã loại",
  DELETED: "Đã xóa",
} satisfies Record<IdeaStatus | "ALL", string>;

export const IDEA_STATUS_LABELS_EN = {
  ALL: "All statuses",
  NEW: "New",
  CANDIDATE: "Candidate",
  ADOPTED: "Adopted",
  PARKED: "Parked",
  REJECTED: "Rejected",
  DELETED: "Deleted",
} satisfies Record<IdeaStatus | "ALL", string>;

export const IDEA_TYPE_LABELS = {
  ALL: "Mọi loại",
  ARC: "Tuyến truyện",
  SCENE: "Cảnh",
  FORESHADOW: "Cài cắm",
  MYSTERY: "Bí ẩn",
  CHARACTER: "Nhân vật",
  WORLDBUILDING: "Xây dựng thế giới",
  PAYOFF: "Hồi đáp",
  CRAFT: "Kỹ thuật viết",
  OTHER: "Khác",
} satisfies Record<IdeaType | "ALL", string>;

export const IDEA_TYPE_LABELS_EN = {
  ALL: "All types",
  ARC: "Story arc",
  SCENE: "Scene",
  FORESHADOW: "Foreshadowing",
  MYSTERY: "Mystery",
  CHARACTER: "Character",
  WORLDBUILDING: "Worldbuilding",
  PAYOFF: "Payoff",
  CRAFT: "Writing craft",
  OTHER: "Other",
} satisfies Record<IdeaType | "ALL", string>;

export function ideaStatusLabel(value: IdeaStatus | "ALL", language: UiLanguage = "vi") {
  return translateLegacyMessage(language, IDEA_STATUS_LABELS[value], IDEA_STATUS_LABELS_EN[value]);
}

export function ideaTypeLabel(value: IdeaType | "ALL", language: UiLanguage = "vi") {
  return translateLegacyMessage(language, IDEA_TYPE_LABELS[value], IDEA_TYPE_LABELS_EN[value]);
}

const IDEA_PRIORITY_LABELS = {
  CRITICAL: ["Tối cao", "Critical"],
  HIGH: ["Cao", "High"],
  MEDIUM: ["Trung bình", "Medium"],
  LOW: ["Thấp", "Low"],
} satisfies Record<IdeaPriority, readonly [string, string]>;

export function ideaPriorityLabel(
  value: IdeaPriority | string | null | undefined,
  language: UiLanguage = "vi",
) {
  const labels = IDEA_PRIORITY_LABELS[value as IdeaPriority] as readonly [string, string] | undefined;
  if (labels) return translateLegacyMessage(language, labels[0], labels[1]);

  const fallback = String(value ?? "").trim();
  return fallback || translateLegacyMessage(language, "Không rõ", "Unknown");
}

const IDEA_CREATIVE_SCOPE_LABELS = {
  ALL: ["Mọi phạm vi sử dụng", "All creative scopes"],
  GENERAL: ["Dùng chung", "General"],
  WORLD_INITIAL: ["Khởi tạo thế giới", "World initialization"],
  MOTIF: ["Dựng motif / tuyến truyện", "Motif / story planning"],
  SCENE: ["Cảnh", "Scene"],
} satisfies Record<IdeaCreativeScope | "ALL", readonly [string, string]>;

export function ideaCreativeScopeLabel(
  value: IdeaCreativeScope | "ALL",
  language: UiLanguage = "vi",
) {
  const labels = IDEA_CREATIVE_SCOPE_LABELS[value];
  return translateLegacyMessage(language, labels[0], labels[1]);
}
