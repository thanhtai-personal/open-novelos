import assert from "node:assert/strict";
import test from "node:test";
import { buildUnifiedCloudStoryGraph } from "../../cloud-workspace/domain/cloud-story-graph-projection.mjs";
import { buildLocalWorkspaceStoryGraph } from "./local-story-graph-rebuild.mjs";
import { parseWorkspaceRecord } from "./workspace-record-parser.mjs";

test("outline canon references survive Local parse, rebuild, and Cloud projection", async () => {
  const outlineSyncId = "d0ad992f-0699-5ca5-8576-82b777d32583";
  const outlineOwnerId = "3174ff61-b68c-5ed3-abb8-23c70adb4b52";
  const canonSyncId = "fcd857e9-5097-5b89-802e-e23bac131e63";
  const canonOwnerId = "e107f7df-7c90-5cb3-96d2-da6490f4dcf7";
  const graphNodeId = `owner:document:${canonOwnerId}`;
  const reference = {
    type: "CANON",
    id: graphNodeId,
    graphNodeId,
    ownerType: "DOCUMENT",
    ownerId: canonOwnerId,
    sourcePath: "canon/world.md",
    ownerSourcePath: "canon/world.md",
    targetKind: "canon",
  };
  const outline = await parseWorkspaceRecord(
    "outlines/story-l1.md",
    "## 1. Opening\nA broad opening movement.\n",
    outlineSyncId,
    undefined,
    {
      formatVersion: 1,
      syncId: outlineSyncId,
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{
          stableId: "l1-001",
          type: "macro",
          title: "Opening",
          summary: "A broad opening movement.",
          order: 1,
          parentId: null,
          references: [reference],
        }],
      },
    },
  );
  const canon = await parseWorkspaceRecord(
    "canon/world.md",
    "# World owner\n\n**Trạng thái:** CURRENT — CANON OWNER.\n",
    canonSyncId,
  );
  const localGraph = buildLocalWorkspaceStoryGraph({
    records: [
      { ...outline, cloudId: outlineOwnerId, revision: 2 },
      { ...canon, cloudId: canonOwnerId, revision: 4 },
    ],
  });
  assert.equal(localGraph.edges.filter((edge) => edge.kind === "outline_links_canon").length, 1);

  const cloudRecord = {
    ...outline,
    cloudId: outlineOwnerId,
    revision: 3,
    versionId: "cc05dd5c-8f05-5dce-bdc7-186034e5dae4",
    status: "APPROVED",
  };
  const cloudGraph = buildUnifiedCloudStoryGraph(localGraph, [cloudRecord]);
  assert.deepEqual(cloudRecord.contentJson.outlineUnits[0].references, [reference]);
  assert.ok(cloudGraph.edges.some((edge) =>
    edge.kind === "outline_links_canon"
      && edge.from === `cloud-outline-unit:${outlineSyncId}:l1-001`
      && edge.to === graphNodeId));
});
