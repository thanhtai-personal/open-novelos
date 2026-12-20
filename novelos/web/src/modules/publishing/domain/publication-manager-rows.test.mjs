import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicationManagerRows } from "./publication-manager-rows.mjs";

test("keeps published-only chapters visible before approved-only chapters", () => {
  const approved = [
    { number: 11, title: "Chương 11", content: "draft 11" },
    { number: 12, title: "Chương 12", content: "draft 12" },
  ];
  const published = Array.from({ length: 10 }, (_, index) => ({
    number: index + 1,
    title: `Chương ${index + 1}`,
    excerpt: `public ${index + 1}`,
  }));

  const rows = buildPublicationManagerRows(approved, published);
  assert.deepEqual(rows.map((row) => row.number), [1,2,3,4,5,6,7,8,9,10,11,12]);
  assert.equal(rows[0].published, true);
  assert.equal(rows[0].approved, false);
  assert.equal(rows[10].approved, true);
  assert.equal(rows[10].published, false);
});

test("preserves the exact Cloud Approved branch when publishing or updating a chapter", () => {
  const rows = buildPublicationManagerRows([
    { number: 4, title: "Chương 4", content: "Approved prose",
      documentId: "chapter-owner", approvedVersionId: "approved-version" },
  ], [{ number: 4, title: "Previously public" }]);

  assert.equal(rows[0].published, true);
  assert.equal(rows[0].documentId, "chapter-owner");
  assert.equal(rows[0].approvedVersionId, "approved-version");
});
