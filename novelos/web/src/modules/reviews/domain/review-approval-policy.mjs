export function outlineCanonCoverageMissing(detail) {
  if (detail?.reviewType !== "OUTLINE_PROPOSAL" || detail?.targetType !== "DOCUMENT") return false;
  const coverage = detail.proposed?.contentJson?.canonCoverage;
  if (!coverage || typeof coverage !== "object" || Array.isArray(coverage)) return true;
  if (coverage.coverageComplete !== true) return true;
  if (coverage.routingRequired !== false && (coverage.routingRead !== true
      || !Array.isArray(coverage.routingSources) || coverage.routingSources.length === 0)) return true;
  if (!Array.isArray(coverage.requiredOwnerIds)
      || !Array.isArray(coverage.retrievedOwnerIds) || !Array.isArray(coverage.missingOwnerIds)
      || !Array.isArray(coverage.ownerSnapshots) || coverage.missingOwnerIds.length > 0) return true;
  const retrieved = new Set(coverage.retrievedOwnerIds);
  const snapshotted = new Set(coverage.ownerSnapshots.map((snapshot) => snapshot?.ownerId));
  if (coverage.requiredOwnerIds.some((id) => !retrieved.has(id) || !snapshotted.has(id))) return true;
  const contentJson = detail.proposed.contentJson;
  const eventVerifications = [contentJson.majorEventVerification, ...(Array.isArray(contentJson.majorEventVerifications) ? contentJson.majorEventVerifications : [])];
  return eventVerifications.some((item) => {
    if (!item || typeof item !== "object" || item.verified !== true) return false;
    const ownerId = item.ownerId ?? item.ownerDocumentId ?? item.ownerEntityId;
    return typeof ownerId !== "string" || !coverage.requiredOwnerIds.includes(ownerId);
  });
}

export function reviewApprovalPreflightError(detail) {
  if (detail?.stale || detail?.status === "STALE") {
    return Object.assign(new Error("Proposal base version is stale"), {
      code: "STALE_PROPOSAL",
      status: 409,
    });
  }

  if (detail?.status !== "PENDING_REVIEW") {
    return Object.assign(new Error("Review status transition is invalid"), {
      code: "INVALID_STATUS_TRANSITION",
      status: 409,
    });
  }

  return null;
}

/** Excludes orphaned and unsupported targets from bulk approval;
 * actual author permissions and version freshness remain server-enforced.
 */
export function isReviewEligible(row) {
  if (!row || row.status !== "PENDING_REVIEW" || row.stale || row.approvalSupported === false) return false;
  if (row.targetType === "IDEA") return true;
  return (row.targetType === "DOCUMENT" || row.targetType === "ENTITY")
    && typeof row.targetVersionId === "string" && row.targetVersionId.length > 0;
}
