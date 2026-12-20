import assert from "node:assert/strict";
import test from "node:test";
import { isPublicationFormLoading } from "./publication-form-state.mjs";

test("disabled local snapshot query does not lock a form with supplied chapters", () => {
  assert.equal(
    isPublicationFormLoading({
      settingsPending: false,
      usesLocalSnapshot: false,
      localSnapshotPending: true,
    }),
    false,
  );
});

test("active local snapshot query keeps form loading until the snapshot resolves", () => {
  assert.equal(
    isPublicationFormLoading({
      settingsPending: false,
      usesLocalSnapshot: true,
      localSnapshotPending: true,
    }),
    true,
  );
});

test("settings query still blocks editing while initial public metadata loads", () => {
  assert.equal(
    isPublicationFormLoading({
      settingsPending: true,
      usesLocalSnapshot: false,
      localSnapshotPending: false,
    }),
    true,
  );
});
