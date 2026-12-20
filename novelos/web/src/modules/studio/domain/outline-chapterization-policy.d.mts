import type { StoryGraphNodeInput } from "@/modules/studio/domain/story-graph-editor.types";
import type { StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";

export type OutlineChapterizationPlan = {
  eligibleNodeIds: string[];
  alreadyReadyNodeIds: string[];
  unreviewedReadyNodeIds: string[];
  reviewedReadyNodeIds: string[];
  warningNodeIds: string[];
  warnings: Array<{ id: string; reasons: string[] }>;
  /** @deprecated Compatibility field; workflow readiness no longer blocks chapterization. */
  blockedNodeIds: string[];
  /** @deprecated Compatibility field; always empty for workflow readiness. */
  blocked: Array<{ id: string; reasons: string[] }>;
};

export function planOutlineChapterization(graph?: StoryGraphView | null): OutlineChapterizationPlan;
export function automatedOutlineNodeInput(node: StoryGraphNode): StoryGraphNodeInput;
export function reviewedOutlineNodeInput(node: StoryGraphNode): StoryGraphNodeInput;
