import { workspaceIdeasApi } from '@/modules/studio/api/workspace-ideas.api';

export const workspaceIdeasService = {
  list: workspaceIdeasApi.list,
  create: workspaceIdeasApi.create,
  update: workspaceIdeasApi.update,
  archive: workspaceIdeasApi.archive,
  createProjectFromIdea: workspaceIdeasApi.createProjectFromIdea,
};
