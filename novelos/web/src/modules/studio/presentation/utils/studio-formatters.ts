import { CRITICAL_DIMENSIONS } from "@/modules/studio/domain/studio.constants";
import type { ProjectDashboard, StudioSettingsInput } from "@/modules/studio/domain/studio.types";
import type { StudioRow } from "@/modules/studio/domain/studio.view-types";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate, formatUiDecimal } from "@/shared/i18n/formatters";
import { translateLegacyMessage } from "@/shared/i18n/catalog";

export function shortHash(value: string | null, language: UiLanguage = "vi") {
  return value ? value.slice(0, 12) : translateLegacyMessage(language, "chưa đồng bộ", "not synced");
}

export function humanBytes(value = 0, language: UiLanguage = "vi") {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${formatUiDecimal(value / 1024, language)} KB`;
  return `${formatUiDecimal(value / 1024 / 1024, language)} MB`;
}

export function humanDate(value: unknown, language: UiLanguage = "vi") {
  if (!value) return "—";
  return formatUiDate(String(value), language);
}

function humanizeKey(value: string) {
  const humanized = value.trim().replace(/[_-]+/g, " ").toLowerCase();
  return humanized ? humanized.charAt(0).toUpperCase() + humanized.slice(1) : "";
}

const STATUS_LABELS: Record<string, readonly [string, string]> = {
  active: ["Đang hoạt động", "Active"],
  archived: ["Đã lưu trữ", "Archived"],
  building: ["Đang xây dựng", "Building"],
  paused: ["Tạm dừng", "Paused"],
  complete: ["Hoàn tất", "Complete"],
  pending: ["Chờ chạy", "Pending"],
  running: ["Đang chạy", "Running"],
  completed: ["Hoàn tất", "Completed"],
  failed: ["Thất bại", "Failed"],
  open: ["Chưa trả", "Open"],
  paid_off: ["Đã trả", "Paid off"],
  unknown: ["Không rõ", "Unknown"],
  draft: ["Bản nháp", "Draft"],
  ready: ["Bản sẵn sàng", "Ready"],
  raw: ["Bản thô", "Raw draft"],
  approved: ["Đã duyệt", "Approved"],
  planned: ["Chưa viết", "Planned"],
  current: ["Hiện hành", "Current"],
  stale: ["Đã cũ, cần cập nhật", "Outdated"],
};

export function statusLabel(value: unknown, language: UiLanguage = "vi") {
  const status = String(value ?? "").toLowerCase();
  const pair = STATUS_LABELS[status];
  if (pair) return translateLegacyMessage(language, pair[0], pair[1]);
  return humanizeKey(status) || translateLegacyMessage(language, "Không rõ", "Unknown");
}

const SOURCE_CATEGORY_LABELS: Record<string, readonly [string, string]> = {
  canon: ["Tàng Thư Các", "Library Pavilion"],
  character: ["Nhân vật", "Character"],
  "chapter-list": ["Danh sách chương", "Chapter list"],
  outline: ["Dàn ý", "Outline"],
  prose: ["Chính văn", "Prose"],
  governance: ["Quy tắc", "Governance"],
  "writing-rule": ["Quy tắc viết", "Writing rules"],
  "writing-craft": ["Kỹ thuật viết", "Writing craft"],
  "writing-genre": ["Thể loại", "Genre"],
  "writing-example": ["Mẫu tốt", "Good example"],
  "writing-contrast": ["Mẫu đối chiếu", "Contrast example"],
  "writing-anti-pattern": ["Lỗi cần tránh", "Anti-pattern"],
  "writing-rubric": ["Tiêu chí chấm", "Evaluation rubric"],
  style: ["Phong cách", "Style"],
  supporting: ["Tham khảo", "Reference"],
  world_state: ["Trạng thái thế giới", "World state"],
  timeline: ["Dòng thời gian", "Timeline"],
  style_guide: ["Hướng dẫn phong cách", "Style guide"],
  "style-guide": ["Hướng dẫn phong cách", "Style guide"],
  world: ["Thế giới", "World"],
  faction: ["Thế lực", "Faction"],
  location: ["Địa điểm", "Location"],
  power: ["Hệ sức mạnh", "Power system"],
  foreshadowing: ["Phục bút", "Foreshadowing"],
  motif: ["Mô-típ", "Motif"],
  idea: ["Ý tưởng", "Idea"],
};

export function sourceCategoryLabel(value: unknown, language: UiLanguage = "vi") {
  const key = String(value ?? "");
  const pair = SOURCE_CATEGORY_LABELS[key];
  if (pair) return translateLegacyMessage(language, pair[0], pair[1]);
  return humanizeKey(key) || translateLegacyMessage(language, "Nguồn", "Source");
}

// Compatibility aliases for call sites that have not migrated yet.
export const statusVi = statusLabel;
export const sourceCategoryVi = sourceCategoryLabel;

export function textOf(row: StudioRow, ...keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

export function sourceOf(row: StudioRow) {
  const source = row.source;
  if (source && typeof source === "object") {
    const record = source as StudioRow;
    return { path: textOf(record, "path"), line: Number(record.line ?? 0) || null };
  }
  const derived = Array.isArray(row.derivedFrom) ? row.derivedFrom.map(String) : [];
  return { path: derived[0] ?? "", line: null };
}

export function settingsFromDashboard(data: ProjectDashboard): StudioSettingsInput {
  const config = (data.config ?? {}) as StudioRow;
  const ai = (config.ai && typeof config.ai === "object" ? config.ai : {}) as StudioRow;
  const providers = (ai.providers && typeof ai.providers === "object" ? ai.providers : {}) as StudioRow;
  const ollama = (providers.ollama && typeof providers.ollama === "object" ? providers.ollama : {}) as StudioRow;
  const writing = (config.writingRuntime && typeof config.writingRuntime === "object" ? config.writingRuntime : {}) as StudioRow;
  const writingProfile = (config.writingProfile && typeof config.writingProfile === "object" ? config.writingProfile : {}) as StudioRow;
  const projectGlossary = (writingProfile.projectGlossary && typeof writingProfile.projectGlossary === "object" ? writingProfile.projectGlossary : {}) as StudioRow;
  const publishing = (config.publishing && typeof config.publishing === "object" ? config.publishing : {}) as StudioRow;
  return {
    ollama: {
      baseUrl: textOf(ollama, "baseUrl") || data.ollama.baseUrl || "http://127.0.0.1:11434",
      model: textOf(ollama, "model") || data.ollama.model || "qwen3.5:9b",
      temperature: Number(ollama.temperature ?? 0.72),
      numCtx: Number(ollama.numCtx ?? 32768),
      timeoutMs: Number(ollama.timeoutMs ?? 900000),
      autoCritique: Boolean(ollama.autoCritique ?? true),
      maxRevisionPasses: Number(ollama.maxRevisionPasses ?? 1),
    },
    writing: {
      // Missing legacy settings must preserve the free-form author flow.
      requireScenePlan: Boolean(writing.requireScenePlan ?? false),
      requireWritingEval: Boolean(writing.requireWritingEval ?? false),
      blockOnCriticalFail: false,
      criticalDimensions: Array.isArray(writing.criticalDimensions)
        ? writing.criticalDimensions.map(String)
        : CRITICAL_DIMENSIONS.map(({ key }) => key),
    },
    writingProfile: {
      language: textOf(writingProfile, "language") || "vi",
      primaryGenre: textOf(writingProfile, "primaryGenre") || "xianxia",
      secondaryGenres: Array.isArray(writingProfile.secondaryGenres) ? writingProfile.secondaryGenres.map(String) : [],
      styleProfile: Array.isArray(writingProfile.styleProfile) ? writingProfile.styleProfile.map(String) : ["cinematic", "restrained"],
      register: textOf(writingProfile, "register") || "neutral",
      classicalLevel: Number(writingProfile.classicalLevel ?? 0),
      hanVietLevel: textOf(writingProfile, "hanVietLevel") || "medium",
      englishUsage: textOf(writingProfile, "englishUsage") || "technical-only",
      dialogue: textOf(writingProfile, "dialogue") || "natural",
      description: textOf(writingProfile, "description") || "medium",
      proseDensity: textOf(writingProfile, "proseDensity") || "medium",
      projectGlossary: {
        preferred: Array.isArray(projectGlossary.preferred) ? projectGlossary.preferred.map(String) : [],
        protectedTerms: Array.isArray(projectGlossary.protectedTerms) ? projectGlossary.protectedTerms.map(String) : [],
        forbidden: Array.isArray(projectGlossary.forbidden) ? projectGlossary.forbidden.map(String) : [],
        allowedEnglish: Array.isArray(projectGlossary.allowedEnglish) ? projectGlossary.allowedEnglish.map(String) : ["AI", "GPS"],
      },
    },
    publishing: {
      publicWebsiteUrl: textOf(publishing, "publicWebsiteUrl") || "https://example.com",
    },
  };
}
