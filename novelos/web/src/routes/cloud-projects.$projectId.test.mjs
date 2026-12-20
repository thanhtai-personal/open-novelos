import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./cloud-projects.$projectId.tsx", import.meta.url), "utf8");
const legacyProjectRouteSource = await readFile(
  new URL("./projects.$projectId.$destination.tsx", import.meta.url),
  "utf8",
);
const projectRouteSource = await readFile(
  new URL("./projects.$projectId.tsx", import.meta.url),
  "utf8",
);

test("legacy Cloud project URLs redirect to the canonical projects route", () => {
  assert.match(source, /to:\s*"\/projects\/\$projectId"/u);
  assert.match(source, /tab:\s*search\.tab/u);
  assert.match(source, /replace:\s*true/u);
});

test("Cloud UUID projects render Cloud workspace while Local project IDs keep nested routes", () => {
  assert.match(legacyProjectRouteSource, /legacyCloudProjectDestination\(/u);
  assert.match(legacyProjectRouteSource, /to:\s*"\/projects\/\$projectId"/u);
  assert.match(
    legacyProjectRouteSource,
    /search:\s*\{\s*tab:\s*cloudDestination\.tab,\s*reviewId:\s*undefined\s*\}/u,
  );
  assert.match(projectRouteSource, /isCloudProjectId\(projectId\)/u);
  assert.match(projectRouteSource, /<CloudWorkspacePage/u);
  assert.match(projectRouteSource, /return <Outlet \/>/u);
});
