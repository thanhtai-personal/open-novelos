import { authenticatedCloudRequest } from "@/modules/workspace-sync/infrastructure/cloud-workspace.gateway";

/** CURRENT outline depth and chapter-map counts for Studio Home (server: GET /projects/:id/story-progress). */
export type HomeStoryProgress = {
  scope: "CURRENT";
  outline: {
    id: string;
    title: string;
    depth: number;
    status: string;
    version: number;
    readyForChapterMap: boolean;
    gapCount: number;
  } | null;
  chapterMapCount: number;
  chapterCount: number;
  approvedChapterCount: number;
};

export function getHomeStoryProgress(projectId: string) {
  return authenticatedCloudRequest<HomeStoryProgress>(
    `/projects/${encodeURIComponent(projectId)}/story-progress`,
  );
}
