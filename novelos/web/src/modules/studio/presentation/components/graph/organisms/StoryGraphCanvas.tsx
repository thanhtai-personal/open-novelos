import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ViewportPortal,
  type Edge,
} from "@xyflow/react";
import { useMemo } from "react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryFlowNode } from "@/modules/studio/presentation/components/graph/molecules/StoryGraphNode";
import { storyGraphNodeTypes } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNodeRegistry";
import {
  buildStoryFlowEdges,
  buildStoryFlowNodes,
  storyGraphMiniMapColor,
} from "@/modules/studio/presentation/components/storyGraphFlowLayout";
import { GraphLegend } from "@/modules/studio/presentation/components/graph/atoms/GraphLegend";
import { buildOutlineGroupedPositions } from "@/modules/studio/presentation/components/graph/layout/buildOutlineGroupedPositions";
import { ObstacleAvoidingEdge } from "@/modules/studio/presentation/components/graph/edges/ObstacleAvoidingEdge";
import type { StoryNodePosition } from "@/modules/studio/presentation/components/graph/layout/buildOutlineGroupedPositions";
import { OUTLINE_LEVEL_GAP_Y, outlineResolutionLane, outlineResolutionSections } from "@/modules/studio/presentation/components/graph/layout/outlineResolution.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

import "@xyflow/react/dist/style.css";

const storyGraphEdgeTypes = { obstacleAvoiding: ObstacleAvoidingEdge };

export function StoryGraphCanvas({
  nodes,
  edges,
  selectedId,
  onSelect,
  preferredOrderIds = [],
  layoutMode = "lanes",
  positionById,
  compact = false,
  centerSelected = false,
  minimal = false,
}: {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  selectedId?: string | null;
  onSelect?: (node: StoryGraphNode) => void;
  preferredOrderIds?: string[];
  layoutMode?: "lanes" | "outline-groups";
  positionById?: Map<string, StoryNodePosition>;
  compact?: boolean;
  centerSelected?: boolean;
  minimal?: boolean;
}) {
  const { t } = useUiLanguage();
  const order = useMemo(() => new Map(preferredOrderIds.map((id, index) => [id, index])), [preferredOrderIds]);
  const visibleEdges = useMemo(() => {
    const nodeIds = new Set(nodes.map((node) => node.id));
    return edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to));
  }, [edges, nodes]);
  const resolvedPositions = useMemo(
    () => positionById ?? (layoutMode === "outline-groups"
      ? buildOutlineGroupedPositions(nodes, visibleEdges, order)
      : undefined),
    [layoutMode, nodes, order, positionById, visibleEdges],
  );
  const flowNodes = useMemo<StoryFlowNode[]>(
    () => buildStoryFlowNodes(nodes, visibleEdges, order, selectedId, resolvedPositions),
    [nodes, order, resolvedPositions, selectedId, visibleEdges],
  );
  const flowEdges = useMemo<Edge[]>(
    () => buildStoryFlowEdges(visibleEdges, nodes, selectedId),
    [nodes, selectedId, visibleEdges],
  );
  const outlineSections = useMemo(() => outlineResolutionSections(nodes, order), [nodes, order]);

  if (!nodes.length) {
    return <div className="grid min-h-[24rem] place-items-center rounded-md border border-dashed border-border bg-card px-6 text-center text-sm text-muted-foreground">{t("Không có mục nào khớp bộ lọc hiện tại.", "No entries match the current filters.")}</div>;
  }

  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      <div className={`story-graph-flow w-full bg-background ${compact ? "h-[28rem] sm:h-[32rem]" : "h-[28rem] sm:h-[calc(100dvh-15.5rem)] sm:min-h-[36rem]"}`}>
        <ReactFlow<StoryFlowNode, Edge>
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={storyGraphNodeTypes}
          edgeTypes={storyGraphEdgeTypes}
          defaultMarkerColor="var(--muted-foreground)"
          onNodeClick={(_, flowNode) => onSelect?.(flowNode.data.storyNode)}
          onInit={(instance) => {
            const mobile = window.matchMedia("(max-width: 639px)").matches;
            if (!mobile && !centerSelected) return;
            const focusNode = flowNodes.find((node) => node.id === selectedId) ?? flowNodes[0];
            if (!focusNode) return;
            const centerX = focusNode.position.x + Number(focusNode.style?.width ?? 420) / 2;
            const centerY = focusNode.position.y + Number(focusNode.style?.minHeight ?? 160) / 2;
            void instance.setCenter(centerX, centerY, {
              zoom: centerSelected ? Math.min(instance.getZoom(), mobile ? 0.75 : 0.9) : 0.75,
              duration: 0,
            });
          }}
          fitView
          fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
          minZoom={0.15}
          maxZoom={1.8}
          nodesDraggable
          nodesConnectable={false}
          edgesReconnectable={false}
          elementsSelectable
          panOnDrag
          selectionOnDrag={false}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--graph-dot)" />
          {layoutMode === "outline-groups" ? (
            <ViewportPortal>
              {outlineSections.sections.map(({ level, top, rowCount, count }) => {
                return (
                  <div
                    key={level}
                    className="pointer-events-none absolute w-[170px] border-l border-border/70 pl-3"
                    style={{ left: 0, top, height: rowCount * OUTLINE_LEVEL_GAP_Y - 24 }}
                    aria-hidden="true"
                  >
                    <div className="inline-flex items-center gap-2 rounded border border-border bg-background/90 px-2 py-1 text-[11px] font-semibold text-foreground shadow-sm">
                      {outlineResolutionLane(level, t("vi", "en")).split(" · ")[0]}
                      <span className="font-normal text-muted-foreground">{count} {t("mục", "entries")}</span>
                    </div>
                    <div className="mt-2 max-w-[150px] text-[11px] leading-4 text-muted-foreground">
                      {outlineResolutionLane(level, t("vi", "en")).split(" · ")[1]}
                    </div>
                  </div>
                );
              })}
              {outlineSections.unclassified.length ? (
                <div
                  className="pointer-events-none absolute w-[170px] border-l border-amber/50 pl-3"
                  style={{ left: 0, top: outlineSections.unclassifiedSection?.top ?? outlineSections.contentHeight, height: (outlineSections.unclassifiedSection?.rowCount ?? 1) * OUTLINE_LEVEL_GAP_Y - 24 }}
                  aria-hidden="true"
                >
                  <div className="inline-flex items-center gap-2 rounded border border-amber/30 bg-background/90 px-2 py-1 text-[11px] font-semibold text-amber-ink shadow-sm">
                    {t("Chưa gán cấp", "Unclassified")}
                    <span className="font-normal text-muted-foreground">{outlineSections.unclassified.length} {t("mục", "entries")}</span>
                  </div>
                  <div className="mt-2 max-w-[150px] text-[11px] leading-4 text-muted-foreground">
                    {t("Chưa gán cấp dàn ý cho các mục này", "These entries have no outline level yet")}
                  </div>
                </div>
              ) : null}
            </ViewportPortal>
          ) : null}
          {!minimal ? <MiniMap pannable zoomable nodeColor={(node) => storyGraphMiniMapColor((node.data as StoryFlowNode["data"]).storyNode.kind)} nodeStrokeWidth={2} /> : null}
          <Controls position="bottom-left" showInteractive={false} />
        </ReactFlow>
      </div>
      {!minimal ? <GraphLegend /> : null}
    </div>
  );
}
