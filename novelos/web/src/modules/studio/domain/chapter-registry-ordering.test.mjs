import assert from "node:assert/strict";
import test from "node:test";
import { nextChapterRegistryNumber, orderChapterRegistryRows } from "./chapter-registry-ordering.mjs";

test("chapter registry rows are displayed in numeric chapter order without mutating input", () => {
  const rows = [
    { chapter: 10, title: "Ten" },
    { chapter: 2, title: "Two" },
    { chapter: 1, title: "One" },
  ];

  const ordered = orderChapterRegistryRows(rows);

  assert.deepEqual(ordered.map((row) => row.chapter), [1, 2, 10]);
  assert.deepEqual(rows.map((row) => row.chapter), [10, 2, 1]);
});

test("next chapter number uses the largest chapter instead of the last array item", () => {
  assert.equal(nextChapterRegistryNumber([{ chapter: 9 }, { chapter: 2 }, { chapter: 11 }]), 12);
  assert.equal(nextChapterRegistryNumber([]), 1);
});
