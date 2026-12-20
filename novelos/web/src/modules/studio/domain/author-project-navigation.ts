import { projectDestinationHref, projectRouteToStudioTab, type ProjectDestination } from "./studio-navigation-layout.mjs";

export type AuthorProject = { id: string; source: "local" | "cloud" };
const RECENT_PREFIX = "novelos:recent-author-project:v1:";

/** Remember only project ID, never manuscript content, tokens or credentials. */
export function rememberLastOpenedProject(userId: string, pathname: string): void {
  const projectId = projectIdFromPath(pathname);
  if (!userId || !projectId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENT_PREFIX + userId, projectId);
  } catch {
    // Storage is optional; author navigation still works without it.
  }
}

export function readLastOpenedProject(userId: string): string | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(RECENT_PREFIX + userId) || null;
  } catch {
    return null;
  }
}

/** Path is a preference only, never evidence of access rights. */
export function projectIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/([^/]+)(?:\/|$)/u);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]);
    return id && !id.includes("/") && !id.includes("\\") ? id : null;
  } catch {
    return null;
  }
}

export function selectResumeProject<T extends { id: string }>(
  projects: readonly T[],
  lastOpenedId: string | null,
): T | undefined {
  return (lastOpenedId ? projects.find((item) => item.id === lastOpenedId) : undefined)
    ?? projects[0];
}

/** Keep Cloud query-tab routes separate from Local destination routes. */
export function authorProjectActionHref(
  project: AuthorProject,
  destination: ProjectDestination,
  view?: string,
): string {
  if (project.source === "local") {
    return projectDestinationHref(project.id, destination, view);
  }
  return `/projects/${encodeURIComponent(project.id)}?tab=${encodeURIComponent(projectRouteToStudioTab(destination, view))}`;
}
