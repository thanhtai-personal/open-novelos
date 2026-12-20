export interface WorkspaceIdeaProjectSeed {
  id: string;
  title: string;
  type: string;
  scope: string;
  priority: string;
  tags?: string;
  summary?: string;
  storyValue?: string;
  constraints?: string;
  notes?: string;
}

export interface WorkspaceIdeaProjectScaffold {
  projectId: string;
  directories: string[];
  files: Record<string, string>;
}

export function localProjectIdForIdea(title: string): string;
export function buildWorkspaceIdeaProjectScaffold(
  idea: WorkspaceIdeaProjectSeed,
  options?: { projectId?: string; now?: string },
): WorkspaceIdeaProjectScaffold;
