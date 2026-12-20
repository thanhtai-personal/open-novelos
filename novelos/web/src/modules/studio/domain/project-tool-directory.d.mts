import type { StudioTab } from "./studio.view-types";
export type ProjectToolCategory = "operations" | "diagnostics";
export type ProjectToolKey = "publishing" | "sync" | "ai" | "audit" | "health" | "statistics" | "settings";
export type ProjectToolEntry = {
  key: ProjectToolKey;
  category: ProjectToolCategory;
  tab: StudioTab;
  vi: string;
  en: string;
  descriptionVi: string;
  descriptionEn: string;
};
export type ProjectToolCategoryDefinition = {
  key: ProjectToolCategory;
  vi: string; en: string;
  descriptionVi: string; descriptionEn: string;
};
export const PROJECT_TOOL_CATEGORIES: readonly ProjectToolCategoryDefinition[];
export const PROJECT_TOOL_ENTRIES: readonly ProjectToolEntry[];
