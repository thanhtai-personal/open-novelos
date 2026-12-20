import type { ChapterRegistryRow, ChapterRegistryView } from "@/modules/studio/domain/chapter-registry.types";

export type ChapterRegistryDisplayMode = "draft" | "source";

export function resolveChapterRegistryDisplayMode(
  view: Pick<ChapterRegistryView, "draftSourceChanged"> | null | undefined,
  requestedMode?: ChapterRegistryDisplayMode,
): ChapterRegistryDisplayMode;

export function chapterRegistryRowsForMode(
  view: Pick<ChapterRegistryView, "draftRows" | "sourceRows"> | null | undefined,
  mode: ChapterRegistryDisplayMode,
): ChapterRegistryRow[];
