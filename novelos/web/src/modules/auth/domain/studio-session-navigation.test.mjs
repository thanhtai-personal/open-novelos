import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function source(relativePath) {
  return readFile(new URL(relativePath, import.meta.url), "utf8");
}

test("Studio authorization is owned by one root MobX store", async () => {
  const [root, rootApplication, store, syncQueries] = await Promise.all([
    source("../../../routes/__root.tsx"),
    source("../presentation/components/RootApplication.tsx"),
    source("../state/studio-session.store.ts"),
    source("../../workspace-sync/queries/workspace-sync.queries.ts"),
  ]);

  assert.match(root, /RootApplication/);
  assert.match(rootApplication, /<StudioSessionStoreProvider>/);
  assert.match(store, /makeAutoObservable/);
  assert.match(store, /beginAuthorization\(session/);
  assert.doesNotMatch(store, /authService|getCurrentUser|fetch\(/);
  assert.doesNotMatch(syncQueries, /getCurrentUser|workspaceAccountQuery/);
});

test("session revalidation preserves an already authenticated screen", async () => {
  const store = await source("../state/studio-session.store.ts");

  assert.match(
    store,
    /if \(this\.state\.status !== "authorized" && this\.state\.status !== "denied"\)\s+(?:\{\s*)?this\.state = \{ status: "checking" \};/,
  );
});

test("the root application does not mount the AI assistant on public story pages", async () => {
  const rootApplication = await source(
    "../presentation/components/RootApplication.tsx",
  );

  assert.match(rootApplication, /shouldShowHelpAssistant/);
  assert.match(
    rootApplication,
    /assistantReady && shouldShowHelpAssistant\(pathname\)/u,
  );
});

test("protected Studio navigation keeps the SPA and global store alive", async () => {
  const [workspaceShell, projectNavigation, studioController] =
    await Promise.all([
      source("../../studio/presentation/components/WorkspaceShell.tsx"),
      source("../../studio/presentation/components/shell/StudioNavigation.tsx"),
      source("../../studio/presentation/hooks/useStudioController.ts"),
    ]);

  assert.match(workspaceShell, /<AppLink/);
  assert.match(projectNavigation, /<AppLink/);
  assert.match(studioController, /useNavigate/);
  assert.doesNotMatch(
    `${workspaceShell}\n${projectNavigation}\n${studioController}`,
    /window\.location\.(?:assign|replace)/,
  );
});
