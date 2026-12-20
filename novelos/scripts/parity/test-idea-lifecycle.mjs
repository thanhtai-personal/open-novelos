import assert from "node:assert/strict";
import test from "node:test";
import { validateIdeaLifecycle } from "../../engine/lib/idea-runtime.mjs";

test("ADOPTED ideas must link to the owner that adopted them", () => {
  assert.throws(
    () => validateIdeaLifecycle({ status: "ADOPTED", ownerLinks: "" }),
    /Owner links/u,
  );
  assert.doesNotThrow(() =>
    validateIdeaLifecycle({
      status: "ADOPTED",
      ownerLinks: "canon/05-dan-y/010.md",
    }),
  );
});

test("non-adopted ideas do not require owner links", () => {
  assert.doesNotThrow(() =>
    validateIdeaLifecycle({ status: "CANDIDATE", ownerLinks: "" }),
  );
});
