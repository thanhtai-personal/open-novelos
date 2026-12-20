import test from "node:test";
import assert from "node:assert/strict";
import {
  canAssignWorkspaceOwner,
  listOwnerlessWorkspaceProjects,
} from "./workspace-owner-assignment-policy.mjs";

test("only an admin can assign an owner to an ownerless workspace", () => {
  assert.equal(canAssignWorkspaceOwner("admin"), true);
  assert.equal(canAssignWorkspaceOwner("editor"), false);
  assert.equal(canAssignWorkspaceOwner("reader"), false);
  assert.equal(canAssignWorkspaceOwner(null), false);
});

test("lists only projects that do not have an owner", () => {
  const projects = [
    { id: "ownerless", ownerUserId: null, name: "Chưa có tác giả" },
    { id: "owned", ownerUserId: "author-1", name: "Đã có tác giả" },
  ];

  assert.deepEqual(
    listOwnerlessWorkspaceProjects(projects).map((project) => project.id),
    ["ownerless"],
  );
});
