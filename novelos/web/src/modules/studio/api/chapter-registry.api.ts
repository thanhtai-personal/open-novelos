import {
  createChapterRegistryReady,
  getChapterRegistry,
  reloadChapterRegistryFromSource,
  saveChapterRegistryDraft,
} from "@/modules/studio/infrastructure/chapter-registry.functions";

export const chapterRegistryApi = {
  getChapterRegistry,
  saveChapterRegistryDraft,
  reloadChapterRegistryFromSource,
  createChapterRegistryReady,
} as const;
