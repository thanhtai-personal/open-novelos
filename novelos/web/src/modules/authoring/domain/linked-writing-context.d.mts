import type { StoryGraphView } from "../../studio/domain/studio.types";
export type LinkedWritingContextItem = {
  id: string; label: string; kind: string; status: string;
  relation: string; origin: "plan" | "edge"; sourcePaths: string[]; summary: string;
};
export type LinkedWritingContextResult = {
  available: boolean; chapterMatched: boolean; items: LinkedWritingContextItem[]; truncated: boolean;
};
export function selectLinkedWritingContext(input: {
  graph: StoryGraphView | null | undefined;
  chapterNumber: number;
  chapterSourceRef?: string;
  chapterSyncId?: string;
  outlineNodeIds?: string[];
  canonNodeIds?: string[];
}): LinkedWritingContextResult;
