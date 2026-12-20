import assert from "node:assert/strict";
import test from "node:test";
import { buildContentSecurityPolicy } from "./content-security-policy.mjs";

test("CSP permits configured API/Supabase origins and the explicit Analytics exception", () => {
  const policy = buildContentSecurityPolicy({
    apiBaseUrl: "https://api.example.test/api/v1",
    supabaseUrl: "https://project.supabase.co",
  });

  assert.match(policy, /connect-src 'self'[^;]*https:\/\/api\.example\.test/);
  assert.match(policy, /connect-src 'self'[^;]*https:\/\/project\.supabase\.co/);
  assert.match(policy, /img-src 'self' data:[^;]*https:\/\/project\.supabase\.co/);
  // blob: in img-src — Phaser's loader decodes XHR-fetched images through
  // a blob: object URL; without it the office sprite atlas fails to load.
  assert.match(policy, /img-src 'self' data: blob:/u);
  // Donate QR (VietQR) must be allowed in img-src or the QR is blank.
  assert.match(policy, /img-src[^;]*https:\/\/img\.vietqr\.io/u);
  assert.match(policy, /https:\/\/www\.google-analytics\.com/);
  assert.match(policy, /script-src 'self' https:\/\/www\.googletagmanager\.com/);
  assert.match(policy, /(?:^|; )frame-src 'none'(?:;|$)/u);
  assert.doesNotMatch(policy, /https:\/\/(?:www\.)?chatgpt\.com|chat\.openai\.com/u);
  const connectDirective = policy
    .split("; ")
    .find((directive) => directive.startsWith("connect-src"));
  assert.ok(connectDirective);
  assert.doesNotMatch(connectDirective, /(?:^|\s)https:(?:\s|$)/u);
  const mediaDirective = policy
    .split("; ")
    .find((directive) => directive.startsWith("media-src"));
  assert.equal(mediaDirective, "media-src 'self' blob: https:");
});

test("CSP ignores malformed origins and adds HSTS-compatible upgrade only in production", () => {
  const development = buildContentSecurityPolicy({
    apiBaseUrl: "not-a-url",
    supabaseUrl: "javascript:alert(1)",
  });
  const production = buildContentSecurityPolicy({ production: true });

  assert.doesNotMatch(development, /not-a-url|javascript:/u);
  assert.doesNotMatch(development, /upgrade-insecure-requests/u);
  assert.match(production, /upgrade-insecure-requests/u);
});

test("CSP permits the Material Symbols stylesheet and its font files", () => {
  const policy = buildContentSecurityPolicy();

  assert.match(
    policy,
    /(?:^|; )style-src 'self' 'unsafe-inline' https:\/\/fonts\.googleapis\.com(?:;|$)/u,
  );
  assert.match(
    policy,
    /(?:^|; )font-src 'self' data: https:\/\/fonts\.gstatic\.com(?:;|$)/u,
  );
});
