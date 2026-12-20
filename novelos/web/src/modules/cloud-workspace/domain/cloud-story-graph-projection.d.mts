import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { StoryReviewListItem } from "@/modules/reviews/domain/review.types";

export type UnifiedCloudStoryGraph = StoryGraphView & {
  projectionSource?: "SNAPSHOT_PLUS_CLOUD_CURRENT" | "CLOUD_CURRENT";
};

// Generation pinned to the timeline checkpoint that owns the projections
// (mergeChapterTimeline writes generatedAt + sourceKnowledgeVersion into the
// checkpoint contentJson). Null when the caller has no checkpoint generation
// — e.g. the paged Cloud path, where the timeline endpoints do not return
// one; the overlay then omits `generation` from the projection nodes.
export type CloudTimelineGeneration = {
  timelineGeneratedAt?: string | null;
  sourceKnowledgeVersion?: string | number | null;
} | null;

export type CloudTimelineProfileInput = {
  id: string;
  label: string;
  sourcePath?: string;
};

export function buildUnifiedCloudStoryGraph(
  snapshotGraph: StoryGraphView | null | undefined,
  records?: WorkspaceSyncRecord[],
  reviewRows?: StoryReviewListItem[],
  timelinePoints?: readonly unknown[],
  profiles?: CloudTimelineProfileInput[],
  generation?: CloudTimelineGeneration,
): UnifiedCloudStoryGraph | null;

// Layers Character Projection nodes from chapter-timeline points onto an
// already-built unified graph. Idempotent; a snapshot node and a checkpoint
// node with the same id never duplicate (spec §9.8).
export function layerTimelineProjectionsOntoCloudGraph(
  graph: StoryGraphView,
  timelinePoints?: readonly unknown[],
  profiles?: CloudTimelineProfileInput[],
  generation?: CloudTimelineGeneration,
): StoryGraphView;

// Same layering for a bounded graph page: only page nodes plus projection
// nodes attached to a page chapter (and their character targets) survive,
// so the overlay never leaks off-page chapters into the page.
export function layerTimelineProjectionsOntoPagedCloudGraph(
  pageGraph: StoryGraphView,
  timelinePoints?: readonly unknown[],
  profiles?: CloudTimelineProfileInput[],
  generation?: CloudTimelineGeneration,
): StoryGraphView;
