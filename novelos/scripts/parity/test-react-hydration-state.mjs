import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const novelOsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const webRoot = path.join(novelOsRoot, "web");
const webSource = path.join(webRoot, "src");
const webRequire = createRequire(path.join(webRoot, "package.json"));
const React = webRequire("react");
const { renderToString } = webRequire("react-dom/server");
const jiti = createJiti(import.meta.url, { alias: { "@": webSource } });

test("workspace account provider has the same initial server and browser render", async () => {
  const { StudioAccountContext, useStudioAccountContext } = await jiti.import(
    "@/modules/auth/presentation/context/StudioAccountContext.tsx",
  );
  const account = {
    user: { id: "author-1", email: "author@example.com", role: "editor" },
    hasSession: true,
    signingOut: false,
    signOut: async () => {},
  };

  function AccountState() {
    const account = useStudioAccountContext();
    return React.createElement("span", null, account.hasSession ? "signed-in" : "signed-out");
  }

  const tree = React.createElement(
    StudioAccountContext.Provider,
    { value: account },
    React.createElement(AccountState),
  );
  delete globalThis.window;
  const serverHtml = renderToString(tree);
  globalThis.window = {};
  const browserFirstRenderHtml = renderToString(tree);
  delete globalThis.window;

  assert.equal(browserFirstRenderHtml, serverHtml);
});

test("studio UI store starts from an SSR-safe value even when sidebar storage exists", async () => {
  const { StudioUiStore } = await jiti.import(
    path.join(webSource, "modules/studio/state/studio-ui.store.ts"),
  );

  delete globalThis.window;
  const serverCollapsed = new StudioUiStore("project-1").sidebarCollapsed;
  globalThis.window = {
    localStorage: {
      getItem(key) {
        return key === "novelos:sidebar-collapsed:v2" ? "1" : null;
      },
      setItem() {},
    },
  };
  const browserStore = new StudioUiStore("project-1");
  const browserFirstRenderCollapsed = browserStore.sidebarCollapsed;

  browserStore.restorePersistedState();
  delete globalThis.window;

  assert.equal(browserFirstRenderCollapsed, serverCollapsed);
  assert.equal(browserStore.sidebarCollapsed, true);
});
