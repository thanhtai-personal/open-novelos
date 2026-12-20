import type { StoryGraphEdge, StoryGraphNode } from "./studio.types";

export function embedNodeLinks(nodes: StoryGraphNode[], edges?: StoryGraphEdge[]): StoryGraphNode[];
export function projectNodeLinks(nodes: StoryGraphNode[]): StoryGraphEdge[];
export function isProjectedNodeEdge(edge: StoryGraphEdge): boolean;
export function updateNodeLink(nodes: StoryGraphNode[], edge: StoryGraphEdge, remove?: boolean): boolean;
export function removeNodeReferences(nodes: StoryGraphNode[], targetId: string): void;
