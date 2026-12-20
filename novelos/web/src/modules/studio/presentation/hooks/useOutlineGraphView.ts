import { useMemo, useState } from "react";
import type { RawChapter, StoryGraphView } from "@/modules/studio/domain/studio.types";
import { canSelectOutlineGraphNode, isCurrentOutlineNode, isRetiredOutlineNode } from "@/modules/studio/domain/outline-node-lifecycle.mjs";
import type { StoryGraphDisplayMode } from "@/modules/studio/presentation/components/StoryGraphExplorer";
import { selectOutlineScreenNodes } from "@/modules/studio/presentation/utils/storyGraphVisibility.mjs";
import { useStoryGraphSelection } from "@/modules/studio/presentation/hooks/useStoryGraphSelection";
import { outlineResolutionCounts } from "@/modules/studio/presentation/components/graph/layout/outlineResolution.mjs";

function chapterNodeId(chapter: number) {
  return `CHAPTER-${String(Math.max(1, Math.trunc(chapter))).padStart(4, "0")}`;
}

function hierarchicalOutlineOrder(graph: StoryGraphView | null | undefined) {
  if (!graph) return [];
  const hierarchy = graph.linkedLists.outlineHierarchy;
  const groups = graph.linkedLists.outline;
  const currentOutlineIds = new Set(graph.nodes.filter(isCurrentOutlineNode).map((node) => node.id));
  if (!hierarchy) return groups.flatMap((row) => row.nodeIds).filter((id) => currentOutlineIds.has(id));

  const groupByParent = new Map<string, string[]>();
  for (const group of groups) {
    const key = group.parentId ?? "ROOT";
    groupByParent.set(key, [...(groupByParent.get(key) ?? []), ...group.nodeIds]);
  }

  const ordered: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (!currentOutlineIds.has(id)) return;
    if (seen.has(id)) return;
    seen.add(id);
    ordered.push(id);
    for (const child of groupByParent.get(id) ?? hierarchy.childrenByParent[id] ?? []) visit(child);
  };
  for (const root of groupByParent.get("ROOT") ?? hierarchy.roots ?? []) visit(root);
  for (const node of graph.nodes.filter((item) => item.kind === "outline")) visit(node.id);
  return ordered;
}

function preferredOutlineId(
  graph: StoryGraphView | null | undefined,
  rawChapters: RawChapter[],
  lastCompletedChapter: number,
) {
  if (!graph) return null;
  const latestWritten = Math.max(
    0,
    ...rawChapters.map((row) => Number(row.chapter || 0)).filter((chapter) => Number.isFinite(chapter)),
  );

  const currentOutlineIds = new Set(graph.nodes.filter(isCurrentOutlineNode).map((node) => node.id));
  const outlineForChapter = (chapter: number) => {
    if (!chapter) return null;
    const chapterId = chapterNodeId(chapter);
    const linkedId = graph.edges.find((edge) => edge.from === chapterId && edge.kind === "chapter_uses_outline" && currentOutlineIds.has(edge.to))?.to
      ?? graph.edges.find((edge) => edge.from === chapterId && edge.kind === "chapter_candidate_outline" && currentOutlineIds.has(edge.to))?.to
      ?? null;
    return linkedId && currentOutlineIds.has(linkedId) ? linkedId : null;
  };

  return outlineForChapter(latestWritten)
    ?? outlineForChapter(lastCompletedChapter)
    ?? graph.linkedLists.outline.flatMap((row) => row.headIds).find((id) => currentOutlineIds.has(id))
    ?? graph.nodes.find(isCurrentOutlineNode)?.id
    ?? null;
}

export function useOutlineGraphView(
  graph: StoryGraphView | null | undefined,
  rawChapters: RawChapter[] = [],
  lastCompletedChapter = 0,
) {
  const [mode, setMode] = useState<StoryGraphDisplayMode>("list");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("outline");
  const [status, setStatus] = useState("all");

  const defaultOutlineId = useMemo(
    () => preferredOutlineId(graph, rawChapters, lastCompletedChapter),
    [graph, lastCompletedChapter, rawChapters],
  );
  const selection = useStoryGraphSelection(graph ?? undefined, defaultOutlineId, canSelectOutlineGraphNode);

  const outlineIds = useMemo(
    () => new Set(graph?.nodes.filter(isCurrentOutlineNode).map((node) => node.id) ?? []),
    [graph],
  );

  const relevantNodes = useMemo(
    () => (graph?.nodes ?? []).filter((node) => !isRetiredOutlineNode(node)),
    [graph],
  );
  const resolutionSummary = useMemo(
    () => outlineResolutionCounts((graph?.nodes ?? []).filter(isCurrentOutlineNode)),
    [graph],
  );

  const kinds = useMemo(() => [...new Set(relevantNodes.map((node) => node.kind))].sort(), [relevantNodes]);
  const statuses = useMemo(
    () => [...new Set(relevantNodes.map((node) => node.status).filter(Boolean))].sort(),
    [relevantNodes],
  );

  const filteredNodes = useMemo(() => {
    if (!graph) return [];
    return selectOutlineScreenNodes(graph.nodes, graph.edges, {
      activeNodeId: selection.activeId,
      kind,
      query,
      status,
    });
  }, [graph, kind, query, selection.activeId, status]);

  return {
    mode, setMode,
    query, setQuery,
    kind, setKind,
    status, setStatus,
    selection,
    kinds,
    statuses,
    resolutionSummary,
    filteredNodes,
    outlineIds,
    outlineOrder: hierarchicalOutlineOrder(graph),
  };
}
