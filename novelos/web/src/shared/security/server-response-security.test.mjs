import assert from "node:assert/strict";
import test from "node:test";
import {
  addNonceToContentSecurityPolicy,
  addNonceToInlineScripts,
  addCspNonceMeta,
} from "./server-response-security.mjs";

test("adds a nonce source to script-src without weakening inline policy", () => {
  const policy = "default-src 'self'; script-src 'self' https://www.googletagmanager.com";

  const secured = addNonceToContentSecurityPolicy(policy, "123");

  assert.match(secured, /script-src 'nonce-123' 'self'/u);
  assert.doesNotMatch(secured, /unsafe-inline/u);
});

test("adds nonce to inline scripts but leaves external scripts unchanged", () => {
  const html =
    '<script>window.bootstrap = true</script><script src="/assets/app.js"></script>';

  const secured = addNonceToInlineScripts(html, "abc123");

  assert.match(secured, /<script nonce="abc123">window\.bootstrap/u);
  assert.match(secured, /<script src="\/assets\/app\.js">/u);
});

test("exposes the nonce to TanStack client hydration", () => {
  const html = "<html><head><title>NovelOS</title></head><body></body></html>";

  const secured = addCspNonceMeta(html, "abc123");

  assert.match(secured, /<meta property="csp-nonce" content="abc123">/u);
});
