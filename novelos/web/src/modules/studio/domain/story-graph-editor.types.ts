import type { JsonObject } from "@/modules/studio/domain/studio.types";

export type StoryGraphNodeInput = {
  id: string;
  kind: string;
  subtype: string;
  label: string;
  status: string;
  data: JsonObject;
};

export type StoryGraphEdgeInput = {
  id: string;
  kind: string;
  from: string;
  to: string;
  scope?: string;
  role?: string;
};

export type StoryGraphMutation =
  | { action: "create-node" | "update-node"; node: StoryGraphNodeInput }
  | { action: "delete-node"; nodeId: string }
  | { action: "create-edge" | "update-edge"; edge: StoryGraphEdgeInput }
  | { action: "delete-edge"; edgeId: string };

export type StoryGraphMutationResult = {
  ok: true;
  action: StoryGraphMutation["action"];
  sourceFile: string;
  knowledgeVersion: string | null;
};

export type OutlineChapterizationChangeResult = {
  ok: true;
  changedNodeIds: string[];
  readyNodeIds: string[];
  unreviewedReadyNodeIds: string[];
  reviewedReadyNodeIds: string[];
  warningNodeIds: string[];
  warnings: Array<{ id: string; reasons: string[] }>;
  blockedNodeIds: string[];
  knowledgeVersion: string | null;
};
