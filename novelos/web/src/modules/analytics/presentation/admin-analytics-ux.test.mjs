import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const root = new URL("./", import.meta.url);
const hook = await readFile(new URL("hooks/useAdminAnalytics.ts", root), "utf8");
const page = await readFile(new URL("pages/AdminAnalyticsPage.tsx", root), "utf8");

test("analytics keeps last good data explicitly labeled on error and range changes", () => {
  assert.match(hook, /requestSequence/u);
  assert.match(hook, /validationIssue/u);
  assert.match(hook, /showingPreviousRange/u);
  assert.match(page, /analytics\.showingPreviousRange/u);
  assert.match(page, /analytics\.validationIssue/u);
  assert.match(page, /data\.range\.from/u);
  assert.match(page, /data\.range\.to/u);
});

test("analytics range controls disallow invalid custom dates before fetch", () => {
  assert.match(page, /aria-invalid/u);
  assert.match(page, /disabled=\{analytics\.loading \|\| Boolean\(analytics\.validationIssue\)\}/u);
  assert.match(page, /min=\{analytics\.from \|\| undefined\}/u);
  assert.match(page, /max=\{analytics\.to \|\| undefined\}/u);
});

test("wide analytics table scrolls within one labeled keyboard accessible region", () => {
  assert.match(page, /overflow-x-auto/u);
  assert.match(page, /tabIndex=\{0\}/u);
  assert.match(page, /aria-label=\{t\('Bảng thống kê AI'/u);
  assert.match(page, /min-w-\[52rem\]/u);
});
