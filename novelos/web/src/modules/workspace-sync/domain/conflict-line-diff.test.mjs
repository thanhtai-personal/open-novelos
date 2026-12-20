import assert from "node:assert/strict";
import test from "node:test";
import { diffLines } from "./conflict-line-diff.mjs";

test("pairs replacements with stable line numbers", () => {
  assert.deepEqual(
    diffLines("alpha\nold\nomega", "alpha\nnew\nomega"),
    [
      { kind: "equal", value: "alpha", oldLine: 1, newLine: 1 },
      { kind: "remove", value: "old", oldLine: 2 },
      { kind: "add", value: "new", newLine: 2 },
      { kind: "equal", value: "omega", oldLine: 3, newLine: 3 },
    ],
  );
});

test("numbers inserted and removed lines independently", () => {
  assert.deepEqual(
    diffLines("first\nlast", "first\nadded\nlast"),
    [
      { kind: "equal", value: "first", oldLine: 1, newLine: 1 },
      { kind: "add", value: "added", newLine: 2 },
      { kind: "equal", value: "last", oldLine: 2, newLine: 3 },
    ],
  );
});

test("normalizes Windows newlines and handles empty versions", () => {
  assert.deepEqual(diffLines("", "new\r\nline\r\n"), [
    { kind: "add", value: "new", newLine: 1 },
    { kind: "add", value: "line", newLine: 2 },
  ]);
});

test("reconstructs both sides when several nearby lines change", () => {
  const before = "start\nkeep\nold one\nold two\nkeep again\nend";
  const after = "start\nkeep\nnew one\nkeep again\nnew ending\nend";
  const diff = diffLines(before, after);

  assert.equal(
    diff.filter((line) => line.kind !== "add").map((line) => line.value).join("\n"),
    before,
  );
  assert.equal(
    diff.filter((line) => line.kind !== "remove").map((line) => line.value).join("\n"),
    after,
  );
});

test("bounds work for a full rewrite by emitting a replacement block", () => {
  const before = Array.from({ length: 800 }, (_, index) => `old-${index}`).join("\n");
  const after = Array.from({ length: 800 }, (_, index) => `new-${index}`).join("\n");
  const diff = diffLines(before, after);

  assert.equal(diff.length, 1600);
  assert.ok(diff.slice(0, 800).every((line) => line.kind === "remove"));
  assert.ok(diff.slice(800).every((line) => line.kind === "add"));
});

test("reconstructs repeated and reordered lines without losing either version", () => {
  const samples = ["", "a", "b", "a\nb", "b\na", "a\na", "a\nb\nc"];
  for (const before of samples) {
    for (const after of samples) {
      const diff = diffLines(before, after);
      const reconstructedBefore = diff
        .filter((line) => line.kind !== "add")
        .map((line) => line.value)
        .join("\n");
      const reconstructedAfter = diff
        .filter((line) => line.kind !== "remove")
        .map((line) => line.value)
        .join("\n");
      assert.equal(reconstructedBefore, before, `before: ${JSON.stringify(before)} after: ${JSON.stringify(after)}`);
      assert.equal(reconstructedAfter, after, `before: ${JSON.stringify(before)} after: ${JSON.stringify(after)}`);
    }
  }
});
