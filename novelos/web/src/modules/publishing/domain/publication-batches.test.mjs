import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicationBatches, publicationPayloadBytes } from "./publication-batches.mjs";

function chapter(number, size) {
  return {
    number,
    title: `Chương ${number}`,
    content: "x".repeat(size),
    excerpt: "excerpt",
  };
}

test("bulk publication splits chapters by encoded request size", () => {
  const chapters = [chapter(1, 700), chapter(2, 700), chapter(3, 700)];
  const batches = buildPublicationBatches(chapters, 1_600);
  assert.equal(batches.length, 3);
  assert.deepEqual(batches.flat().map((item) => item.number), [1, 2, 3]);
});

test("each normal batch stays within the configured payload budget", () => {
  const chapters = Array.from({ length: 20 }, (_, index) => chapter(index + 1, 200));
  const batches = buildPublicationBatches(chapters, 2_000);
  assert.ok(batches.length > 1);
  for (const batch of batches) {
    assert.ok(publicationPayloadBytes(batch) <= 2_000);
  }
});
