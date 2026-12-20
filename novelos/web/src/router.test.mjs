import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./router.tsx", import.meta.url), "utf8");

test("returning to a browser tab does not refetch every active workspace query", () => {
  assert.match(source, /refetchOnWindowFocus:\s*false/u);
});
