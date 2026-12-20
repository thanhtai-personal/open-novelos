import assert from "node:assert/strict";
import test from "node:test";
import { applyCloudStoryGraphMutation, emptyCloudStoryGraph } from "./cloud-story-graph-edit.mjs";

function node(id, kind = "fact", data = {}, provenance = { source: "author" }) {
  return { id, kind, subtype: kind, label: id, status: "current", provenance, data };
}

function graph(nodes = [], edges = []) {
  return {
    ...emptyCloudStoryGraph(),
    nodes,
    edges,
    counts: { ...emptyCloudStoryGraph().counts, nodes: nodes.length, edges: edges.length },
  };
}

test("creates a Cloud graph node and refreshes summary metadata", () => {
  const result = applyCloudStoryGraphMutation(graph(), {
    action: "create-node",
    node: { id: "ARC-1", kind: "outline", subtype: "arc", label: "Arc 1", status: "DRAFT_REVIEW", data: { resolution: "arc" } },
  });

  assert.equal(result.nodes[0].id, "ARC-1");
  assert.equal(result.nodes[0].provenance.source, "cloud-author-edit");
  assert.equal(result.counts.nodes, 1);
  assert.equal(result.counts.outlineNodes, 1);
  assert.equal(result.linkedLists.outline[0].nodeIds[0], "ARC-1");
  assert.deepEqual(result.linkedLists.outlineHierarchy.roots, ["ARC-1"]);
});

test("updates an existing manual node without replacing its provenance", () => {
  const result = applyCloudStoryGraphMutation(graph([node("FACT-1")]), {
    action: "update-node",
    node: { id: "FACT-1", kind: "fact", subtype: "fact", label: "Updated", status: "current", data: { note: "new" } },
  });

  assert.equal(result.nodes[0].label, "Updated");
  assert.equal(result.nodes[0].provenance.source, "author");
  assert.deepEqual(result.nodes[0].data, { note: "new" });
});

test("rejects edits to record-derived projection nodes", () => {
  assert.throws(
    () => applyCloudStoryGraphMutation(graph([node("DOC-1", "outline", {}, { source: "cloud-current-record", derived: true })]), {
      action: "delete-node",
      nodeId: "DOC-1",
    }),
    /CLOUD_GRAPH_DERIVED_NODE_READ_ONLY/u,
  );
});

test("deletes a node, incident edges and child outline parent references", () => {
  const parent = node("ARC-1", "outline", { resolution: "arc" });
  const child = node("ARC-1-1", "outline", { resolution: "sequence", parentId: "ARC-1" });
  const result = applyCloudStoryGraphMutation(graph(
    [parent, child],
    [{ id: "outline-parent:ARC-1-1->ARC-1", kind: "outline_parent", from: "ARC-1-1", to: "ARC-1", scope: "outline", role: "hierarchy" }],
  ), { action: "delete-node", nodeId: "ARC-1" });

  assert.deepEqual(result.nodes.map(({ id }) => id), ["ARC-1-1"]);
  assert.equal(result.nodes[0].data.parentId, "");
  assert.deepEqual(result.edges, []);
  assert.deepEqual(result.linkedLists.outlineHierarchy.roots, ["ARC-1-1"]);
});

test("creates parent edges from outline data and rejects hierarchy cycles", () => {
  const root = node("ARC-1", "outline", { resolution: "arc" });
  const child = node("ARC-1-1", "outline", { resolution: "sequence" });
  const withParent = applyCloudStoryGraphMutation(graph([root, child]), {
    action: "update-node",
    node: { id: child.id, kind: child.kind, subtype: child.subtype, label: child.label, status: child.status, data: { ...child.data, parentId: root.id } },
  });
  assert.ok(withParent.edges.some((edge) => edge.kind === "outline_parent"));
  assert.equal(withParent.nodes.find((row) => row.id === root.id).data.next, child.id);
  assert.equal(withParent.nodes.find((row) => row.id === child.id).data.next, null);
  assert.equal(withParent.linkedLists.outline.length, 1);
  assert.deepEqual(withParent.linkedLists.outlineHierarchy.childrenByParent[root.id], [child.id]);

  assert.throws(
    () => applyCloudStoryGraphMutation(withParent, {
      action: "update-node",
      node: { id: root.id, kind: root.kind, subtype: root.subtype, label: root.label, status: root.status, data: { ...root.data, parentId: child.id } },
    }),
    /CLOUD_GRAPH_OUTLINE_PARENT_CYCLE/u,
  );
});

test("creates and deletes an edge only between existing non-identical nodes", () => {
  const source = node("FACT-1");
  const target = node("FACT-2");
  const withEdge = applyCloudStoryGraphMutation(graph([source, target]), {
    action: "create-edge",
    edge: { id: "EDGE-1", kind: "references", from: source.id, to: target.id },
  });
  assert.equal(withEdge.counts.edges, 1);
  assert.deepEqual(withEdge.nodes[0].data.links[JSON.stringify(["references", null, null])], [target.id]);
  assert.deepEqual(applyCloudStoryGraphMutation(withEdge, { action: "delete-edge", edgeId: withEdge.edges[0].id }).edges, []);
  assert.throws(() => applyCloudStoryGraphMutation(graph([source]), {
    action: "create-edge",
    edge: { id: "SELF", kind: "references", from: source.id, to: source.id },
  }), /CLOUD_GRAPH_SELF_EDGE_FORBIDDEN/u);
});

test("outline links edited in the graph are stored on the source node", () => {
  const outline = node("ARC-1", "outline");
  const canon = node("CANON-1", "canon");
  const linked = applyCloudStoryGraphMutation(graph([outline, canon]), {
    action: "create-edge",
    edge: { id: "visual-link", kind: "outline_links_canon", from: outline.id, to: canon.id },
  });
  assert.deepEqual(linked.nodes[0].data.canons, [canon.id]);
  assert.ok(linked.edges.some((edge) => edge.from === outline.id && edge.to === canon.id));
  const unlinked = applyCloudStoryGraphMutation(linked, {
    action: "delete-edge", edgeId: linked.edges[0].id,
  });
  assert.deepEqual(unlinked.nodes[0].data.canons, []);
  assert.deepEqual(unlinked.edges, []);
});

