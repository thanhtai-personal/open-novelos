import { isCloudProjectId } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";
import {
  projectRouteToStudioTab,
  type ProjectDestination,
} from "@/modules/studio/domain/studio-navigation-layout.mjs";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

const PROJECT_DESTINATION_KEYS = new Set<ProjectDestination>([
  "write", "overview", "plan", "review", "publish", "knowledge", "bible",
  "quality", "skills", "source-sync", "statistics", "ai-config", "settings",
]);

export function isProjectDestination(value: string): value is ProjectDestination {
  return PROJECT_DESTINATION_KEYS.has(value as ProjectDestination);
}

export function legacyCloudProjectDestination(
  projectId: string,
  destination: ProjectDestination,
  view?: string,
): { projectId: string; tab: StudioTab } | null {
  return isCloudProjectId(projectId)
    ? { projectId, tab: projectRouteToStudioTab(destination, view) }
    : null;
}
