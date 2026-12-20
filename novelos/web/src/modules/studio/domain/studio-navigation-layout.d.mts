import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export type ProjectDestination =
  | "write" | "overview" | "plan" | "review" | "publish" | "knowledge"
  | "bible" | "quality" | "skills" | "source-sync" | "statistics" | "ai-config" | "settings";

export const PROJECT_DESTINATIONS: ReadonlyArray<{ key: ProjectDestination; label: string; labelEn: string; }>;
export const PROJECT_NAV_GROUPS: ReadonlyArray<{ label: string; labelEn: string; items: readonly ProjectDestination[]; }>;
export const PROJECT_SUBVIEWS: Partial<Record<ProjectDestination, ReadonlyArray<{ key: string; label: string; labelEn: string; }>>>;
export function canAccessGlobalStudioItem(href: string, role: string): boolean;
export function projectDestinationHref(projectId: string, destination: ProjectDestination, view?: string): string;
export function projectRouteToStudioTab(destination: ProjectDestination, view?: string): StudioTab;
export function projectDestinationForStudioTab(tab: StudioTab): readonly [ProjectDestination, string?];
