import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./pages/OAuthConsentPage.tsx", import.meta.url),
  "utf8",
);

test("OAuth consent identifies the client, redirect destination, and requested scopes", () => {
  assert.match(source, /details\.client\.name/u);
  assert.match(source, /details\.client\.uri/u);
  assert.match(source, /details\.redirect_uri/u);
  assert.match(source, /details\.scope\s*\.split/u);
  assert.match(source, /Chỉ cho phép nếu bạn nhận ra ứng dụng/u);
});
