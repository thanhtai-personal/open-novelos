import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const presentationFiles = await Promise.all(
  [
    "./pages/GithubMcpSettingsPage.tsx",
    "./components/GithubConnectionPanel.tsx",
    "./components/GithubBindingPanel.tsx",
    "./components/GithubSyncPanel.tsx",
    "./hooks/useGithubMcpSettings.ts",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
);
const presentation = presentationFiles.join("\n");
const gateway = await readFile(
  new URL("../infrastructure/github-sync.gateway.ts", import.meta.url),
  "utf8",
);

test("GitHub MCP settings separates author connection from project binding", () => {
  assert.match(presentation, /Author GitHub connection/u);
  assert.match(presentation, /Project binding/u);
  assert.match(presentation, /authorize GitHub MCP separately/u);
  assert.match(presentation, /token is included in the handoff/u);
});

test("GitHub sync is explicit preview then execute in both directions", () => {
  assert.match(gateway, /\/preview/u);
  assert.match(gateway, /\/run/u);
  assert.match(presentation, /CLOUD_TO_GITHUB/u);
  assert.match(presentation, /GITHUB_TO_CLOUD/u);
});

test("changing projects clears the previous binding before loading the next one", () => {
  assert.match(presentation, /function selectProject/u);
  assert.match(presentation, /setBinding\(null\)/u);
  assert.match(presentation, /setPreview\(null\)/u);
  assert.match(presentation, /setResult\(null\)/u);
});

test("repository selection is disabled from initial load until requests settle", () => {
  assert.match(presentationFiles[4], /useState\("load"\)/u);
  assert.match(
    presentationFiles[2],
    /<Field label=\{t\("Repository", "Repository"\)\}>[\s\S]*?<select[\s\S]*?disabled=\{Boolean\(busy\)\}/u,
  );
});

test("a bound GitHub project opens the Cloud authoring editor as canonical content", () => {
  assert.match(presentation, /Mở editor Cloud/u);
  assert.match(presentation, /projects\/\$\{encodeURIComponent\(controller\.projectId\)\}\?tab=source/u);
  assert.match(presentation, /Sửa nội dung ở editor Cloud trước/u);
  assert.match(presentationFiles[2], /Mở editor GitHub/u);
  assert.match(presentationFiles[2], /githubRepositoryEditorUrl\(controller\.binding\)/u);
});
