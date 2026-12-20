import assert from "node:assert/strict";
import test from "node:test";
import { isStaleProposalError } from "./cloud-api-error-policy.mjs";

test("recognizes the API code when its message is human-readable", () => {
  assert.equal(isStaleProposalError(Object.assign(new Error("Proposal base version is stale"), {
    code: "STALE_PROPOSAL",
    status: 409,
  })), true);
});

test("does not treat unrelated conflicts as stale proposals", () => {
  assert.equal(isStaleProposalError(Object.assign(new Error("Version does not match"), {
    code: "VERSION_CONFLICT",
    status: 409,
  })), false);
});
