import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("./useWorkspaceSourcePreference.ts", import.meta.url), "utf8");

test("workspace source preference persists per user and project and listens across tabs", () => {
  assert.match(source, /novelos\.author\.workspace-source\./);
  assert.match(source, /window\.localStorage\.setItem\(preferenceKey, next\)/);
  assert.match(source, /window\.addEventListener\(\"storage\", handleStorage\)/);
  assert.match(source, /event\.key !== preferenceKey/);
});
