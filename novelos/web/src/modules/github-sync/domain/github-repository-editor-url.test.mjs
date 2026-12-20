import assert from "node:assert/strict";
import test from "node:test";
import { githubRepositoryEditorUrl } from "./github-repository-editor-url.mjs";

test("opens the bound repository folder on its configured branch", () => {
  assert.equal(
    githubRepositoryEditorUrl({
      repository: "author/story-repo",
      branch: "feature/outline",
      rootPath: "stories/main draft",
    }),
    "https://github.com/author/story-repo/tree/feature%2Foutline/stories/main%20draft",
  );
});

test("opens the repository root when no project root path is configured", () => {
  assert.equal(
    githubRepositoryEditorUrl({ repository: "author/story-repo", branch: "main", rootPath: "" }),
    "https://github.com/author/story-repo/tree/main",
  );
});

test("rejects malformed repository bindings instead of building an unsafe link", () => {
  assert.equal(githubRepositoryEditorUrl({ repository: "https://evil.example/x", branch: "main" }), null);
  assert.equal(githubRepositoryEditorUrl({ repository: "owner/repo", branch: "" }), null);
});
