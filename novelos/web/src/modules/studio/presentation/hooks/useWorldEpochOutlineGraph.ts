import { useMemo, useState } from "react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryGraphDisplayMode } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { buildWorldEpochOutlinePositions } from "@/modules/studio/presentation/components/graph/layout/buildWorldEpochOutlinePositions";
import { selectWorldEpochOutlineSubgraph } from "@/modules/studio/presentation/utils/worldHistoryProjection.mjs";

const PAGE_SIZE = 12;

export function useWorldEpochOutlineGraph({
  nodes,
  edges,
  epochId,
  totalOutlines,
}: {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  epochId: string;
  totalOutlines: number;
}) {
  const [mode, setMode] = useState<StoryGraphDisplayMode>("graph");
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(totalOutlines / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const offset = safePage * PAGE_SIZE;
  const subgraph = useMemo(
    () => selectWorldEpochOutlineSubgraph(nodes, edges, epochId, { offset, limit: PAGE_SIZE }),
    [edges, epochId, nodes, offset],
  );
  const positions = useMemo(
    () => buildWorldEpochOutlinePositions(subgraph.nodes, epochId),
    [epochId, subgraph.nodes],
  );
  const outlineOrder = useMemo(
    () => subgraph.nodes.filter((node) => node.kind === "outline").map((node) => node.id),
    [subgraph.nodes],
  );

  return {
    mode,
    setMode,
    pageCount,
    safePage,
    subgraph,
    positions,
    outlineOrder,
    firstVisible: subgraph.totalOutlines ? offset + 1 : 0,
    lastVisible: Math.min(offset + PAGE_SIZE, subgraph.totalOutlines),
    previousPage: () => setPage(Math.max(0, safePage - 1)),
    nextPage: () => setPage(Math.min(pageCount - 1, safePage + 1)),
  };
}
