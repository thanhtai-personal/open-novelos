// Test-only stubs for the Cloud projection util's server value-imports.
// The derivation under test (projectTimelineProjectionNodes /
// latestProjectionNodesBeforeChapter) never calls these functions — they
// belong to the writer/convergence paths, not the derivation. Each stub
// throws if ever called, so a derivation that depended on them would fail
// loudly instead of passing on a fake. Used only by
// scripts/parity/test-character-projection-graph-contract.mjs.
function stubbed(name) {
  return () => {
    throw new Error(`server-projection-stubs: ${name} must never be called by the projection derivation`);
  };
}

export const normalizeChapterWorldDelta = stubbed('normalizeChapterWorldDelta');
export const chapterNumber = stubbed('chapterNumber');
export const isCurrentApprovedChapterManuscript = stubbed('isCurrentApprovedChapterManuscript');
export const isCurrentSettledChapterManuscript = stubbed('isCurrentSettledChapterManuscript');
export const storyError = stubbed('storyError');
