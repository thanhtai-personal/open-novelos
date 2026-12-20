import assert from "node:assert/strict";
import test from "node:test";
import {
  includeActiveLocalWorkspace,
  readActiveLocalWorkspace,
  rememberActiveLocalWorkspace,
} from "./local-workspace-memory.mjs";

function memoryStorage() {
  const rows = new Map();
  return {
    getItem: (key) => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value),
  };
}

test("remembers the active Local Workspace across page loads", () => {
  const storage = memoryStorage();

  rememberActiveLocalWorkspace(storage, {
    workspaceId: "local-1",
    name: "Demo Story",
    savedAt: "2026-09-06T20:00:00.000Z",
  });

  assert.deepEqual(readActiveLocalWorkspace(storage), {
    workspaceId: "local-1",
    name: "Demo Story",
    savedAt: "2026-09-06T20:00:00.000Z",
  });
});

test("keeps localStorage metadata visible when its IndexedDB handle disappeared", () => {
  assert.deepEqual(
    includeActiveLocalWorkspace([], {
      workspaceId: "missing-handle",
      name: "Remembered source",
      savedAt: "2026-09-06T20:00:00.000Z",
    }),
    [{
      workspaceId: "missing-handle",
      name: "Remembered source",
      savedAt: "2026-09-06T20:00:00.000Z",
    }],
  );
});

test("ignores corrupt Local Workspace metadata", () => {
  const storage = memoryStorage();
  storage.setItem("novelos.active-local-workspace.v1", "not-json");

  assert.equal(readActiveLocalWorkspace(storage), null);
});
