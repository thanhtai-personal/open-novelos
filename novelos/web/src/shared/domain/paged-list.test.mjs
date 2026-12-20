import assert from "node:assert/strict";
import test from "node:test";
import { chapterNumberFromRecord, pagedItems, sortChapterRecords } from "./paged-list.mjs";

test("chapter sorting is numeric and supports chapter zero", () => {
  const rows = [
    { title: "Chương 10" },
    { title: "Chương 1" },
    { title: "Chương 0" },
    { title: "Chương 2" },
  ];
  assert.deepEqual(sortChapterRecords(rows, "desc").map(chapterNumberFromRecord), [10, 2, 1, 0]);
  assert.deepEqual(sortChapterRecords(rows, "asc").map(chapterNumberFromRecord), [0, 1, 2, 10]);
});

test("paging clamps page without changing the full item count", () => {
  const rows = Array.from({ length: 23 }, (_, index) => index + 1);
  const result = pagedItems(rows, 5, 10);
  assert.equal(result.page, 3);
  assert.equal(result.pageCount, 3);
  assert.deepEqual(result.items, [21, 22, 23]);
  assert.equal(rows.length, 23);
});
