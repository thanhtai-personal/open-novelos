import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { StoryGraphDisplayMode } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { reviewListQuery } from "@/modules/reviews/queries/reviews.queries";

export function useCloudStoryGraphState(projectId: string | undefined, cloudSource: boolean) {
  const [outlineMode, setOutlineMode] = useState<StoryGraphDisplayMode>("list");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [createKind, setCreateKind] = useState<string | null>(null);
  const outlineReviews = useQuery({
    ...reviewListQuery(projectId ?? null, "OUTLINE_LIFECYCLE"),
    refetchOnMount: "always",
    enabled: cloudSource && Boolean(projectId),
  });
  return {
    outlineMode, setOutlineMode, selectedNodeId, setSelectedNodeId,
    detailsOpen, setDetailsOpen, createKind, setCreateKind, outlineReviews,
  };
}
