import {
  buildWorkspaceIdeaProjectScaffold,
} from "@/modules/studio/domain/workspace-idea-project-scaffold.mjs";
import type {
  WorkspaceIdeaProjectSeed,
} from "@/modules/studio/domain/workspace-idea-project-scaffold.mjs";
import type { LocalWorkspace } from "@/modules/workspace-sync/infrastructure/local-workspace";
import {
  ensureWorkspaceDirectory,
  readWorkspaceText,
  writeWorkspaceText,
} from "@/modules/workspace-sync/infrastructure/local-workspace-files";

export interface LocalWorkspaceIdeaProject {
  projectId: string;
  workspaceId: string;
  workspaceName: string;
  folderName: string;
  sourceIdeaId: string;
}

export async function bootstrapLocalWorkspaceFromIdea(
  workspace: LocalWorkspace,
  idea: WorkspaceIdeaProjectSeed,
): Promise<LocalWorkspaceIdeaProject> {
  const scaffold = buildWorkspaceIdeaProjectScaffold(idea);
  const entries = Object.entries(scaffold.files);
  const occupied = await Promise.all(
    entries.map(async ([path]) => [path, await readWorkspaceText(workspace.handle, path)] as const),
  );
  const conflict = occupied.find(([, content]) => content !== null);
  if (conflict) {
    throw new Error(
      `Local Workspace đã có dữ liệu tại ${conflict[0]}. Hãy chọn một thư mục trống để tạo dự án mới.`,
    );
  }

  for (const directory of scaffold.directories) {
    await ensureWorkspaceDirectory(workspace.handle, directory);
  }
  for (const [path, content] of entries) {
    await writeWorkspaceText(workspace.handle, path, content, null);
  }

  return {
    projectId: scaffold.projectId,
    workspaceId: workspace.manifest.workspaceId,
    workspaceName: workspace.manifest.name,
    folderName: workspace.handle.name,
    sourceIdeaId: idea.id,
  };
}
