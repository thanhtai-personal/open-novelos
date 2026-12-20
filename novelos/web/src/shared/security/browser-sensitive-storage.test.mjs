import assert from "node:assert/strict";
import test from "node:test";
import { clearBrowserSensitiveStorage } from "./browser-sensitive-storage.ts";

test("clears AI credentials and support chat history without touching unrelated session state", () => {
  const values = new Map([
    ["novelos:ai-credentials:v1:project-a", "secret-a"],
    ["novelos:ai-credentials:v1:project-b", "secret-b"],
    ["novelos:support-chat:v1:project-a:openai", "private chat history"],
    ["novelos.cloud.session", "session"],
  ]);
  const storage = {
    get length() {
      return values.size;
    },
    key(index) {
      return [...values.keys()][index] ?? null;
    },
    removeItem(key) {
      values.delete(key);
    },
  };

  clearBrowserSensitiveStorage(storage);

  assert.deepEqual([...values.entries()], [["novelos.cloud.session", "session"]]);
});
