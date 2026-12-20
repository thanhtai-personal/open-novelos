import assert from "node:assert/strict";
import test from "node:test";
import {
  readSupportChatHistory,
  supportChatStorageKey,
  writeSupportChatHistory,
} from "./chat-history.mjs";

function createSessionStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
    key(index) { return [...values.keys()][index] ?? null; },
    get length() { return values.size; },
  };
}

test("chat history survives reload and remains isolated by project and provider", () => {
  const sessionStorage = createSessionStorage();
  const messages = [
    { role: "user", text: "Brainstorm this scene" },
    { role: "assistant", text: "Start with the reveal." },
  ];

  assert.equal(writeSupportChatHistory(sessionStorage, "project/one", "openai", messages), true);
  assert.deepEqual(readSupportChatHistory(sessionStorage, "project/one", "openai"), messages);
  assert.deepEqual(readSupportChatHistory(sessionStorage, "project/one", "anthropic"), []);
  assert.deepEqual(readSupportChatHistory(sessionStorage, "project/two", "openai"), []);
  assert.match(supportChatStorageKey("project/one", "openai"), /project%2Fone/u);
});

test("chat history ignores malformed rows and storage failures safely", () => {
  const sessionStorage = createSessionStorage();
  const key = supportChatStorageKey("project", "openai");
  sessionStorage.setItem(key, JSON.stringify([
    { role: "user", text: "Keep this" },
    { role: "system", text: "Ignore this" },
    { role: "assistant", text: 123 },
  ]));
  assert.deepEqual(readSupportChatHistory(sessionStorage, "project", "openai"), [
    { role: "user", text: "Keep this" },
  ]);
  assert.deepEqual(readSupportChatHistory({ getItem() { throw new Error("blocked"); } }, "project", "openai"), []);
});
