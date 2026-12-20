import type { ChapterRegistryRow } from "@/modules/studio/domain/chapter-registry.types";
import { orderChapterRegistryRows } from "@/modules/studio/domain/chapter-registry-ordering.mjs";
import { chapterRegistryApi } from "@/modules/studio/api/chapter-registry.api";

export const chapterRegistryService = {
  async get(projectId: string) {
    const view = await chapterRegistryApi.getChapterRegistry({ data: { projectId } });
    return {
      ...view,
      draftRows: orderChapterRegistryRows(view.draftRows),
      sourceRows: orderChapterRegistryRows(view.sourceRows),
    };
  },
  saveDraft(projectId: string, rows: ChapterRegistryRow[]) {
    return chapterRegistryApi.saveChapterRegistryDraft({ data: { projectId, rows: orderChapterRegistryRows(rows) } });
  },
  reloadFromSource(projectId: string) {
    return chapterRegistryApi.reloadChapterRegistryFromSource({ data: { projectId } });
  },
  createReady(projectId: string) {
    return chapterRegistryApi.createChapterRegistryReady({ data: { projectId } });
  },
};
