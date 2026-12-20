import test from "node:test";
import assert from "node:assert/strict";
import {
  pageCursorsForScope,
  sameRecordPageScope,
  sameResourceExplorerPageScope,
  shouldRefreshCloudDraft,
} from "./cloud-record-page-state.mjs";

test("page cursor never leaks across project, tab, sort or search", () => {
  const state = {
    scopeKey: "project-a:editor:chapter-asc:dragon",
    cursors: [null, "10:aaa"],
  };
  assert.deepEqual(pageCursorsForScope(state, state.scopeKey), state.cursors);
  for (const key of [
    "project-b:editor:chapter-asc:dragon",
    "project-a:ideas:chapter-asc:dragon",
    "project-a:editor:chapter-desc:dragon",
    "project-a:editor:chapter-asc:beast",
  ]) assert.deepEqual(pageCursorsForScope(state, key), [null]);
});

test("placeholder records are reused only when the page cursor changes", () => {
  const key = ["cloud-workspace", "record-pages", "author", "project-a",
    "DOCUMENT", "STYLE_GUIDE", "gold", null, "", 10, ""];
  const next = [...key];
  next[7] = "next-cursor";
  assert.equal(sameRecordPageScope(key, next), true);
  for (const index of [2, 3, 4, 5, 6, 8, 9, 10]) {
    const changed = [...next];
    changed[index] = "other";
    assert.equal(sameRecordPageScope(key, changed), false);
  }
  assert.equal(sameRecordPageScope(undefined, next), false);
});

test("Explorer keeps its shell across pages but isolates projects and filters", () => {
  const input = { view: "library", page: 1, pageSize: 20, q: "moon",
    scope: "PROJECT", group: "category", sort: "updated-desc" };
  const key = ["cloud-workspace", "resource-explorer", "author", "project-a", input];
  assert.equal(sameResourceExplorerPageScope(key, [...key.slice(0, 4),
    { ...input, page: 2 }]), true);
  assert.equal(sameResourceExplorerPageScope(key, [...key.slice(0, 4),
    { ...input, q: "sun" }]), false);
  assert.equal(sameResourceExplorerPageScope(key, [...key.slice(0, 3),
    "project-b", { ...input, page: 2 }]), false);
});

test("background revision refresh preserves unsaved drafts", () => {
  const base = { key: "DOCUMENT:doc-1", body: "old manuscript" };
  assert.equal(shouldRefreshCloudDraft(base, "DOCUMENT:doc-1", "my edits"), false);
  assert.equal(shouldRefreshCloudDraft(base, "DOCUMENT:doc-1", "old manuscript"), true);
  assert.equal(shouldRefreshCloudDraft(base, "DOCUMENT:doc-2", "my edits"), true);
  assert.equal(shouldRefreshCloudDraft(null, "DOCUMENT:doc-1", ""), true);
});
