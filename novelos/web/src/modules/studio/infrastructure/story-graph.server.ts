import path from "node:path";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { embedNodeLinks, projectNodeLinks } from "@/modules/studio/domain/story-graph-node-links.mjs";
import { readJson, toJsonObject, toJsonObjectArray, toJsonValue } from "@/modules/studio/infrastructure/studio-server.utils";
import { withDirtyNodeState } from "@novelos/root/engine/lib/story-dirty-runtime.mjs";

export async function readStoryGraphView(runtime: string): Promise<StoryGraphView> {
  const [storedGraph, dirtyLedger] = await Promise.all([
    readJson<any>(path.join(runtime, "state", "graph", "story-graph.json"), {}),
    readJson<any>(path.join(runtime, "state", "graph", "dirty-nodes.json"), { schemaVersion: "1.0", entries: [] }),
  ]);
  const data = withDirtyNodeState(storedGraph, dirtyLedger);
  const nodes = embedNodeLinks(Array.isArray(data.nodes) ? data.nodes.map((node: any) => ({
    id: String(node.id ?? ""),
    kind: String(node.kind ?? ""),
    subtype: String(node.subtype ?? ""),
    label: String(node.label ?? ""),
    status: String(node.status ?? ""),
    provenance: toJsonObject(node.provenance),
    data: toJsonValue(node.data),
  })) : [], Array.isArray(data.edges) ? data.edges : []);
  const edges = projectNodeLinks(nodes);
  return {
    schemaVersion: String(data.schemaVersion ?? "story-graph/v1"),
    generatedAt: data.generatedAt ?? null,
    status: String(data.status ?? "unknown"),
    counts: {
      nodes: Number(data.counts?.nodes ?? 0),
      edges: edges.length,
      sourceNodes: Number(data.counts?.sourceNodes ?? 0),
      outlineNodes: Number(data.counts?.outlineNodes ?? 0),
      chapterNodes: Number(data.counts?.chapterNodes ?? 0),
      foreshadowNodes: Number(data.counts?.foreshadowNodes ?? 0),
      canonLikeNodes: Number(data.counts?.canonLikeNodes ?? 0),
      criticalIssues: Number(data.counts?.criticalIssues ?? 0),
      warnings: Number(data.counts?.warnings ?? 0),
    },
    coverage: {
      indexedSourceFiles: Number(data.coverage?.indexedSourceFiles ?? 0),
      sourceNodes: Number(data.coverage?.sourceNodes ?? 0),
      ungraphedSourceFiles: Array.isArray(data.coverage?.ungraphedSourceFiles) ? data.coverage.ungraphedSourceFiles.map(String) : [],
      pendingSemanticMigrations: toJsonObjectArray(data.coverage?.pendingSemanticMigrations),
    },
    linkedLists: {
      outline: Array.isArray(data.linkedLists?.outline)
        ? data.linkedLists.outline.map((row: any) => ({
            nodeCount: Number(row.nodeCount ?? 0),
            headIds: Array.isArray(row.headIds) ? row.headIds.map(String) : [],
            tailIds: Array.isArray(row.tailIds) ? row.tailIds.map(String) : [],
            nodeIds: Array.isArray(row.nodeIds) ? row.nodeIds.map(String) : [],
          }))
        : [],
      chapter: {
        nodeCount: Number(data.linkedLists?.chapter?.nodeCount ?? 0),
        headIds: Array.isArray(data.linkedLists?.chapter?.headIds) ? data.linkedLists.chapter.headIds.map(String) : [],
        tailIds: Array.isArray(data.linkedLists?.chapter?.tailIds) ? data.linkedLists.chapter.tailIds.map(String) : [],
        nodeIds: Array.isArray(data.linkedLists?.chapter?.nodeIds) ? data.linkedLists.chapter.nodeIds.map(String) : [],
      },
    },
    issues: toJsonObjectArray(data.issues),
    nodes,
    edges,
  };
}
