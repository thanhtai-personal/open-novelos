import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type {
  OutlineChapterizationChangeResult,
  StoryGraphEdgeInput,
  StoryGraphMutation,
  StoryGraphMutationResult,
  StoryGraphNodeInput,
} from "@/modules/studio/domain/story-graph-editor.types";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { embedNodeLinks, projectNodeLinks, removeNodeReferences, updateNodeLink } from "@/modules/studio/domain/story-graph-node-links.mjs";
import {
  automatedOutlineNodeInput,
  planOutlineChapterization,
  reviewedOutlineNodeInput,
} from "@/modules/studio/domain/outline-chapterization-policy.mjs";
import {
  resolveWorkspaceProject,
  safeWorkspacePath,
  writeJsonAtomic,
} from "@/shared/server/project-workspace";
import { assertLocalMode } from "@/modules/studio/infrastructure/studio-server.utils";
import { preflightProjectServer } from "@/modules/studio/infrastructure/studio-core.server";

const SOURCE_SCHEMA = "story-graph-source/v1";

function sourceName(id: string) {
  const readable = id
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72) || "entity";
  const hash = crypto.createHash("sha256").update(id).digest("hex").slice(0, 12);
  return `${readable}--${hash}.json`;
}

function sourcePath(id: string) {
  return `story-graph/nodes/${sourceName(id)}`;
}

function currentGraph(root: string, runtimeRoot: string): StoryGraphView {
  const file = path.join(root, runtimeRoot, "state", "graph", "story-graph.json");
  if (!fs.existsSync(file)) throw new Error("STORY_GRAPH_NOT_READY");
  const graph = JSON.parse(fs.readFileSync(file, "utf8")) as StoryGraphView;
  const nodes = embedNodeLinks(graph.nodes, graph.edges);
  return { ...graph, nodes, edges: projectNodeLinks(nodes) };
}

function assertNodeMutation(graph: StoryGraphView, action: "create-node" | "update-node", node: StoryGraphNodeInput) {
  const exists = graph.nodes.some((candidate) => candidate.id === node.id);
  if (action === "create-node" && exists) throw new Error(`STORY_GRAPH_NODE_ALREADY_EXISTS: ${node.id}`);
  if (action === "update-node" && !exists) throw new Error(`STORY_GRAPH_NODE_NOT_FOUND: ${node.id}`);
}

function assertEdgeMutation(graph: StoryGraphView, action: "create-edge" | "update-edge", edge: StoryGraphEdgeInput) {
  const exists = graph.edges.some((candidate) => candidate.id === edge.id);
  if (action === "create-edge" && exists) throw new Error(`STORY_GRAPH_EDGE_ALREADY_EXISTS: ${edge.id}`);
  if (action === "create-edge" && graph.edges.some((candidate) =>
    candidate.kind === edge.kind && candidate.from === edge.from && candidate.to === edge.to
    && (candidate.scope ?? "") === (edge.scope ?? "") && (candidate.role ?? "") === (edge.role ?? ""))) {
    throw new Error(`STORY_GRAPH_EDGE_ALREADY_EXISTS: ${edge.from}->${edge.to}`);
  }
  if (action === "update-edge" && !exists) throw new Error(`STORY_GRAPH_EDGE_NOT_FOUND: ${edge.id}`);
  if (!graph.nodes.some((node) => node.id === edge.from)) throw new Error(`STORY_GRAPH_EDGE_SOURCE_NOT_FOUND: ${edge.from}`);
  if (!graph.nodes.some((node) => node.id === edge.to)) throw new Error(`STORY_GRAPH_EDGE_TARGET_NOT_FOUND: ${edge.to}`);
  if (edge.from === edge.to) throw new Error("STORY_GRAPH_SELF_EDGE_FORBIDDEN");
}

export async function mutateStoryGraphServer(
  projectId: string,
  mutation: StoryGraphMutation,
): Promise<StoryGraphMutationResult> {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtimeRoot = project.runtimeRoot || ".novelos";
  const graph = currentGraph(root, runtimeRoot);
  const writes: Array<{ relative: string; record: Record<string, unknown> }> = [];
  const writeNode = (node: StoryGraphView["nodes"][number]) => writes.push({
    relative: sourcePath(node.id),
    record: { schemaVersion: SOURCE_SCHEMA, entity: "node", operation: "upsert",
      node: embedNodeLinks([node], [])[0] },
  });

  if (mutation.action === "create-node" || mutation.action === "update-node") {
    assertNodeMutation(graph, mutation.action, mutation.node);
    writeNode({ ...mutation.node, provenance: graph.nodes.find((node) => node.id === mutation.node.id)?.provenance ?? {} });
    if (mutation.action === "create-node" && mutation.node.kind === "outline"
      && !mutation.node.data.next) {
      const tailId = graph.linkedLists.outline.flatMap((list) => list.tailIds).at(-1);
      const tail = graph.nodes.find((node) => node.id === tailId);
      if (tail) {
        const data = tail.data && typeof tail.data === "object" && !Array.isArray(tail.data) ? tail.data : {};
        writeNode({ ...tail, data: { ...data, next: mutation.node.id } });
      }
    }

    // Outline hierarchy is author-editable source data, not a workflow gate.
    // The parent ID lives on the node; graph drawing derives its connector.
    if (mutation.node.kind === "outline") {
      const parentId = String(mutation.node.data.parentId ?? "").normalize("NFC").trim();
      if (parentId) {
        if (parentId === mutation.node.id) throw new Error("STORY_GRAPH_OUTLINE_PARENT_SELF_FORBIDDEN");
        const parent = graph.nodes.find((candidate) => candidate.id === parentId);
        if (!parent) throw new Error(`STORY_GRAPH_OUTLINE_PARENT_NOT_FOUND: ${parentId}`);
        if (parent.kind !== "outline") throw new Error(`STORY_GRAPH_OUTLINE_PARENT_KIND_INVALID: ${parentId}`);
      }
    }
  } else if (mutation.action === "delete-node") {
    if (!graph.nodes.some((node) => node.id === mutation.nodeId)) throw new Error(`STORY_GRAPH_NODE_NOT_FOUND: ${mutation.nodeId}`);
    const deleted = graph.nodes.find((node) => node.id === mutation.nodeId)!;
    const deletedData = deleted.data && typeof deleted.data === "object" && !Array.isArray(deleted.data)
      ? deleted.data : {};
    const predecessors = graph.nodes.filter((node) => node.kind === deleted.kind
      && node.data && typeof node.data === "object" && !Array.isArray(node.data)
      && node.data.next === deleted.id);
    writes.push({ relative: sourcePath(mutation.nodeId),
      record: { schemaVersion: SOURCE_SCHEMA, entity: "node", operation: "delete", id: mutation.nodeId } });
    const linked = graph.nodes.filter((node) => node.id !== mutation.nodeId);
    const before = new Map(linked.map((node) => [node.id, JSON.stringify(node.data)]));
    removeNodeReferences(linked, mutation.nodeId);
    if (deleted.kind === "outline" || deleted.kind === "chapter") {
      for (const predecessor of predecessors) {
        const node = linked.find((candidate) => candidate.id === predecessor.id);
        if (node) {
          const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {};
          node.data = { ...data, next: typeof deletedData.next === "string" && deletedData.next !== deleted.id
            ? deletedData.next : null };
        }
      }
    }
    for (const node of linked) if (JSON.stringify(node.data) !== before.get(node.id)) writeNode(node);
  } else if (mutation.action === "create-edge" || mutation.action === "update-edge") {
    assertEdgeMutation(graph, mutation.action, mutation.edge);
    const old = mutation.action === "update-edge" ? graph.edges.find((edge) => edge.id === mutation.edge.id) : null;
    if (old) updateNodeLink(graph.nodes, old, true);
    updateNodeLink(graph.nodes, mutation.edge);
    if (old && old.from !== mutation.edge.from) writeNode(graph.nodes.find((node) => node.id === old.from)!);
    writeNode(graph.nodes.find((node) => node.id === mutation.edge.from)!);
  } else if (mutation.action === "delete-edge") {
    const edge = graph.edges.find((candidate) => candidate.id === mutation.edgeId);
    if (!edge) throw new Error(`STORY_GRAPH_EDGE_NOT_FOUND: ${mutation.edgeId}`);
    if (edge.kind === "sequence_next" && edge.scope === "outline") {
      throw new Error("STORY_GRAPH_OUTLINE_SEQUENCE_REQUIRED");
    }
    updateNodeLink(graph.nodes, edge, true);
    writeNode(graph.nodes.find((node) => node.id === edge.from)!);
  } else {
    throw new Error("STORY_GRAPH_MUTATION_INVALID");
  }

  await Promise.all([
    ...writes.map((item) => writeJsonAtomic(safeWorkspacePath(root, item.relative), item.record)),
  ]);
  const synced = await preflightProjectServer(projectId, true);
  return {
    ok: true,
    action: mutation.action,
    sourceFile: writes[0].relative,
    knowledgeVersion: synced.knowledgeVersion ?? null,
  };
}

async function changeOutlineChapterizationServer(
  projectId: string,
  mode: "prepare-ai" | "confirm-review",
): Promise<OutlineChapterizationChangeResult> {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtimeRoot = project.runtimeRoot || ".novelos";
  const graph = currentGraph(root, runtimeRoot);
  const plan = planOutlineChapterization(graph);
  const targetIds = mode === "prepare-ai"
    ? plan.eligibleNodeIds
    : [...new Set([...plan.eligibleNodeIds, ...plan.unreviewedReadyNodeIds])];
  if (!targetIds.length) {
    if (plan.alreadyReadyNodeIds.length || mode === "confirm-review") {
      return {
        ok: true,
        changedNodeIds: [],
        readyNodeIds: plan.alreadyReadyNodeIds,
        unreviewedReadyNodeIds: plan.unreviewedReadyNodeIds,
        reviewedReadyNodeIds: plan.reviewedReadyNodeIds,
        warningNodeIds: plan.warningNodeIds,
        warnings: plan.warnings,
        blockedNodeIds: plan.blockedNodeIds,
        knowledgeVersion: null,
      };
    }
    return {
      ok: true,
      changedNodeIds: [],
      readyNodeIds: plan.alreadyReadyNodeIds,
      unreviewedReadyNodeIds: plan.unreviewedReadyNodeIds,
      reviewedReadyNodeIds: plan.reviewedReadyNodeIds,
      warningNodeIds: plan.warningNodeIds,
      warnings: plan.warnings,
      blockedNodeIds: [],
      knowledgeVersion: null,
    };
  }

  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const writes = targetIds.map((id) => {
    const node = byId.get(id);
    if (!node) throw new Error(`STORY_GRAPH_NODE_NOT_FOUND: ${id}`);
    const relative = sourcePath(id);
    const file = safeWorkspacePath(root, relative);
    const previous = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    return {
      id,
      file,
      previous,
      record: {
        schemaVersion: SOURCE_SCHEMA,
        entity: "node",
        operation: "upsert",
        node: mode === "confirm-review" ? reviewedOutlineNodeInput(node) : automatedOutlineNodeInput(node),
      },
    };
  });

  try {
    const writeResults = await Promise.allSettled(writes.map((item) => writeJsonAtomic(item.file, item.record)));
    const failedWrite = writeResults.find((result) => result.status === "rejected");
    if (failedWrite?.status === "rejected") throw failedWrite.reason;
    const synced = await preflightProjectServer(projectId, true);
    const refreshed = currentGraph(root, runtimeRoot);
    const refreshedPlan = planOutlineChapterization(refreshed);
    const materializedIds = new Set(mode === "confirm-review"
      ? refreshedPlan.reviewedReadyNodeIds
      : refreshedPlan.alreadyReadyNodeIds);
    const notMaterialized = targetIds.filter((id) => !materializedIds.has(id));
    if (notMaterialized.length) throw new Error(`Không materialize được trạng thái chapterization cho node: ${notMaterialized.join(", ")}.`);
    return {
      ok: true,
      changedNodeIds: targetIds,
      readyNodeIds: refreshedPlan.alreadyReadyNodeIds,
      unreviewedReadyNodeIds: refreshedPlan.unreviewedReadyNodeIds,
      reviewedReadyNodeIds: refreshedPlan.reviewedReadyNodeIds,
      warningNodeIds: refreshedPlan.warningNodeIds,
      warnings: refreshedPlan.warnings,
      blockedNodeIds: refreshedPlan.blockedNodeIds,
      knowledgeVersion: synced.knowledgeVersion ?? null,
    };
  } catch (caught) {
    await Promise.all(writes.map(async (item) => {
      if (item.previous == null) await fsp.rm(item.file, { force: true });
      else await writeJsonAtomic(item.file, JSON.parse(item.previous));
    }));
    await preflightProjectServer(projectId, true).catch(() => undefined);
    throw caught;
  }
}

export function prepareOutlineChapterizationForAiServer(projectId: string) {
  return changeOutlineChapterizationServer(projectId, "prepare-ai");
}

export function confirmOutlineChapterizationReviewServer(projectId: string) {
  return changeOutlineChapterizationServer(projectId, "confirm-review");
}
