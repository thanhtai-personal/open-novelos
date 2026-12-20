import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";

export type WorldHistoryItem = {
  id: string;
  label: string;
  status: string;
  summary: string;
  ownerSource: string;
  node: StoryGraphNode;
};

export type WorldHistoryEpoch = WorldHistoryItem & {
  order: number | null;
  tierId: string | null;
  events: WorldHistoryItem[];
  outlines: WorldHistoryItem[];
};

export type WorldHistoryTier = WorldHistoryItem & {
  dimension: number | null;
  epochIds: string[];
  capabilityIds: string[];
};

export type WorldHistoryCapability = WorldHistoryItem & {
  tierLinks: Array<{ tierId: string; kind: string; role: string }>;
};

export type WorldHistoryView = {
  tiers: WorldHistoryTier[];
  epochs: WorldHistoryEpoch[];
  capabilities: WorldHistoryCapability[];
  currentEpochId: string | null;
  counts: {
    tiers: number;
    epochs: number;
    events: number;
    outlines: number;
    capabilities: number;
  };
};

export function buildWorldHistory(nodes: StoryGraphNode[], edges: StoryGraphEdge[]): WorldHistoryView;

export type WorldEpochOutlineSubgraph = {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  totalOutlines: number;
  offset: number;
  limit: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

export function selectWorldEpochOutlineSubgraph(
  nodes: StoryGraphNode[],
  edges: StoryGraphEdge[],
  epochId: string,
  options?: { offset?: number; limit?: number },
): WorldEpochOutlineSubgraph;
