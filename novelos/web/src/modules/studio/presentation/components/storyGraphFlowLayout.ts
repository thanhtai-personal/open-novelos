import { MarkerType, type Edge } from "@xyflow/react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryFlowNode, StoryFlowPort } from "@/modules/studio/presentation/components/graph/molecules/StoryGraphNode";
import { storyGraphNodeType } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNodeRegistry";
import type { StoryNodePosition } from "@/modules/studio/presentation/components/graph/layout/buildOutlineGroupedPositions";

type PortSide = StoryFlowPort["side"];

type EdgeRoute = {
  sourceHandle: string;
  targetHandle: string;
  sourceSide: PortSide;
  targetSide: PortSide;
};

export function buildStoryFlowNodes(
  nodes: StoryGraphNode[],
  edges: StoryGraphEdge[],
  order: Map<string, number>,
  selectedId?: string | null,
  positionById?: Map<string, StoryNodePosition>,
): StoryFlowNode[] {
  const rows = groupRows(nodes, order);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const routes = new Map(edges.map((edge) => [edge.id, routeForEdge(edge, nodeById)]));
  const ports = buildPorts(nodes, edges, routes);

  const result: StoryFlowNode[] = [];
  for (const [lane, row] of rows) {
    let x = 0;
    for (const node of row) {
      const { width, height } = nodeSize(node.kind);
      const selected = selectedId === node.id;
      result.push({
        id: node.id,
        type: storyGraphNodeType(node.kind),
        position: positionById?.get(node.id) ?? { x, y: lane * 190 },
        data: { storyNode: node, ports: ports.get(node.id) ?? [] },
        draggable: true,
        selectable: true,
        selected,
        style: {
          width,
          minHeight: height,
        },
      });
      x += width + 90;
    }
  }
  return result;
}

export function buildStoryFlowEdges(
  edges: StoryGraphEdge[],
  nodes: StoryGraphNode[],
  selectedId?: string | null,
): Edge[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  return edges
    .filter((edge) => nodeById.has(edge.from) && nodeById.has(edge.to))
    .map((edge) => {
      const color = storyGraphEdgeColor(edge);
      const primary = edge.kind === "sequence_next";
      const incident = !selectedId || edge.from === selectedId || edge.to === selectedId;
      const route = routeForEdge(edge, nodeById);
      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        sourceHandle: route.sourceHandle,
        targetHandle: route.targetHandle,
        type: "obstacleAvoiding",
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: primary ? 17 : 14,
          height: primary ? 17 : 14,
        },
        style: {
          stroke: color,
          strokeWidth: primary ? 2.2 : incident && selectedId ? 1.8 : 1.2,
          opacity: selectedId ? (incident ? 0.96 : 0.18) : (primary ? 0.9 : 0.62),
        },
        zIndex: incident && selectedId ? 4 : primary ? 3 : 1,
        label: selectedId && incident ? edgeLabel(edge) : undefined,
        labelStyle: { color, fontSize: 9, fontWeight: 600 },
        labelBgStyle: { backgroundColor: "var(--card)", border: "1px solid var(--border)" },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      };
    });
}

export function storyGraphLaneFor(kind: string) {
  if (kind === "outline") return 0;
  if (kind === "chapter") return 1;
  if (kind === "foreshadow") return 2;
  if (kind === "character") return 3;
  if (kind === "geography") return 4;
  if (kind === "faction") return 5;
  if (kind === "world") return 6;
  if (kind === "canon") return 7;
  return 8;
}

export function storyGraphMiniMapColor(kind: string) {
  if (kind === "outline") return "var(--jade)";
  if (kind === "chapter" || kind === "geography") return "var(--info)";
  if (kind === "foreshadow" || kind === "world") return "var(--indigo-ink)";
  if (kind === "character" || kind === "faction") return "var(--amber-ink)";
  return "var(--muted-foreground)";
}

function groupRows(nodes: StoryGraphNode[], order: Map<string, number>) {
  const rows = new Map<number, StoryGraphNode[]>();
  for (const node of nodes) {
    const lane = storyGraphLaneFor(node.kind);
    rows.set(lane, [...(rows.get(lane) ?? []), node]);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => {
      const ai = order.get(a.id);
      const bi = order.get(b.id);
      if (ai != null || bi != null) {
        return (ai ?? Number.MAX_SAFE_INTEGER) - (bi ?? Number.MAX_SAFE_INTEGER);
      }
      return a.id.localeCompare(b.id, "vi");
    });
  }
  return rows;
}

function buildPorts(
  nodes: StoryGraphNode[],
  edges: StoryGraphEdge[],
  routes: Map<string, EdgeRoute>,
) {
  const byNode = new Map<string, Array<Omit<StoryFlowPort, "offsetPercent">>>();
  for (const edge of edges) {
    const route = routes.get(edge.id);
    if (!route) continue;
    pushPort(byNode, edge.from, {
      id: route.sourceHandle,
      type: "source",
      side: route.sourceSide,
      color: storyGraphEdgeColor(edge),
    });
    pushPort(byNode, edge.to, {
      id: route.targetHandle,
      type: "target",
      side: route.targetSide,
      color: storyGraphEdgeColor(edge),
    });
  }

  const result = new Map<string, StoryFlowPort[]>();
  for (const node of nodes) {
    const raw = byNode.get(node.id) ?? [];
    const ports: StoryFlowPort[] = [];
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const sidePorts = raw.filter((port) => port.side === side);
      sidePorts.forEach((port, index) => {
        ports.push({
          ...port,
          offsetPercent: distributedOffset(index, sidePorts.length),
        });
      });
    }
    result.set(node.id, ports);
  }
  return result;
}

function pushPort(
  map: Map<string, Array<Omit<StoryFlowPort, "offsetPercent">>>,
  nodeId: string,
  port: Omit<StoryFlowPort, "offsetPercent">,
) {
  const current = map.get(nodeId) ?? [];
  if (!current.some((candidate) => candidate.id === port.id && candidate.type === port.type)) {
    current.push(port);
  }
  map.set(nodeId, current);
}

function distributedOffset(index: number, count: number) {
  if (count <= 1) return 50;
  const padding = count > 8 ? 7 : 11;
  return padding + ((100 - padding * 2) * (index + 1)) / (count + 1);
}

function routeForEdge(
  edge: StoryGraphEdge,
  nodeById: Map<string, StoryGraphNode>,
): EdgeRoute {
  if (edge.kind === "sequence_next") {
    return {
      sourceHandle: `seq-out:${edge.scope ?? "story"}`,
      targetHandle: `seq-in:${edge.scope ?? "story"}`,
      sourceSide: "right",
      targetSide: "left",
    };
  }

  const sourceLane = storyGraphLaneFor(nodeById.get(edge.from)?.kind ?? "");
  const targetLane = storyGraphLaneFor(nodeById.get(edge.to)?.kind ?? "");
  if (targetLane > sourceLane) {
    return semanticRoute(edge, "bottom", "top");
  }
  if (targetLane < sourceLane) {
    return semanticRoute(edge, "top", "bottom");
  }
  return semanticRoute(edge, "right", "left");
}

function semanticRoute(
  edge: StoryGraphEdge,
  sourceSide: PortSide,
  targetSide: PortSide,
): EdgeRoute {
  return {
    sourceHandle: `out:${edge.id}`,
    targetHandle: `in:${edge.id}`,
    sourceSide,
    targetSide,
  };
}



function nodeSize(kind: string) {
  if (kind === "outline") return { width: 420, height: 160 };
  if (kind === "chapter") return { width: 250, height: 102 };
  if (kind === "foreshadow") return { width: 220, height: 88 };
  return { width: 190, height: 76 };
}


function edgeLabel(edge: StoryGraphEdge) {
  if (edge.kind === "outline_refines_parent") {
    return edgeLabel({ ...edge, kind: "refines_to" });
  }
  if (edge.kind === "sequence_next") return edge.scope === "chapter" ? "chương kế" : "arc kế";
  if (edge.kind === "refines_to") return "cụ thể hóa";
  if (edge.kind === "realized_by") return "được hiện thực hóa bởi";
  if (edge.kind === "outline_links_canon") return edge.role ? `canon · ${edge.role}` : "canon";
  if (edge.kind === "chapter_uses_outline") return "chương dùng arc";
  if (edge.kind === "chapter_uses_canon") return "chương dùng canon";
  if (edge.kind === "chapter_candidate_outline") return "arc dự kiến";
  if (edge.kind === "project_context") return "bối cảnh dự án";
  if (edge.kind === "chapter_world_epoch") return "mốc thế giới của chương";
  if (edge.kind === "world_epoch_next") return "kỷ nguyên kế";
  if (edge.kind === "world_event_occurs_in_epoch") return "thuộc kỷ nguyên";
  if (edge.kind.startsWith("foreshadow_")) return edge.kind.replace("foreshadow_", "phục bút · ");
  return edge.kind;
}

function storyGraphEdgeColor(edge: StoryGraphEdge) {
  if (edge.kind === "outline_refines_parent") {
    return storyGraphEdgeColor({ ...edge, kind: "refines_to" });
  }
  if (edge.kind === "sequence_next" && edge.scope === "outline") return "var(--jade)";
  if (edge.kind === "sequence_next" && edge.scope === "chapter") return "var(--info)";
  if (edge.kind === "refines_to") return "var(--indigo-ink)";
  if (edge.kind === "realized_by") return "var(--amber-ink)";
  if (edge.kind.startsWith("foreshadow_")) return "var(--indigo-ink)";
  if (edge.kind.includes("chapter_uses") || edge.kind === "chapter_candidate_outline") return "var(--amber-ink)";
  if (edge.kind === "outline_links_canon") return "var(--muted-foreground)";
  return "var(--muted-foreground)";
}
