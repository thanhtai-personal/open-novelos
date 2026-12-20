import assert from "node:assert/strict";
import test from "node:test";
import { reviewApprovalPreflightError } from "./review-approval-policy.mjs";

test("blocks approval when the latest review detail is stale", () => {
  const error = reviewApprovalPreflightError({
    status: "PENDING_REVIEW",
    stale: true,
  });

  assert.equal(error?.code, "STALE_PROPOSAL");
  assert.equal(error?.status, 409);
});

test("blocks approval when the review is no longer pending", () => {
  const error = reviewApprovalPreflightError({
    status: "APPROVED",
    stale: false,
  });

  assert.equal(error?.code, "INVALID_STATUS_TRANSITION");
  assert.equal(error?.status, 409);
});

test("allows approval only for a fresh pending review", () => {
  assert.equal(reviewApprovalPreflightError({
    status: "PENDING_REVIEW",
    stale: false,
  }), null);
});

test("allows a pending outline review with missing canon evidence", () => {
  const error = reviewApprovalPreflightError({
    status: "PENDING_REVIEW",
    stale: false,
    reviewType: "OUTLINE_PROPOSAL",
    targetType: "DOCUMENT",
    proposed: { contentJson: { outlineUnits: [] } },
  });

  assert.equal(error, null);
});

test("allows an outline review with the required canon read evidence", () => {
  assert.equal(reviewApprovalPreflightError({
    status: "PENDING_REVIEW",
    stale: false,
    reviewType: "OUTLINE_PROPOSAL",
    targetType: "DOCUMENT",
    proposed: { contentJson: { canonCoverage: {
      routingRead: true,
      coverageComplete: true,
      routingSources: [{ id: "route-1" }],
      requiredOwnerIds: ["owner-1"],
      retrievedOwnerIds: ["owner-1"],
      missingOwnerIds: [],
      ownerSnapshots: [{ ownerId: "owner-1" }],
    } } },
  }), null);
});

test("keeps a pending outline review actionable when major-event evidence is incomplete", () => {
  const error = reviewApprovalPreflightError({
    status: "PENDING_REVIEW",
    stale: false,
    reviewType: "OUTLINE_PROPOSAL",
    targetType: "DOCUMENT",
    proposed: { contentJson: {
      canonCoverage: {
        routingRead: true,
        coverageComplete: true,
        routingSources: [],
        requiredOwnerIds: [],
        retrievedOwnerIds: [],
        missingOwnerIds: [],
        ownerSnapshots: [],
      },
      majorEventVerification: { verified: true },
    } },
  });

  assert.equal(error, null);
});

test("bulk eligibility skips stale, missing and unsupported review targets", async () => {
  const { isReviewEligible } = await import("./review-approval-policy.mjs");
  const valid = { status: "PENDING_REVIEW", stale: false, targetType: "DOCUMENT", targetVersionId: "version-id" };
  assert.equal(isReviewEligible(valid), true);
  assert.equal(isReviewEligible({ ...valid, approvalSupported: false }), false);
  assert.equal(isReviewEligible({ ...valid, targetVersionId: null }), false);
  assert.equal(isReviewEligible({ ...valid, targetType: "SKILL" }), false);
  assert.equal(isReviewEligible({ ...valid, stale: true }), false);
  assert.equal(isReviewEligible({ ...valid, status: "APPROVED" }), false);
  assert.equal(isReviewEligible({ ...valid, targetType: "IDEA", targetVersionId: null }), true);
});
