import assert from "node:assert/strict";
import test from "node:test";
import { hashSyncRecord } from "../../../../../shared/story-markdown/sync-record.mjs";
import { incorporateOutlineSidecar } from "./outline-sidecar-sync.mjs";

const outline = {
  syncId: "d0ad992f-0699-5ca5-8576-82b777d32583",
  recordType: "DOCUMENT",
  subtype: "ARC_OUTLINE",
  title: "L1",
  sourceRef: "outlines/l1.md",
  status: "APPROVED",
  contentMd: "## 1. First\nFirst event.\n\n## 2. Second\nSecond event.\n",
  contentJson: {
    resolutionLevel: 1,
    outlineUnits: Array.from({ length: 10 }, (_, index) => ({
      stableId: `l1-${index + 1}`,
      type: "spine",
      title: `Node ${index + 1}`,
      summary: `Event ${index + 1}`,
      parentId: null,
      order: index + 1,
    })),
  },
};

const sidecar = {
  formatVersion: 1,
  source: {
    sourcePath: outline.sourceRef,
    syncId: outline.syncId,
    ownerId: "fcd857e9-5097-5b89-802e-e23bac131e63",
  },
  outlineUnits: Array.from({ length: 10 }, (_, index) => ({
    stableId: `l1-${index + 1}`,
    canonLinks: index === 9 ? [] : Array.from(
      { length: index < 5 ? 2 : 1 },
      (_, link) => ({
        ownerId: `canon-${index}-${link}`,
        sourcePath: `canon/source-${index}-${link}.md`,
      }),
    ),
  })),
};

test("sync record persists 14 sidecar canon links into structured outline references", async () => {
  const updated = await incorporateOutlineSidecar(outline, sidecar);
  assert.equal(updated.contentMd, outline.contentMd);
  assert.deepEqual(updated.contentJson.outlineUnits.map((u) => u.stableId),
    outline.contentJson.outlineUnits.map((u) => u.stableId));
  const references = updated.contentJson.outlineUnits.flatMap((u) => u.references);
  assert.equal(references.length, 14);
  assert.ok(references.every((ref) =>
    ref.type === "CANON" && ref.ownerId && ref.sourcePath.startsWith("canon/")));
  assert.deepEqual(updated.contentJson.outlineUnits[9].references, []);
  assert.equal(updated.contentHash, await hashSyncRecord(updated));
  assert.equal(outline.contentJson.outlineUnits[0].references, undefined);
});

test("sidecar import is idempotent and never adds duplicate references", async () => {
  const first = await incorporateOutlineSidecar(outline, sidecar);
  const second = await incorporateOutlineSidecar(first, sidecar);
  assert.equal(first.contentHash, second.contentHash);
  assert.deepEqual(first.contentJson, second.contentJson);
});

test("sidecar refuses another outline source or mismatched known Cloud owner", async () => {
  await assert.rejects(
    incorporateOutlineSidecar(outline, {
      ...sidecar,
      source: { ...sidecar.source, syncId: "different" },
    }),
    /OUTLINE_GRAPH_SIDECAR_SOURCE_MISMATCH/u,
  );
  await assert.rejects(
    incorporateOutlineSidecar({ ...outline, cloudId: "other-cloud-owner" }, sidecar),
    /OUTLINE_GRAPH_SIDECAR_SOURCE_MISMATCH/u,
  );
});

test("sidecar rejects contradictory canonical owner paths", async () => {
  const prior = {
    ...outline,
    contentJson: {
      ...outline.contentJson,
      outlineUnits: outline.contentJson.outlineUnits.map((u, i) => i
        ? u
        : { ...u, references: [{ type: "CANON", ownerId: "canon-0-0", sourcePath: "canon/elsewhere.md" }] }),
    },
  };
  await assert.rejects(
    incorporateOutlineSidecar(prior, sidecar),
    /OUTLINE_CANON_SIDECAR_LINK_CONFLICT/u,
  );
});
