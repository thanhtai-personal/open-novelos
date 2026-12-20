import { useMemo, useState } from "react";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { buildWorldHistory } from "@/modules/studio/presentation/utils/worldHistoryProjection.mjs";

export function useWorldHistoryView(graph: StoryGraphView) {
  const history = useMemo(() => buildWorldHistory(graph.nodes, graph.edges), [graph.edges, graph.nodes]);
  const [selectedEpochId, setSelectedEpochId] = useState<string | null>(() => history.currentEpochId);
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);

  const visibleEpochs = useMemo(
    () => selectedTierId ? history.epochs.filter((epoch) => epoch.tierId === selectedTierId) : history.epochs,
    [history.epochs, selectedTierId],
  );
  const selectedEpoch = visibleEpochs.find((epoch) => epoch.id === selectedEpochId)
    ?? visibleEpochs.find((epoch) => epoch.id === history.currentEpochId)
    ?? visibleEpochs[0]
    ?? null;
  const selectedTier = history.tiers.find((tier) => tier.id === selectedEpoch?.tierId)
    ?? history.tiers.find((tier) => tier.id === selectedTierId)
    ?? null;
  const relatedCapabilities = selectedTier
    ? history.capabilities.filter((capability) => selectedTier.capabilityIds.includes(capability.id))
    : [];

  const selectTier = (tierId: string | null) => {
    setSelectedTierId(tierId);
    const candidates = tierId ? history.epochs.filter((epoch) => epoch.tierId === tierId) : history.epochs;
    const nextEpoch = candidates.find((epoch) => epoch.id === history.currentEpochId) ?? candidates[0] ?? null;
    setSelectedEpochId(nextEpoch?.id ?? null);
  };

  return {
    history,
    visibleEpochs,
    selectedEpoch,
    selectedTier,
    selectedTierId,
    relatedCapabilities,
    selectEpoch: setSelectedEpochId,
    selectTier,
  };
}
