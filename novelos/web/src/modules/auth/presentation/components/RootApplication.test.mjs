import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./RootApplication.tsx", import.meta.url),
  "utf8",
);

test("root shell reloads once when Vite reports a stale dynamic import", () => {
  assert.match(source, /vite:preloadError/u);
  assert.match(source, /event\.preventDefault\(\)/u);
  assert.match(source, /window\.location\.reload\(\)/u);
  assert.match(source, /window\.sessionStorage/u);
  assert.match(source, /recoveryWindowMs = 10000/u);
});

test("preload recovery handler is installed before application scripts", () => {
  const recoveryScriptIndex = source.indexOf(
    "dangerouslySetInnerHTML={{ __html: VITE_PRELOAD_RECOVERY_SCRIPT }}",
  );
  const scriptsIndex = source.indexOf("<Scripts />");

  assert.notEqual(recoveryScriptIndex, -1);
  assert.notEqual(scriptsIndex, -1);
  assert.ok(
    recoveryScriptIndex < scriptsIndex,
    "the preload recovery handler must be available before route chunks load",
  );
});
