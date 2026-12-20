import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./cloud-workspace.gateway.ts", import.meta.url),
  "utf8",
);
test("rejects an empty Cloud snapshot response before consumers read project", () => {
  assert.match(source, /authenticatedCloudRequest<CloudSnapshot \| null>/u);
  assert.match(source, /if \(!snapshot\?\.project \|\| !Array\.isArray\(snapshot\.records\)\)/u);
  assert.match(source, /CLOUD_SNAPSHOT_UNAVAILABLE/u);
});
