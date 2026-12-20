import test from "node:test";
import assert from "node:assert/strict";
import { approvedChapterOutlineNodes } from "./approved-chapter-outline-projection.mjs";

test("approved Ready chapters deterministically project editable chapter-map nodes without prose analysis", () => {
  const nodes = approvedChapterOutlineNodes([
    { path: "manuscript/raw/Chuong-1.md", content: "# Chương 1 — Raw" },
    { path: "manuscript/ready/README.md", content: "# Guide" },
    { path: "manuscript/ready/Chuong-1--ready-001.md", content: "# Chương 1 — First\nA private prose body." },
    { path: "manuscript/ready/Chuong-1--ready-002.md", content: "# Chương 1 — Revised\nDifferent prose." },
    { path: "manuscript/ready/Chuong-2--ready-001.md", content: "# Chương 2" },
  ]);

  assert.equal(nodes.length, 2);
  assert.deepEqual(nodes.map((node) => node.id), [
    "AUTO-READY-CHAPTER-00001",
    "AUTO-READY-CHAPTER-00002",
  ]);
  assert.equal(nodes[0].sourceFile, "manuscript/ready/Chuong-1--ready-002.md");
  assert.equal(nodes[0].title, "Revised");
  assert.equal(nodes[0].summary, "");
  assert.equal(nodes[0].authorEditable, true);
  assert.equal(nodes[0].chapterizationGate, "NOT_REQUIRED_DERIVED_FROM_APPROVED_CHAPTER");
});
