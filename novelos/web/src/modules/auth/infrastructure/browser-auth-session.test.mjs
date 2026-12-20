import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("./browser-auth-session.ts", import.meta.url), "utf8");
const crossTabStub = `data:text/javascript;base64,${Buffer.from(
  "export const publishAuthEvent = () => {}; export const subscribeAuthEvents = () => () => {};",
).toString("base64")}`;
const compiled = ts.transpileModule(source.replace(
  'from "@/modules/auth/infrastructure/auth-cross-tab"',
  `from "${crossTabStub}"`,
), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { clearBrowserAuthSession, getBrowserAuthSnapshot, refreshBrowserAuthSession } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);

test("a session response that finishes after logout cannot restore the old account", async () => {
  const originalFetch = globalThis.fetch;
  let finishRequest;
  globalThis.fetch = () => new Promise((resolve) => { finishRequest = resolve; });
  try {
    const pending = refreshBrowserAuthSession();
    clearBrowserAuthSession();
    finishRequest(Response.json({ authenticated: true, userId: "old-user" }));
    await pending;
    assert.equal(getBrowserAuthSnapshot().status, "anonymous");
    assert.equal(getBrowserAuthSnapshot().session, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
