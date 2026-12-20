import type { ChapterRegistryRow } from "@/modules/studio/domain/chapter-registry.types";

export function compareChapterRegistryRows(left: ChapterRegistryRow, right: ChapterRegistryRow): number;
export function orderChapterRegistryRows(rows: readonly ChapterRegistryRow[] | null | undefined): ChapterRegistryRow[];
export function nextChapterRegistryNumber(rows: readonly ChapterRegistryRow[] | null | undefined): number;
