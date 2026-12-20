import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const service = await readFile(new URL("./cloud-workspace.service.ts", import.meta.url), "utf8");

test("ordinary Cloud graph mutations do not create releases", () => {
  assert.match(service, /mutateStoryGraph[\s\S]*?uploadStoryGraph\(projectId, next, contentHash\)/u);
});

test("Cloud graph has no author-facing release/version-upgrade action", async () => {
  assert.doesNotMatch(service, /upgradeStoryGraphVersion/u);
  const view = await readFile(
    new URL("../presentation/components/CloudStoryGraphView.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(view, /Nâng version đồ thị|Release graph/u);
});
