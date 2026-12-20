import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWorkspaceIdeaProjectScaffold,
  localProjectIdForIdea,
} from "./workspace-idea-project-scaffold.mjs";

const idea = {
  id: "WIDEA-0007",
  title: "Thần hóa Thánh kinh công giáo",
  type: "ARC",
  scope: "OPEN",
  priority: "MEDIUM",
  tags: "myth, faith",
  summary: "Một thế giới thần thoại được tái kiến tạo.",
  storyValue: "Xung đột giữa đức tin và quyền lực.",
  constraints: "Không tự động trở thành canon.",
  notes: "Giữ provenance của ý tưởng nguồn.",
};

test("builds a portable Local Workspace scaffold without a server filesystem path", () => {
  const projectId = localProjectIdForIdea(idea.title);
  const scaffold = buildWorkspaceIdeaProjectScaffold(idea, {
    projectId,
    now: "2026-09-19T00:00:00.000Z",
  });

  assert.equal(projectId, "than-hoa-thanh-kinh-cong-giao");
  assert.ok(scaffold.directories.includes("manuscript/raw"));
  assert.ok(scaffold.directories.includes("ideas/archive"));
  assert.match(scaffold.files["README.md"], /WIDEA-0007/u);
  assert.match(scaffold.files["ideas/items/IDEA-0001_bootstrap.md"], /WORKSPACE:WIDEA-0007/u);
  assert.equal(
    JSON.parse(scaffold.files[".novelos/config/novel-os.json"]).projectId,
    projectId,
  );
  assert.ok(
    Object.keys(scaffold.files).every((path) => !path.startsWith("/var/task")),
  );
});

test("escapes table separators from idea titles in the project registry", () => {
  const scaffold = buildWorkspaceIdeaProjectScaffold(
    { ...idea, title: "Thiên | Địa" },
    { projectId: "thien-dia", now: "2026-09-19T00:00:00.000Z" },
  );

  assert.match(
    scaffold.files["ideas/000_IDEA_REGISTRY.md"],
    /Thiên \\| Địa/u,
  );
});
