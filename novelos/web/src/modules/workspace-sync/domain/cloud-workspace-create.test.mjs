import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCloudWorkspaceCreateInput,
  validateCloudWorkspaceSlug,
} from "./cloud-workspace-create.mjs";

test("builds a Cloud-only project without a Local workspace identity", () => {
  assert.deepEqual(
    buildCloudWorkspaceCreateInput({
      name: "  Demo Story  ",
      slug: "  demo-story  ",
    }),
    {
      name: "Demo Story",
      slug: "demo-story",
    },
  );
});

test("adds the Local workspace identity only for create-and-connect", () => {
  assert.deepEqual(
    buildCloudWorkspaceCreateInput({
      name: "",
      slug: "demo-local",
      localWorkspaceId: "71fb59f7-a7ee-50d9-915e-10afd273d28e",
      localWorkspaceName: "Demo Story",
    }),
    {
      name: "Demo Story",
      slug: "demo-local",
      syncId: "71fb59f7-a7ee-50d9-915e-10afd273d28e",
    },
  );
});

test("uses a visible fallback name for Cloud-only creation", () => {
  assert.deepEqual(
    buildCloudWorkspaceCreateInput({ name: " ", slug: "cloud-draft" }),
    { name: "Cloud Workspace", slug: "cloud-draft" },
  );
});

test("normalizes a human-entered slug before creating Cloud after Local", () => {
  assert.deepEqual(
    buildCloudWorkspaceCreateInput({
      name: "Demo Story",
      slug: "  Demo Story  ",
      localWorkspaceId: "71fb59f7-a7ee-50d9-915e-10afd273d28e",
    }),
    {
      name: "Demo Story",
      slug: "demo-story",
      syncId: "71fb59f7-a7ee-50d9-915e-10afd273d28e",
    },
  );
});

test("a legacy Local identity that is not a UUID can still create and link a Cloud project", () => {
  assert.deepEqual(
    buildCloudWorkspaceCreateInput({
      name: "A local story",
      slug: "a-local-story",
      localWorkspaceId: "legacy-local-1",
    }),
    { name: "A local story", slug: "a-local-story" },
  );
});

test("rejects a normalized slug already used by the current author's Cloud projects", () => {
  assert.deepEqual(
    validateCloudWorkspaceSlug("  Demo Story  ", [
      "demo-story",
      "another-story",
    ]),
    { normalizedSlug: "demo-story", valid: false, reason: "TAKEN" },
  );
});

test("accepts a non-empty normalized slug not present in the current author's projects", () => {
  assert.deepEqual(
    validateCloudWorkspaceSlug("  Truyện Mới  ", ["demo-story"]),
    { normalizedSlug: "truyen-moi", valid: true, reason: null },
  );
});

test("rejects input that normalizes to an empty slug", () => {
  assert.deepEqual(validateCloudWorkspaceSlug("---", []), {
    normalizedSlug: "",
    valid: false,
    reason: "INVALID",
  });
});
