import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWorldHistory,
  selectWorldEpochOutlineSubgraph,
} from "./worldHistoryProjection.mjs";

function node(id, subtype, data = {}, status = "LOCKED", kind = "world") {
  return { id, kind, subtype, label: id, status, provenance: {}, data };
}

function edge(id, kind, from, to, role) {
  return { id, kind, from, to, role };
}

test("xếp kỷ nguyên theo chuỗi world_epoch_next thay vì thứ tự mảng graph", () => {
  const nodes = [
    node("epoch-3", "world-epoch", { order: 3 }),
    node("epoch-1", "world-epoch", { order: 1 }),
    node("epoch-2", "world-epoch", { order: 2 }, "CURRENT"),
  ];
  const edges = [
    edge("next-2", "world_epoch_next", "epoch-2", "epoch-3"),
    edge("next-1", "world_epoch_next", "epoch-1", "epoch-2"),
  ];

  const history = buildWorldHistory(nodes, edges);

  assert.deepEqual(history.epochs.map((epoch) => epoch.id), ["epoch-1", "epoch-2", "epoch-3"]);
  assert.equal(history.currentEpochId, "epoch-2");
});

test("gom tầng thế giới, sự kiện và dàn ý vào đúng kỷ nguyên", () => {
  const nodes = [
    node("tier-3d", "world-tier", { dimension: 3, summary: "Nội giới" }),
    node("epoch-current", "world-epoch", { order: 9, summary: "Hiện tại" }, "CURRENT"),
    node("event-arrival", "world-event", { summary: "Nhập thai" }),
    node("outline-1", "arc", { order: 1 }, "READY", "outline"),
  ];
  const edges = [
    edge("tier", "epoch_operates_at_tier", "epoch-current", "tier-3d"),
    edge("event", "world_event_occurs_in_epoch", "event-arrival", "epoch-current"),
    edge("outline", "outline_occurs_in_epoch", "outline-1", "epoch-current"),
  ];

  const history = buildWorldHistory(nodes, edges);

  assert.equal(history.epochs[0].tierId, "tier-3d");
  assert.deepEqual(history.epochs[0].events.map((item) => item.id), ["event-arrival"]);
  assert.deepEqual(history.epochs[0].outlines.map((item) => item.id), ["outline-1"]);
  assert.deepEqual(history.tiers[0].epochIds, ["epoch-current"]);
  assert.equal(history.counts.events, 1);
  assert.equal(history.counts.outlines, 1);
});

test("nối năng lực vượt chiều với các tầng mà năng lực tác động", () => {
  const nodes = [
    node("tier-3d", "world-tier", { dimension: 3 }),
    node("tier-4d", "world-tier", { dimension: 4 }),
    node("weaving", "capability-law", { summary: "Công cụ N+1" }, "LOCKED", "canon"),
  ];
  const edges = [
    edge("tier-next", "world_tier_next", "tier-3d", "tier-4d"),
    edge("projects", "capability_projects_above_tier", "weaving", "tier-3d", "4d-tool-in-3d"),
    edge("targets", "capability_target_tier", "weaving", "tier-4d", "future-target-layer"),
  ];

  const history = buildWorldHistory(nodes, edges);

  assert.deepEqual(history.tiers.map((tier) => tier.id), ["tier-3d", "tier-4d"]);
  assert.deepEqual(history.capabilities[0].tierLinks, [
    { tierId: "tier-3d", kind: "capability_projects_above_tier", role: "4d-tool-in-3d" },
    { tierId: "tier-4d", kind: "capability_target_tier", role: "future-target-layer" },
  ]);
  assert.deepEqual(history.tiers[0].capabilityIds, ["weaving"]);
  assert.deepEqual(history.tiers[1].capabilityIds, ["weaving"]);
});

test("dùng order/dimension làm thứ tự dự phòng và trả trạng thái rỗng an toàn", () => {
  const history = buildWorldHistory([
    node("epoch-late", "world-epoch", { order: 20 }),
    node("tier-5d", "world-tier", { dimension: 5 }),
    node("epoch-early", "world-epoch", { order: 10 }),
    node("tier-3d", "world-tier", { dimension: 3 }),
  ], []);

  assert.deepEqual(history.epochs.map((epoch) => epoch.id), ["epoch-early", "epoch-late"]);
  assert.deepEqual(history.tiers.map((tier) => tier.id), ["tier-3d", "tier-5d"]);
  assert.equal(history.currentEpochId, "epoch-late");
  assert.deepEqual(buildWorldHistory([], []).counts, { tiers: 0, epochs: 0, events: 0, outlines: 0, capabilities: 0 });
});

test("dựng subgraph chỉ gồm dàn ý nối vào đúng kỷ nguyên đang chọn", () => {
  const nodes = [
    node("epoch-current", "world-epoch", { order: 9 }, "CURRENT"),
    node("epoch-future", "world-epoch", { order: 10 }),
    node("outline-3", "arc", { order: 3 }, "READY", "outline"),
    node("outline-1", "arc", { order: 1 }, "READY", "outline"),
    node("outline-2", "arc", { order: 2 }, "READY", "outline"),
    node("outline-future", "arc", { order: 4 }, "READY", "outline"),
  ];
  const edges = [
    edge("link-3", "outline_occurs_in_epoch", "outline-3", "epoch-current"),
    edge("link-1", "outline_occurs_in_epoch", "outline-1", "epoch-current"),
    edge("link-2", "outline_occurs_in_epoch", "outline-2", "epoch-current"),
    edge("link-future", "outline_occurs_in_epoch", "outline-future", "epoch-future"),
  ];

  const subgraph = selectWorldEpochOutlineSubgraph(nodes, edges, "epoch-current", { offset: 1, limit: 2 });

  assert.deepEqual(subgraph.nodes.map((item) => item.id), ["epoch-current", "outline-2", "outline-3"]);
  assert.deepEqual(subgraph.edges.map((item) => item.id), ["link-2", "link-3"]);
  assert.equal(subgraph.totalOutlines, 3);
  assert.equal(subgraph.hasPrevious, true);
  assert.equal(subgraph.hasNext, false);
});

test("subgraph không bịa liên kết khi kỷ nguyên không tồn tại", () => {
  const subgraph = selectWorldEpochOutlineSubgraph([], [], "missing", { offset: 0, limit: 12 });

  assert.deepEqual(subgraph.nodes, []);
  assert.deepEqual(subgraph.edges, []);
  assert.equal(subgraph.totalOutlines, 0);
});
