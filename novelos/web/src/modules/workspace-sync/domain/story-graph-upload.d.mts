import type { StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";

export function storyGraphUploadBatches(
  graph: StoryGraphView,
  nodeBatchSize?: number,
): { nodes: StoryGraphNode[][] };

export function storyGraphViewMeta(graph: StoryGraphView): Pick<
  StoryGraphView,
  "status" | "counts" | "coverage" | "linkedLists" | "issues"
>;

export function needsStoryGraphUpload(
  localHash: string | null | undefined,
  cloudHash: string | null | undefined,
): boolean;
