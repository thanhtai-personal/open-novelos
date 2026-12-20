import type { StoryGraphNodeInput } from "@/modules/studio/domain/story-graph-editor.types";
import type { JsonObject, JsonValue, StoryGraphNode } from "@/modules/studio/domain/studio.types";

export type StoryGraphFieldKind = "text" | "textarea" | "number" | "boolean" | "string-list" | "number-list" | "json";

export type StoryGraphDataFieldDraft = {
  key: string;
  label: string;
  kind: StoryGraphFieldKind;
  raw: string | boolean;
};

export type StoryGraphNodeFormDraft = {
  id: string;
  kind: string;
  subtype: string;
  label: string;
  status: string;
  dataFields: StoryGraphDataFieldDraft[];
};

const OUTLINE_FIELDS = [
  "next", "characters", "canons", "motifs", "resources",
  "story", "decisiveChoice", "consequence", "carryover", "parentId", "resolution", "summary", "storyPromise", "emotionalPromise", "marketingHooks", "spoilerSafeHooks",
  "childIntent", "arcRole", "startState", "nearDesire", "stakes", "opposition", "actionChain", "resistance",
  "turningPoint", "climax", "endState", "relationshipMovement", "capabilityMovement", "worldMovement",
  "readerFeeling", "mustDescribe", "describeLightly", "povKnowledge", "authorSecret", "characterRefs",
  "worldRefs", "canonRefs", "continuityIn", "continuityOut", "foreshadowIntent", "chapterizationGate",
  "bugAudit", "canonAudit", "flowAudit", "reviewState", "openDecisions",
] as const;

const MULTILINE_FIELDS = new Set([
  ...OUTLINE_FIELDS,
  "story", "summary", "storyPromise", "emotionalPromise", "marketingHooks", "spoilerSafeHooks", "childIntent", "note", "setup", "expectedPayoff", "actualPayoff", "text", "description", "content",
]);

const LABELS: Record<string, string> = {
  next: "Node kế tiếp",
  characters: "Nhân vật sử dụng",
  canons: "Canon sử dụng",
  motifs: "Motif sử dụng",
  resources: "Tài nguyên sử dụng",
  story: "Chuyện diễn ra",
  decisiveChoice: "Lựa chọn quyết định",
  consequence: "Cái giá / hậu quả",
  carryover: "Móc nối sang chặng sau",
  parentId: "Outline cha",
  resolution: "Độ phân giải",
  storyPromise: "Lời hứa truyện",
  emotionalPromise: "Lời hứa cảm xúc",
  marketingHooks: "Hook quảng bá",
  spoilerSafeHooks: "Hook không spoiler",
  childIntent: "Hướng hạ tầng",
  arcRole: "Vai trò arc",
  startState: "Trạng thái đầu",
  nearDesire: "Mục tiêu gần",
  stakes: "Cái giá",
  opposition: "Lực đối kháng",
  actionChain: "Chuỗi hành động / nhân quả",
  resistance: "Kháng lực",
  turningPoint: "Điểm ngoặt",
  climax: "Cao trào",
  endState: "Trạng thái cuối",
  relationshipMovement: "Biến động quan hệ",
  capabilityMovement: "Biến động năng lực",
  worldMovement: "Biến động thế giới",
  readerFeeling: "Cảm giác người đọc",
  mustDescribe: "Phải miêu tả",
  describeLightly: "Miêu tả nhẹ",
  povKnowledge: "POV biết gì",
  authorSecret: "Bí mật tác giả",
  characterRefs: "Node / source nhân vật",
  worldRefs: "Node / source thế giới",
  canonRefs: "Canon bundle",
  continuityIn: "Continuity vào",
  continuityOut: "Continuity ra",
  foreshadowIntent: "Ý định phục bút",
  chapterizationGate: "Cổng chia chương",
  bugAudit: "Review BUG",
  canonAudit: "Review canon",
  flowAudit: "Review mạch truyện",
  reviewState: "Trạng thái review",
  openDecisions: "Quyết định còn mở",
  chapter: "Số chương",
  title: "Tiêu đề",
  summary: "Tóm tắt",
  plannedOutlineNodeIds: "Arc dự kiến",
  settled: "Đã chốt",
  declaredStatus: "Trạng thái khai báo",
  placementOutlineIds: "Arc đặt phục bút",
  payoffOutlineIds: "Arc trả phục bút",
  placementChapters: "Chương đặt phục bút",
  payoffChapters: "Chương trả phục bút",
  aliases: "Tên khác",
  note: "Ghi chú",
  artifactKind: "Loại source",
};

export function storyGraphFieldLabel(key: string) {
  return LABELS[key] ?? key.replace(/([A-Z])/g, " $1").trim();
}

export function createStoryGraphNodeFormDraft(node?: StoryGraphNode | null, fallbackKind = "fact"): StoryGraphNodeFormDraft {
  const kind = node?.kind || fallbackKind;
  const data = node && isObject(node.data) ? node.data : defaultData(kind);
  return {
    id: node?.id ?? "",
    kind,
    subtype: node?.subtype ?? defaultSubtype(kind),
    label: node?.label ?? "",
    status: node?.status ?? defaultStatus(kind),
    dataFields: orderedEntries(data, kind).map(([key, value]) => toField(key, value)),
  };
}

export function storyGraphNodeInputFromDraft(draft: StoryGraphNodeFormDraft): StoryGraphNodeInput {
  const data: JsonObject = {};
  for (const field of draft.dataFields) data[field.key] = parseField(field);
  return {
    id: draft.id.trim(),
    kind: draft.kind.trim(),
    subtype: draft.subtype.trim(),
    label: draft.label.trim(),
    status: draft.status.trim(),
    data,
  };
}

export function updateStoryGraphDataField(
  fields: StoryGraphDataFieldDraft[],
  key: string,
  raw: string | boolean,
) {
  return fields.map((field) => field.key === key ? { ...field, raw } : field);
}

function defaultData(kind: string): JsonObject {
  if (kind === "outline") return {
    ...Object.fromEntries(OUTLINE_FIELDS.map((key) => [
      key,
      key.endsWith("Refs") ? [] : key === "resolution" ? "arc" : "",
    ])),
    next: null, characters: [], canons: [], motifs: [], resources: [],
  };
  if (kind === "chapter") return { chapter: 1, title: "", summary: "", next: null,
    characters: [], canons: [], motifs: [], resources: [], plannedOutlineNodeIds: [], settled: false };
  if (kind === "foreshadow") return { declaredStatus: "OPEN", note: "", placementOutlineIds: [], payoffOutlineIds: [], placementChapters: [], payoffChapters: [] };
  if (kind === "character") return { aliases: [], note: "" };
  if (kind === "faction") return { aliases: [], note: "" };
  return { note: "" };
}

function defaultSubtype(kind: string) {
  if (kind === "outline") return "arc";
  if (kind === "chapter") return "planned";
  if (kind === "foreshadow") return "foreshadow";
  return kind;
}

function defaultStatus(kind: string) {
  if (kind === "outline") return "DRAFT_REVIEW";
  if (kind === "chapter") return "planned";
  if (kind === "foreshadow") return "OPEN";
  return "current";
}

function orderedEntries(data: JsonObject, kind: string) {
  const rank = new Map<string, number>((kind === "outline" ? OUTLINE_FIELDS : []).map((key, index) => [key, index]));
  return Object.entries(data).sort(([a], [b]) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999) || a.localeCompare(b));
}

function toField(key: string, value: JsonValue): StoryGraphDataFieldDraft {
  if (typeof value === "boolean") return { key, label: storyGraphFieldLabel(key), kind: "boolean", raw: value };
  if (typeof value === "number") return { key, label: storyGraphFieldLabel(key), kind: "number", raw: String(value) };
  if (Array.isArray(value) && ((value.length === 0 && /Chapters$/.test(key)) || (value.length > 0 && value.every((item) => typeof item === "number")))) {
    return { key, label: storyGraphFieldLabel(key), kind: "number-list", raw: value.map(String).join("\n") };
  }
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return { key, label: storyGraphFieldLabel(key), kind: "string-list", raw: value.map(String).join("\n") };
  }
  if (value && typeof value === "object") return { key, label: storyGraphFieldLabel(key), kind: "json", raw: JSON.stringify(value, null, 2) };
  const raw = value == null ? "" : String(value);
  return { key, label: storyGraphFieldLabel(key), kind: MULTILINE_FIELDS.has(key) || raw.length > 100 ? "textarea" : "text", raw };
}

function parseField(field: StoryGraphDataFieldDraft): JsonValue {
  if (field.kind === "boolean") return Boolean(field.raw);
  const raw = String(field.raw);
  if (field.key === "next" && !raw.trim()) return null;
  if (field.kind === "number") {
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error("Giá trị “" + field.label + "” phải là số.");
    return value;
  }
  if (field.kind === "string-list") return raw.split(/[\n,;]/).map((item) => item.trim()).filter(Boolean);
  if (field.kind === "number-list") return raw.split(/[\n,;]/).map((item) => Number(item.trim())).filter(Number.isFinite);
  if (field.kind === "json") {
    try { return JSON.parse(raw) as JsonValue; }
    catch { throw new Error("JSON của “" + field.label + "” không hợp lệ."); }
  }
  return raw.normalize("NFC");
}

function isObject(value: JsonValue): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
