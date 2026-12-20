export function isAuthoringWorkspaceQueryEnabled(projectId: string, chapter?: number): boolean;
export function shouldRetryAuthoringWorkspaceQuery(failureCount: number, error: unknown): boolean;
export function resolveAuthorChapterSelection(selectedChapter: number | undefined, rows?: Array<{ chapter: number }>): number | undefined;
export function resolveAuthorEditorLoadState(input: {
  registryPending: boolean;
  chapterCount: number;
  workspacePending: boolean;
  hasWorkspace: boolean;
  hasError: boolean;
}): "loading" | "unavailable" | "error" | "ready";

export function authoringWorkspaceIdentity(projectId: string, workspace: { chapter?: number; draftPath?: string | null } | null | undefined): string;
