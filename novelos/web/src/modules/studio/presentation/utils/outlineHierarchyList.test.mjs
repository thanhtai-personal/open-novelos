import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildOutlineHierarchyTree,
  outlineDirectChildIds,
  outlineStatusCounts,
  outlineStatusGroup,
  selectCurrentRefinementChildren,
} from "./outlineHierarchyList.mjs";

function outlineNode(id, title, resolution) {
  return {
    id,
    kind: "outline",
    title,
    status: "active",
    data: { resolution },
  };
}

const l1 = outlineNode("OUTLINE-L1", "Đại mạch trước Đại Tế", "spine");
const l2a = outlineNode("OUTLINE-L2-A", "Dẫn khí nhập cục", "phase");
const l2b = outlineNode("OUTLINE-L2-B", "Sơn môn nổi sóng", "phase");
const l3 = outlineNode("OUTLINE-L3", "Thiên lôi vấn tâm", "arc");

const graph = {
  nodes: [l3, l2b, l1, l2a],
  linkedLists: {
    outline: [
      { parentId: null, nodeIds: [l1.id], headIds: [l1.id] },
      { parentId: l1.id, nodeIds: [l2a.id, l2b.id], headIds: [l2a.id] },
      { parentId: l2a.id, nodeIds: [l3.id], headIds: [l3.id] },
    ],
    outlineHierarchy: {
      roots: [l1.id],
      maxDepth: 2,
      parentByChild: {
        [l2a.id]: l1.id,
        [l2b.id]: l1.id,
        [l3.id]: l2a.id,
      },
      childrenByParent: {
        [l1.id]: [l2a.id, l2b.id],
        [l2a.id]: [l3.id],
      },
      depths: {
        [l1.id]: 0,
        [l2a.id]: 1,
        [l2b.id]: 1,
        [l3.id]: 2,
      },
    },
  },
};

test("nests Level 1, Level 2, and Level 3 in source sibling order", () => {
  const tree = buildOutlineHierarchyTree(graph, graph.nodes);

  assert.equal(tree.length, 1);
  assert.equal(tree[0].node.id, l1.id);
  assert.equal(tree[0].level, 1);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [l2a.id, l2b.id]);
  assert.equal(tree[0].children[0].level, 2);
  assert.equal(tree[0].children[0].semanticLevel, null, "tree depth/type must not be guessed as semantic resolution");
  assert.equal(tree[0].children[0].children[0].node.id, l3.id);
  assert.equal(tree[0].children[0].children[0].level, 3);
});

test("orders outline siblings by their semantic order instead of the Cloud projection array", () => {
  const root = { ...outlineNode("ROOT", "Root", "macro"), data: { order: 1 } };
  const later = { ...outlineNode("LATER", "Later", "arc"), data: { order: 2 } };
  const earlier = { ...outlineNode("EARLIER", "Earlier", "arc"), data: { order: 1 } };
  const siblingGraph = {
    nodes: [root, later, earlier],
    edges: [
      { kind: "outline_parent", from: later.id, to: root.id },
      { kind: "outline_parent", from: earlier.id, to: root.id },
    ],
    linkedLists: { outline: [{ nodeIds: [root.id, later.id, earlier.id] }] },
  };

  const tree = buildOutlineHierarchyTree(siblingGraph, siblingGraph.nodes);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [earlier.id, later.id]);
});

test("uses explicit outline sequence for roots even when Cloud records were sorted by title", () => {
  const later = outlineNode("LATER", "Alpha", "macro");
  const earlier = outlineNode("EARLIER", "Zulu", "macro");
  const sequenceGraph = {
    nodes: [later, earlier],
    edges: [{ kind: "sequence_next", scope: "outline", from: earlier.id, to: later.id }],
    linkedLists: { outline: [{ nodeIds: [later.id, earlier.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(sequenceGraph, sequenceGraph.nodes).map((row) => row.node.id),
    [earlier.id, later.id],
  );
});

test("orders separate Cloud outline owners by their first linked chapter when local orders tie", () => {
  const later = {
    ...outlineNode("LATER", "Alpha", "macro"),
    data: { order: 1, ownerDocumentSyncId: "later-owner" },
  };
  const earlier = {
    ...outlineNode("EARLIER", "Zulu", "macro"),
    data: { order: 1, ownerDocumentSyncId: "earlier-owner" },
  };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const chapterTen = { id: "CHAPTER-0010", kind: "chapter", data: { chapter: 10 } };
  const chapterGraph = {
    nodes: [later, earlier, chapterOne, chapterTen],
    edges: [
      { kind: "realized_by", from: earlier.id, to: chapterOne.id },
      { kind: "realized_by", from: later.id, to: chapterTen.id },
    ],
    linkedLists: { outline: [{ nodeIds: [later.id, earlier.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(chapterGraph, chapterGraph.nodes).map((row) => row.node.id),
    [earlier.id, later.id],
  );
});

test("does not place an outline with no chapter link after every mapped sibling", () => {
  const unmappedFirst = {
    ...outlineNode("UNMAPPED-FIRST", "First arc", "macro"),
    data: { order: 1, ownerDocumentSyncId: "first-owner" },
  };
  const mappedSecond = {
    ...outlineNode("MAPPED-SECOND", "Second arc", "macro"),
    data: { order: 1, ownerDocumentSyncId: "second-owner" },
  };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const partialGraph = {
    nodes: [unmappedFirst, mappedSecond, chapterOne],
    edges: [{ kind: "chapter_candidate_outline", from: chapterOne.id, to: mappedSecond.id }],
    linkedLists: { outline: [{ nodeIds: [unmappedFirst.id, mappedSecond.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(partialGraph, partialGraph.nodes).map((row) => row.node.id),
    [unmappedFirst.id, mappedSecond.id],
  );
});

test("inherits chapter position through approved refinement descendants", () => {
  const later = { ...outlineNode("LATER", "Later", "macro"), data: { order: 1, ownerDocumentSyncId: "later" } };
  const earlier = { ...outlineNode("EARLIER", "Earlier", "macro"), data: { order: 1, ownerDocumentSyncId: "earlier" } };
  const detail = { ...outlineNode("DETAIL", "First chapter detail", "arc"), data: { order: 1, ownerDocumentSyncId: "detail" } };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const chapterTen = { id: "CHAPTER-0010", kind: "chapter", data: { chapter: 10 } };
  const chapterGraph = {
    nodes: [later, earlier, detail, chapterOne, chapterTen],
    edges: [
      { kind: "refines_to", from: earlier.id, to: detail.id },
      { kind: "chapter_candidate_outline", from: chapterOne.id, to: detail.id },
      { kind: "chapter_candidate_outline", from: chapterTen.id, to: later.id },
    ],
    linkedLists: { outline: [{ nodeIds: [later.id, earlier.id, detail.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(chapterGraph, chapterGraph.nodes).map((row) => row.node.id),
    [earlier.id, later.id],
  );
});

test("keeps explicit sibling sequence ahead of chapter-derived order", () => {
  const first = { ...outlineNode("FIRST", "First", "macro"), data: { order: 1, ownerDocumentSyncId: "first" } };
  const second = { ...outlineNode("SECOND", "Second", "macro"), data: { order: 1, ownerDocumentSyncId: "second" } };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const chapterTen = { id: "CHAPTER-0010", kind: "chapter", data: { chapter: 10 } };
  const sequenceGraph = {
    nodes: [second, first, chapterOne, chapterTen],
    edges: [
      { kind: "sequence_next", scope: "outline", from: first.id, to: second.id },
      { kind: "realized_by", from: second.id, to: chapterOne.id },
      { kind: "realized_by", from: first.id, to: chapterTen.id },
    ],
    linkedLists: { outline: [{ nodeIds: [second.id, first.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(sequenceGraph, sequenceGraph.nodes).map((row) => row.node.id),
    [first.id, second.id],
  );
});

test("keeps local document order ahead of inferred chapter position", () => {
  const first = { ...outlineNode("FIRST", "First", "macro"), data: { order: 1, ownerDocumentSyncId: "same-owner" } };
  const second = { ...outlineNode("SECOND", "Second", "macro"), data: { order: 2, ownerDocumentSyncId: "same-owner" } };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const chapterTen = { id: "CHAPTER-0010", kind: "chapter", data: { chapter: 10 } };
  const localGraph = {
    nodes: [second, first, chapterOne, chapterTen],
    edges: [
      { kind: "realized_by", from: second.id, to: chapterOne.id },
      { kind: "realized_by", from: first.id, to: chapterTen.id },
    ],
    linkedLists: { outline: [{ nodeIds: [second.id, first.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(localGraph, localGraph.nodes).map((row) => row.node.id),
    [first.id, second.id],
  );
});

test("keeps local order when a filtered-out sibling breaks the explicit sequence", () => {
  const first = { ...outlineNode("FIRST", "First", "macro"), data: { order: 1, ownerDocumentSyncId: "same-owner" } };
  const second = { ...outlineNode("SECOND", "Second", "macro"), data: { order: 2, ownerDocumentSyncId: "same-owner" } };
  const last = { ...outlineNode("LAST", "Last", "macro"), data: { order: 4, ownerDocumentSyncId: "same-owner" } };
  const chapterOne = { id: "CHAPTER-0001", kind: "chapter", data: { chapter: 1 } };
  const siblingGraph = {
    nodes: [last, first, second, chapterOne],
    edges: [
      { kind: "sequence_next", scope: "outline", from: first.id, to: second.id },
      { kind: "realized_by", from: last.id, to: chapterOne.id },
    ],
    linkedLists: { outline: [{ nodeIds: [last.id, first.id, second.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(siblingGraph, siblingGraph.nodes).map((row) => row.node.id),
    [first.id, second.id, last.id],
  );
});

test("a pending root without order does not discard the order of current roots", () => {
  const pending = { ...outlineNode("PENDING", "Pending", "macro"), status: "PENDING_REVIEW" };
  const later = { ...outlineNode("LATER", "Later", "macro"), data: { order: 3 } };
  const earlier = { ...outlineNode("EARLIER", "Earlier", "macro"), data: { order: 1 } };
  const mixedGraph = {
    nodes: [pending, later, earlier],
    linkedLists: { outline: [{ nodeIds: [pending.id, later.id, earlier.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(mixedGraph, mixedGraph.nodes).map((row) => row.node.id),
    [earlier.id, later.id, pending.id],
  );
});

test("builds only loaded child levels in lazy mode", () => {
  const rootOnly = buildOutlineHierarchyTree(
    graph,
    graph.nodes,
    ["current", "pending"],
    new Set(),
    { lazy: true },
  );

  assert.equal(rootOnly.length, 1);
  assert.equal(rootOnly[0].node.id, l1.id);
  assert.equal(rootOnly[0].hasChildren, true);
  assert.deepEqual(rootOnly[0].children, []);

  const levelTwo = buildOutlineHierarchyTree(
    graph,
    graph.nodes,
    ["current", "pending"],
    new Set(),
    { lazy: true, loadedChildIdsByParent: { [l1.id]: [l2a.id, l2b.id] } },
  );

  assert.deepEqual(levelTwo[0].children.map((row) => row.node.id), [l2a.id, l2b.id]);
  assert.equal(levelTwo[0].children[0].hasChildren, true);
  assert.deepEqual(levelTwo[0].children[0].children, []);

  const levelThree = buildOutlineHierarchyTree(
    graph,
    graph.nodes,
    ["current", "pending"],
    new Set(),
    {
      lazy: true,
      loadedChildIdsByParent: {
        [l1.id]: [l2a.id, l2b.id],
        [l2a.id]: [l3.id],
      },
    },
  );
  assert.equal(levelThree[0].children[0].children[0].node.id, l3.id);
});

test("keeps the ancestor chain as context when only a descendant matches filters", () => {
  const tree = buildOutlineHierarchyTree(graph, [l3]);

  assert.equal(tree.length, 1);
  assert.equal(tree[0].node.id, l1.id);
  assert.equal(tree[0].contextOnly, true);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [l2a.id]);
  assert.equal(tree[0].children[0].contextOnly, true);
  assert.equal(tree[0].children[0].children[0].node.id, l3.id);
  assert.equal(tree[0].children[0].children[0].contextOnly, false);
});

test("promotes an outline with a missing parent to a safe Level 1 root", () => {
  const orphan = outlineNode("OUTLINE-ORPHAN", "Cô phong độc lập", "arc");
  const orphanGraph = {
    nodes: [orphan],
    linkedLists: {
      outline: [],
      outlineHierarchy: {
        roots: [],
        maxDepth: 4,
        parentByChild: { [orphan.id]: "OUTLINE-MISSING" },
        childrenByParent: {},
        depths: { [orphan.id]: 4 },
      },
    },
  };

  const tree = buildOutlineHierarchyTree(orphanGraph, [orphan]);

  assert.equal(tree.length, 1);
  assert.equal(tree[0].node.id, orphan.id);
  assert.equal(tree[0].level, 1);
  assert.equal(tree[0].depth, 0);
});

test("does not restore a deprecated outline as context parent", () => {
  const retired = { ...outlineNode("OUTLINE-OLD", "Bug Base — DEPRECATED", "spine"), status: "SUPERSEDED" };
  const current = { ...outlineNode("OUTLINE-CURRENT", "Current arc", "arc"), data: { resolution: "arc", parentId: retired.id } };
  const retiredGraph = {
    nodes: [retired, current],
    linkedLists: {
      outline: [
        { parentId: null, nodeIds: [retired.id], headIds: [retired.id] },
        { parentId: retired.id, nodeIds: [current.id], headIds: [current.id] },
      ],
      outlineHierarchy: {
        roots: [retired.id],
        maxDepth: 1,
        parentByChild: { [current.id]: retired.id },
        childrenByParent: { [retired.id]: [current.id] },
        depths: { [retired.id]: 0, [current.id]: 1 },
      },
    },
  };

  const tree = buildOutlineHierarchyTree(retiredGraph, [retired, current]);

  assert.deepEqual(tree.map((row) => row.node.id), [current.id]);
  assert.equal(tree[0].contextOnly, false);
});

test("nests cross-document semantic refinements from refines_to edges", () => {
  const macro = outlineNode("CLOUD-L1", "Định hướng lớn", "macro");
  const arc = outlineNode("CLOUD-L2", "Đại arc", "arc");
  macro.data.resolutionLevel = 1;
  arc.data.resolutionLevel = 2;
  const crossLevelGraph = {
    nodes: [arc, macro],
    edges: [{ id: "lineage-1", kind: "refines_to", from: macro.id, to: arc.id }],
    linkedLists: { outline: [], outlineHierarchy: null },
  };

  const tree = buildOutlineHierarchyTree(crossLevelGraph, crossLevelGraph.nodes);

  assert.deepEqual(tree.map((row) => row.node.id), [macro.id]);
  assert.equal(tree[0].semanticLevel, 1);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [arc.id]);
  assert.equal(tree[0].children[0].semanticLevel, 2);
});

test("nests child-to-parent outline refinement edges", () => {
  const macro = outlineNode("CLOUD-L1-NEW", "Parent", "macro");
  const arc = outlineNode("CLOUD-L2-NEW", "Child", "arc");
  macro.data.resolutionLevel = 1;
  arc.data.resolutionLevel = 2;
  const graph = {
    nodes: [arc, macro],
    edges: [{
      id: "lineage-new",
      kind: "outline_refines_parent",
      from: arc.id,
      to: macro.id,
    }],
    linkedLists: { outline: [], outlineHierarchy: null },
  };

  const tree = buildOutlineHierarchyTree(graph, graph.nodes);

  assert.deepEqual(tree.map((row) => row.node.id), [macro.id]);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [arc.id]);
  assert.deepEqual(outlineDirectChildIds(graph, macro.id), [arc.id]);
});

test("keeps same-level outlines from separate documents as ordered roots despite stale parent edges", () => {
  const opening = { ...outlineNode("OPENING", "Cold open", "macro"), data: { resolutionLevel: 1, order: 1, ownerDocumentSyncId: "opening" } };
  const thienNam = { ...outlineNode("THIEN-NAM", "Thiên Nam", "macro"), data: { resolutionLevel: 1, order: 3, ownerDocumentSyncId: "thien-nam" } };
  const daiTe = { ...outlineNode("DAI-TE", "Đại Tế", "macro"), data: { resolutionLevel: 1, order: 4, ownerDocumentSyncId: "dai-te" } };
  const sameLevelGraph = {
    nodes: [daiTe, thienNam, opening],
    edges: [{ kind: "outline_parent", from: daiTe.id, to: thienNam.id }],
    linkedLists: { outline: [{ nodeIds: [opening.id, thienNam.id, daiTe.id] }] },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(sameLevelGraph, sameLevelGraph.nodes).map((row) => row.node.id),
    [opening.id, thienNam.id, daiTe.id],
  );
  assert.deepEqual(outlineDirectChildIds(sameLevelGraph, thienNam.id), []);
});

test("ignores stale cross-document hierarchy links when a legacy node has no resolution level", () => {
  const first = { ...outlineNode("FIRST", "First", "macro"), data: { order: 1, ownerDocumentSyncId: "first" } };
  const second = { ...outlineNode("SECOND", "Second", "macro"), data: { order: 2, ownerDocumentSyncId: "second" } };
  const legacyGraph = {
    nodes: [second, first],
    edges: [{ kind: "outline_parent", from: second.id, to: first.id }],
    linkedLists: {
      outline: [{ nodeIds: [second.id, first.id] }],
      outlineHierarchy: {
        parentByChild: { [second.id]: first.id },
        childrenByParent: { [first.id]: [second.id] },
      },
    },
  };

  assert.deepEqual(
    buildOutlineHierarchyTree(legacyGraph, legacyGraph.nodes).map((row) => row.node.id),
    [first.id, second.id],
  );
  assert.deepEqual(outlineDirectChildIds(legacyGraph, first.id), []);
});

test("retains same-document outline hierarchy and rejects same-level refinement", () => {
  const parent = { ...outlineNode("PARENT", "Parent", "macro"), data: { resolutionLevel: 1, ownerDocumentSyncId: "shared" } };
  const nested = { ...outlineNode("NESTED", "Nested", "macro"), data: { resolutionLevel: 1, ownerDocumentSyncId: "shared" } };
  const unrelated = { ...outlineNode("UNRELATED", "Unrelated", "macro"), data: { resolutionLevel: 1, ownerDocumentSyncId: "other" } };
  const graphWithInvalidRefinement = {
    nodes: [parent, nested, unrelated],
    edges: [
      { kind: "outline_parent", from: nested.id, to: parent.id },
      { kind: "refines_to", from: parent.id, to: unrelated.id },
    ],
    linkedLists: { outline: [{ nodeIds: [parent.id, nested.id, unrelated.id] }] },
  };

  const tree = buildOutlineHierarchyTree(graphWithInvalidRefinement, graphWithInvalidRefinement.nodes);
  assert.deepEqual(tree.map((row) => row.node.id), [parent.id, unrelated.id]);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [nested.id]);
  assert.deepEqual(outlineDirectChildIds(graphWithInvalidRefinement, parent.id), [nested.id]);
});

test("filters current, pending, superseded, and rejected outlines without losing ancestor context", () => {
  const current = outlineNode("FILTER-CURRENT", "Current", "macro");
  const pending = { ...outlineNode("FILTER-PENDING", "Pending", "arc"), status: "PENDING_REVIEW" };
  const superseded = { ...outlineNode("FILTER-SUPERSEDED", "Superseded", "beat"), status: "SUPERSEDED" };
  const rejected = { ...outlineNode("FILTER-REJECTED", "Rejected", "beat"), status: "REJECTED" };
  const filterGraph = {
    nodes: [current, pending, superseded, rejected],
    edges: [
      { id: "current-pending", kind: "refines_to", from: current.id, to: pending.id },
      { id: "current-superseded", kind: "refines_to", from: current.id, to: superseded.id },
      { id: "current-rejected", kind: "refines_to", from: current.id, to: rejected.id },
    ],
    linkedLists: { outline: [], outlineHierarchy: null },
  };

  assert.equal(outlineStatusGroup(current), "current");
  assert.equal(outlineStatusGroup(pending), "pending");
  assert.equal(outlineStatusGroup(superseded), "superseded");
  assert.equal(outlineStatusGroup(rejected), "rejected");
  const tree = buildOutlineHierarchyTree(filterGraph, filterGraph.nodes, ["superseded", "rejected"]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].node.id, current.id);
  assert.equal(tree[0].contextOnly, true);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [superseded.id, rejected.id]);
  assert.ok(tree[0].children.every((row) => !row.contextOnly));
});

test("uses Cloud refinement edges to nest nodes inside a flat outline list", () => {
  const parent = outlineNode("FLAT-PARENT", "Parent", "macro");
  const child = outlineNode("FLAT-CHILD", "Child", "arc");
  const flatGraph = {
    nodes: [parent, child],
    edges: [{ id: "refines", kind: "refines_to", from: parent.id, to: child.id }],
    linkedLists: { outline: [{ nodeIds: [parent.id, child.id] }], outlineHierarchy: null },
  };
  const tree = buildOutlineHierarchyTree(flatGraph, flatGraph.nodes);
  assert.deepEqual(tree.map((row) => row.node.id), [parent.id]);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [child.id]);
});

test("recovers direct projected children when lazy Cloud lookup returns no rows", () => {
  const parent = outlineNode("LAZY-PARENT", "Parent", "macro");
  const refinedChild = outlineNode("LAZY-REFINED", "Refined child", "arc");
  const nestedChild = outlineNode("LAZY-NESTED", "Nested child", "beat");
  const lazyGraph = {
    nodes: [parent, refinedChild, nestedChild],
    edges: [
      { id: "refine", kind: "refines_to", from: parent.id, to: refinedChild.id },
      { id: "parent", kind: "outline_parent", from: nestedChild.id, to: parent.id },
    ],
    linkedLists: { outline: [], outlineHierarchy: { childrenByParent: {} } },
  };

  assert.deepEqual(outlineDirectChildIds(lazyGraph, parent.id), [refinedChild.id, nestedChild.id]);
});

test("uses proposal outline_parent edges to nest units from one review", () => {
  const parent = outlineNode("PROPOSAL-PARENT", "Proposal parent", "arc");
  const child = outlineNode("PROPOSAL-CHILD", "Proposal child", "beat");
  parent.status = "PENDING_REVIEW";
  child.status = "PENDING_REVIEW";
  const proposalGraph = {
    nodes: [parent, child],
    edges: [{ id: "parent", kind: "outline_parent", from: child.id, to: parent.id }],
    linkedLists: { outline: [{ nodeIds: [parent.id, child.id] }], outlineHierarchy: null },
  };
  const tree = buildOutlineHierarchyTree(proposalGraph, proposalGraph.nodes);
  assert.deepEqual(tree.map((row) => row.node.id), [parent.id]);
  assert.deepEqual(tree[0].children.map((row) => row.node.id), [child.id]);
});


test("treats stale outline proposals as hidden rather than pending", () => {
  const stale = { ...outlineNode("FILTER-STALE", "Stale", "arc"), status: "STALE" };
  assert.equal(outlineStatusGroup(stale), null);
  const deleted = { ...outlineNode("FILTER-DELETED", "Deleted", "arc"), status: "DELETED" };
  const pendingDeleted = { ...outlineNode("FILTER-PENDING-DELETED", "Deleted proposal", "arc"),
    status: "PENDING_REVIEW", data: { deleted: true } };
  const pendingStale = { ...outlineNode("FILTER-PENDING-STALE", "Stale proposal", "arc"),
    status: "PENDING_REVIEW", data: { proposalVersionStatus: "STALE" } };
  assert.equal(outlineStatusGroup(deleted), null);
  assert.equal(outlineStatusGroup(pendingDeleted), null);
  assert.equal(outlineStatusGroup(pendingStale), null);

  const staleGraph = {
    nodes: [stale],
    edges: [],
    linkedLists: { outline: [{ nodeIds: [stale.id] }], outlineHierarchy: null },
  };
  assert.deepEqual(buildOutlineHierarchyTree(staleGraph, staleGraph.nodes), []);
});

test("counts proposal lifecycle filters by review instead of outline unit", () => {
  const current = outlineNode("CURRENT", "Current", "macro");
  const pendingUnits = Array.from({ length: 53 }, (_, index) => ({
    ...outlineNode(`PENDING-${index}`, `Pending ${index}`, "arc"),
    status: "PENDING_REVIEW",
    data: { resolution: "arc", reviewId: "review-1" },
    provenance: { source: "cloud-outline-review-proposal", reviewId: "review-1" },
  }));

  assert.deepEqual(outlineStatusCounts([current, ...pendingUnits]), {
    current: 1,
    pending: 1,
    superseded: 0,
    rejected: 0,
  });
});

test("Demo Story Cloud L1 shows only current L2 edges, not historical approved siblings", () => {
  const l1 = { id: "l1-doi-hu-quy-long", kind: "outline", subtype: "spine",
    status: "APPROVED", label: "Đời Hư Quỷ Long",
    data: { stableId: "l1-clean-1", resolutionLevel: 1, documentId: "l1-doc" } };
  const previous = ["Cánh tay từ phía bên kia màn hình", "Lân Độ — làm người giữa Quỷ Long"]
    .flatMap((title, index) => [1, 2].map((revision) => ({
      id: `historical-${index}-${revision}`, kind: "outline", subtype: "arc",
      status: "APPROVED", label: title,
      data: { stableId: `retired-${index}-${revision}`, resolutionLevel: 2,
        documentId: `old-owner-${index}` },
    })));
  const current = [
    "Thành Quỷ Long trước ngày xuất chinh",
    "Long Giáp — cộng mệnh với ma vật",
    "Dưới cờ quân Quỷ Long",
    "Máu đổ bên kia Giới Môn",
  ].map((title, index) => ({
    id: `current-l2-${index + 1}`, kind: "outline", subtype: "arc",
    status: "APPROVED", label: title,
    data: { stableId: `demo-l2-r3-01-${index + 1}`,
      resolutionLevel: 2, documentId: "current-owner" },
  }));
  const graph = {
    nodes: [l1, ...previous, ...current],
    edges: [...previous, ...current].map((node) => ({
      id: `refines-${node.id}`, kind: "outline_refines_parent",
      from: node.id, to: l1.id, scope: "outline",
    })),
    linkedLists: { outline: [{ nodeIds: [l1.id] }] },
  };
  const loaded = selectCurrentRefinementChildren(
    [...previous, ...current], current,
  );
  assert.deepEqual(loaded.map((node) => node.id), current.map((node) => node.id));
  const tree = buildOutlineHierarchyTree(graph, graph.nodes, ["current"], new Set(), {
    lazy: true,
    loadedChildIdsByParent: { [l1.id]: loaded.map((node) => node.id) },
  });
  assert.deepEqual(tree.find((node) => node.node.id === l1.id).children
    .map((node) => node.node.label), current.map((node) => node.label));
});

test("the Cloud outline tree requests CURRENT children and never merges historical graph links", () => {
  const source = readFileSync(
    new URL("../components/graph/molecules/OutlineHierarchyList.tsx", import.meta.url), "utf8",
  );
  assert.match(source, /parentStableId,\s*false,/u);
  assert.match(source, /selectCurrentRefinementChildren\(candidates, fetchedNodes\)/u);
  assert.doesNotMatch(source, /localChildNodes|\.\.\.localChildNodes/u);
});

test("PERF-01 bounded root-only Cloud page retains lazy expand affordance", () => {
  const root = {
    ...outlineNode("QA-ROOT", "QA root", "macro"),
    data: { stableId: "QA-ROOT", documentId: "qa-document", versionId: "qa-version" },
  };
  const page = { nodes: [root], edges: [], linkedLists: { outline: [] } };
  const result = buildOutlineHierarchyTree(
    page, page.nodes, ["current", "pending"], new Set([root.id]),
    { lazy: true, loadedChildIdsByParent: {} },
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].hasChildren, true);
  assert.deepEqual(result[0].children, []);
});

test("outline hierarchy defaults to the current active outline only", () => {
  const source = readFileSync(
    new URL("../components/graph/molecules/OutlineHierarchyList.tsx", import.meta.url), "utf8",
  );
  assert.match(source, /new Set\(\["current"\]\)/u);
});
