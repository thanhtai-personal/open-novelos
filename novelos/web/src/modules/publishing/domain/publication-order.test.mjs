import assert from "node:assert/strict";
import test from "node:test";
import { sortPublicationChapters } from "./publication-order.mjs";

test("sorts publication chapters numerically instead of lexicographically", () => {
  const chapters = [
    { number: 1, title: "Chương 1" },
    { number: 10, title: "Chương 10" },
    { number: 11, title: "Chương 11" },
    { number: 2, title: "Chương 2" },
  ];

  assert.deepEqual(sortPublicationChapters(chapters, "asc").map((chapter) => chapter.number), [1, 2, 10, 11]);
  assert.deepEqual(sortPublicationChapters(chapters, "desc").map((chapter) => chapter.number), [11, 10, 2, 1]);
});

test("normalizes numeric-string chapter numbers defensively", () => {
  const chapters = [
    { number: "1", title: "Chương 1" },
    { number: "10", title: "Chương 10" },
    { number: "2", title: "Chương 2" },
  ];

  assert.deepEqual(sortPublicationChapters(chapters, "asc").map((chapter) => chapter.number), ["1", "2", "10"]);
});
