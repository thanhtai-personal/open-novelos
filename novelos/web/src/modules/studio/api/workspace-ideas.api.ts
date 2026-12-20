import {
  archiveCloudWorkspaceIdea,
  createCloudProjectFromWorkspaceIdea,
  createCloudWorkspaceIdea,
  listCloudWorkspaceIdeas,
  updateCloudWorkspaceIdea,
} from "@/modules/studio/infrastructure/workspace-ideas.gateway";

export const workspaceIdeasApi = {
  list: listCloudWorkspaceIdeas,
  create: createCloudWorkspaceIdea,
  update: updateCloudWorkspaceIdea,
  archive: archiveCloudWorkspaceIdea,
  createProjectFromIdea: createCloudProjectFromWorkspaceIdea,
};
