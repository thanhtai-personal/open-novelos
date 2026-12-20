import { syncAiGeneratedLocalSaveToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";

const CHAPTER_LIST_DRAFT_PATH = ".novelos/plans/chapter-list/draft.json";

export function syncChapterListDraftToCloud(remoteProjectId?: string | null) {
  return syncAiGeneratedLocalSaveToCloud(remoteProjectId, [CHAPTER_LIST_DRAFT_PATH]);
}
