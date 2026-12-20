import { useEffect, useMemo, useState } from "react";
import type { StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";

const selectAnyNode = () => true;

export function useStoryGraphSelection(
  graph: StoryGraphView | undefined,
  defaultActiveId: string | null = null,
  canSelect: (node: StoryGraphNode) => boolean = selectAnyNode,
) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeNode = useMemo<StoryGraphNode | null>(
    () => graph?.nodes.find((node) => node.id === activeId) ?? null,
    [activeId, graph],
  );

  useEffect(() => {
    const activeStillSelectable = graph?.nodes.some((node) => node.id === activeId && canSelect(node));
    if (!activeStillSelectable) {
      setActiveId(defaultActiveId);
      setDrawerOpen(false);
    }
  }, [activeId, canSelect, defaultActiveId, graph]);

  const activate = (node: StoryGraphNode) => {
    if (!canSelect(node)) return;
    setActiveId(node.id);
    setDrawerOpen(true);
  };

  const activateId = (id: string) => {
    const node = graph?.nodes.find((candidate) => candidate.id === id);
    if (!node || !canSelect(node)) return;
    setActiveId(id);
    setDrawerOpen(true);
  };

  return {
    activeId,
    activeNode,
    drawerOpen,
    activate,
    activateId,
    closeDrawer: () => setDrawerOpen(false),
    openDrawer: () => activeNode && setDrawerOpen(true),
    clearActive: () => {
      setActiveId(null);
      setDrawerOpen(false);
    },
  };
}
