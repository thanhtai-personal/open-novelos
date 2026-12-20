import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyRefreshFailure,
  refreshFailureEndsSession,
  shouldRefreshAccessToken,
  startOAuthAfterLocalSessionReset,
} from "./auth-session-policy.mjs";
import * as authSessionPolicy from "./auth-session-policy.mjs";

test("invalid refresh credentials end the browser session", () => {
  assert.equal(refreshFailureEndsSession(400), true);
  assert.equal(refreshFailureEndsSession(401), true);
});

test("temporary refresh failures keep the browser session retryable", () => {
  assert.equal(refreshFailureEndsSession(0), false);
  assert.equal(refreshFailureEndsSession(429), false);
  assert.equal(refreshFailureEndsSession(500), false);
  assert.equal(refreshFailureEndsSession(503), false);
});

test("a missing access cookie is restored from the longer-lived refresh session", () => {
  const nowSeconds = 1_800_000_000;
  assert.equal(shouldRefreshAccessToken(null, nowSeconds), true);
  assert.equal(shouldRefreshAccessToken(nowSeconds + 30, nowSeconds), true);
  assert.equal(shouldRefreshAccessToken(nowSeconds + 3_600, nowSeconds), false);
});

test("refresh failures only clear cookies for rejected refresh credentials", () => {
  assert.deepEqual(classifyRefreshFailure(400), {
    status: 401,
    code: "AUTH_SESSION_EXPIRED",
  });
  assert.deepEqual(classifyRefreshFailure(401), {
    status: 401,
    code: "AUTH_SESSION_EXPIRED",
  });
  for (const status of [0, 429, 500, 503]) {
    assert.deepEqual(classifyRefreshFailure(status), {
      status: 503,
      code: "AUTH_REFRESH_TEMPORARY_FAILURE",
    });
  }
});

test("a new PKCE flow starts only after stale local auth is reset", async () => {
  const events = [];
  let finishInitialization;
  const initializationGate = new Promise((resolve) => {
    finishInitialization = resolve;
  });

  const oauthStart = startOAuthAfterLocalSessionReset(
    async () => {
      events.push("auth-initialization:start");
      await initializationGate;
      events.push("auth-initialization:end");
    },
    async () => {
      events.push("local-session:reset");
    },
    async () => {
      events.push("pkce-flow:start");
      return "redirecting";
    },
  );

  await Promise.resolve();
  assert.deepEqual(events, ["auth-initialization:start"]);

  finishInitialization();
  assert.equal(await oauthStart, "redirecting");
  assert.deepEqual(events, [
    "auth-initialization:start",
    "auth-initialization:end",
    "local-session:reset",
    "pkce-flow:start",
  ]);
});

test("a sign-in link preserves a safe protected destination", () => {
  assert.equal(
    typeof authSessionPolicy.createSignInHref,
    "function",
    "the sign-in gate must carry its original destination to the landing page",
  );
  assert.equal(
    authSessionPolicy.createSignInHref("/projects/alpha?tab=outline#chapter-2"),
    "/?returnTo=%2Fprojects%2Falpha%3Ftab%3Doutline%23chapter-2#auth",
  );
});

test("OAuth only accepts an internal return destination from the landing URL", () => {
  assert.equal(typeof authSessionPolicy.getOAuthReturnTo, "function");
  assert.equal(
    authSessionPolicy.getOAuthReturnTo(
      "?returnTo=%2Fprojects%2Falpha%3Ftab%3Doutline%23chapter-2",
    ),
    "/projects/alpha?tab=outline#chapter-2",
  );
  assert.equal(authSessionPolicy.getOAuthReturnTo("?returnTo=https%3A%2F%2Fevil.example"), null);
  assert.equal(authSessionPolicy.getOAuthReturnTo("?returnTo=%2F%2Fevil.example"), null);
});
