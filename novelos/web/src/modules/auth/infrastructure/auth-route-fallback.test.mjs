import assert from "node:assert/strict";
import test from "node:test";
import { requestWithNotFoundFallback } from "./auth-route-fallback.mjs";

test(
  "retries the legacy auth route when the Studio route is not deployed",
  async () => {
    const requestedPaths = [];
    const result = await requestWithNotFoundFallback(
      async (path) => {
        requestedPaths.push(path);
        if (path === "/auth/studio/me") throw { status: 404 };
        return { role: "editor" };
      },
      "/auth/studio/me",
      "/auth/me",
    );

    assert.deepEqual(requestedPaths, ["/auth/studio/me", "/auth/me"]);
    assert.deepEqual(result, { role: "editor" });
  },
);

test("does not bypass an authorization rejection from the Studio route", async () => {
  const requestedPaths = [];
  const forbidden = { status: 403 };

  await assert.rejects(
    requestWithNotFoundFallback(
      async (path) => {
        requestedPaths.push(path);
        throw forbidden;
      },
      "/auth/studio/me",
      "/auth/me",
    ),
    (error) => error === forbidden,
  );

  assert.deepEqual(requestedPaths, ["/auth/studio/me"]);
});

test(
  "uses the Studio route without touching the legacy route after backend rollout",
  async () => {
    const requestedPaths = [];
    const result = await requestWithNotFoundFallback(
      async (path) => {
        requestedPaths.push(path);
        return { role: "admin" };
      },
      "/auth/studio/me",
      "/auth/me",
    );

    assert.deepEqual(requestedPaths, ["/auth/studio/me"]);
    assert.deepEqual(result, { role: "admin" });
  },
);
