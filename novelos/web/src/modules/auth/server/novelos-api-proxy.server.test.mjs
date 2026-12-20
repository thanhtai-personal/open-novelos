import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./novelos-api-proxy.server.ts", import.meta.url),
  "utf8",
);

test("does not forward compression metadata for the decoded upstream stream", () => {
  assert.match(source, /const HOP_BY_HOP_HEADER_NAMES = \[/u);
  assert.match(source, /const BODY_REPRESENTATION_HEADER_NAMES = \[/u);
  assert.match(source, /const INTERNAL_AUTH_CONTROL_HEADER_NAMES = \[/u);
  assert.match(source, /const REQUEST_HEADERS_NOT_FORWARDED = new Set\(\[/u);
  assert.match(source, /const RESPONSE_HEADERS_NOT_FORWARDED = new Set\(\[/u);
  assert.match(source, /\.\.\.BODY_REPRESENTATION_HEADER_NAMES/u);
  assert.match(
    source,
    /return new Response\(upstream\.body, \{[\s\S]*?headers: outgoingHeaders,/u,
  );
});
