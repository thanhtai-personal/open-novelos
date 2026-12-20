import { Script } from 'node:vm';
import {
  REVIEW_WORKSPACE_HTML,
  REVIEW_WORKSPACE_RESOURCE_URI,
  buildReviewWorkspaceData,
  deriveReviewPresentation,
} from '@server/root/modules/author-mcp/author-mcp-review-workspace';

describe('Author MCP review workspace', () => {
  it('publishes an isolated fullscreen decision workspace', () => {
    expect(REVIEW_WORKSPACE_RESOURCE_URI).toBe(
      'ui://novelos/review-workspace-v3.html',
    );
    expect(REVIEW_WORKSPACE_HTML).toContain('workspace-layout-fullscreen');
    expect(REVIEW_WORKSPACE_HTML).toContain('get_review_workspace_data');
    expect(REVIEW_WORKSPACE_HTML).toContain('getPendingReview');
    expect(REVIEW_WORKSPACE_HTML).toContain(
      "ws.callTool('grant_review_approval_permission'",
    );
    expect(REVIEW_WORKSPACE_HTML).toContain('grant_author_action_permission');
    expect(REVIEW_WORKSPACE_HTML).toContain('approveReview');
    expect(REVIEW_WORKSPACE_HTML).toContain('rejectReview');
    expect(REVIEW_WORKSPACE_HTML).not.toContain('start_author_activity');
    expect(REVIEW_WORKSPACE_HTML).toContain('review-list-region');
    expect(REVIEW_WORKSPACE_HTML).toContain('review-focus-region');
    expect(REVIEW_WORKSPACE_HTML).toContain(
      '.workspace-layout-fullscreen { min-height:0; }',
    );
    expect(REVIEW_WORKSPACE_HTML).toContain('async function refreshQueue()');
    expect(REVIEW_WORKSPACE_HTML).toContain(
      "const evidenceReady = view.mode === 'evidence' && decisionPhase === 'idle';",
    );
    const script = REVIEW_WORKSPACE_HTML.match(
      /<script>([\s\S]*)<\/script>/,
    )?.[1];
    expect(script).toBeDefined();
    expect(() => new Script(script!)).not.toThrow();
  });

  it('uses two regions and an action-scoped confirmation dialog', () => {
    expect(REVIEW_WORKSPACE_HTML).toContain('class="review-regions"');
    expect(REVIEW_WORKSPACE_HTML).toContain('data-compact-region="list"');
    expect(REVIEW_WORKSPACE_HTML).toContain('data-compact-region="focus"');
    expect(REVIEW_WORKSPACE_HTML).not.toContain(
      'class="workspace-pane workspace-pane-right"',
    );
    expect(REVIEW_WORKSPACE_HTML).toContain('id="review-confirmation"');
    expect(REVIEW_WORKSPACE_HTML).toContain('role="dialog"');
    expect(REVIEW_WORKSPACE_HTML).toContain('ws.openDialog');
    expect(REVIEW_WORKSPACE_HTML).toContain('ws.closeDialog');
  });

  it('orders permission, fresh evidence, base check, mutation and queue refresh', () => {
    expect(REVIEW_WORKSPACE_HTML).toMatch(
      /grant_review_approval_permission[\s\S]*getPendingReview[\s\S]*baseChanged\(fresh\)[\s\S]*approveReview[\s\S]*refreshQueue/,
    );
    expect(REVIEW_WORKSPACE_HTML).toMatch(
      /grant_author_action_permission[\s\S]*getPendingReview[\s\S]*baseChanged\(fresh\)[\s\S]*rejectReview[\s\S]*refreshQueue/,
    );
  });

  it('locks duplicate decisions and exits stale or cancelled paths without success', () => {
    expect(REVIEW_WORKSPACE_HTML).toContain(
      "if (decisionPhase !== 'idle') return;",
    );
    expect(REVIEW_WORKSPACE_HTML).toContain(
      'if (baseChanged(fresh)) { await handleStaleBase(); return; }',
    );
    expect(REVIEW_WORKSPACE_HTML).toContain(
      "decisionPhase = 'idle'; renderLocalPresentation();",
    );
    const mutation = REVIEW_WORKSPACE_HTML.indexOf(
      "ws.callTool(kind === 'approve' ? 'approveReview' : 'rejectReview'",
    );
    const success = REVIEW_WORKSPACE_HTML.indexOf("decisionPhase = 'success'");
    expect(mutation).toBeGreaterThan(-1);
    expect(success).toBeGreaterThan(mutation);
  });

  it('keeps queue refresh list-only until the author selects a proposal', () => {
    const data = buildReviewWorkspaceData({
      pendingReviews: {
        reviews: [
          {
            reviewId: 'review-1',
            targetVersionId: 'proposal-1',
            reviewType: 'CHAPTER_REVISION',
            title: 'Chương 12',
          },
        ],
      },
      activities: [],
      grants: { permissions: [] },
    });

    expect(data.queue).toHaveLength(1);
    expect(data.selectedReviewId).toBeNull();
    expect(data.selectedSummary).toBeNull();
    expect(data.evidence).toBeNull();
    expect(data.selectionMissing).toBe(false);
    expect(data.presentation).toMatchObject({
      mode: 'queue',
      canApprove: false,
      canReject: false,
    });
  });

  it('loads only selected evidence and detects stale bases', () => {
    const data = buildReviewWorkspaceData({
      pendingReviews: {
        reviews: [
          {
            reviewId: 'review-1',
            targetVersionId: 'proposal-1',
            reviewType: 'CHAPTER_REVISION',
            title: 'Chương 12',
            expectedBaseVersionId: 'base-1',
            currentActiveVersionId: 'base-2',
            stale: false,
          },
        ],
      },
      selectedReviewId: 'review-1',
      selectedEvidence: {
        reviewId: 'review-1',
        expectedBaseVersionId: 'base-1',
        currentActiveVersionId: 'base-2',
        proposedContentMd: 'x'.repeat(9000),
      },
      activities: [],
      grants: { permissions: [] },
    });

    expect(data.selectedReviewId).toBe('review-1');
    expect(data.stale).toBe(true);
    expect(data.evidence).toMatchObject({
      reviewId: 'review-1',
      proposedExcerptTruncated: true,
    });
    expect(data.evidence?.proposedExcerpt.length).toBeLessThanOrEqual(6002);
    expect(data.evidence).not.toHaveProperty(
      'proposedContentMd',
      'x'.repeat(9000),
    );
    expect(data.presentation).toMatchObject({
      mode: 'stale',
      canApprove: false,
      canReject: false,
      conflictReason: 'BASE_CHANGED',
    });
  });

  it('marks a removed selection without inventing evidence', () => {
    const data = buildReviewWorkspaceData({
      pendingReviews: { reviews: [] },
      selectedReviewId: 'missing-review',
      selectedEvidence: undefined,
      activities: [],
    });
    expect(data.selectionMissing).toBe(true);
    expect(data.selectedSummary).toBeNull();
    expect(data.evidence).toBeNull();
  });

  describe('deriveReviewPresentation', () => {
    const summary = {
      reviewId: 'review-1',
      targetVersionId: 'proposal-1',
      reviewType: 'CHAPTER_REVISION',
      title: 'Chapter 12',
    };
    const evidence = {
      reviewId: 'review-1',
      expectedBaseVersionId: 'base-1',
      currentActiveVersionId: 'base-1',
      proposedExcerpt: 'Updated prose',
    };
    const base = {
      queue: [summary],
      selectedReviewId: 'review-1',
      selectedSummary: summary,
      evidence,
      expectedBaseVersionId: 'base-1',
      currentActiveVersionId: 'base-1',
      stale: false,
      selectionMissing: false,
    };

    it.each([
      [
        'R1 queue',
        {
          ...base,
          selectedReviewId: null,
          selectedSummary: null,
          evidence: null,
        },
        'queue',
        false,
        false,
      ],
      ['R2 fresh evidence', base, 'evidence', true, true],
      [
        'R3 confirm approve',
        { ...base, confirmationKind: 'approve' },
        'confirm-approve',
        false,
        false,
      ],
      [
        'R4 confirm reject',
        { ...base, confirmationKind: 'reject' },
        'confirm-reject',
        false,
        false,
      ],
      [
        'R5 stale conflict',
        {
          ...base,
          stale: true,
          currentActiveVersionId: 'base-2',
        },
        'stale',
        false,
        false,
      ],
      [
        'R6 decision running',
        { ...base, decisionPhase: 'running' },
        'running',
        false,
        false,
      ],
      [
        'R7 success',
        {
          ...base,
          selectedReviewId: null,
          selectedSummary: null,
          evidence: null,
          decisionPhase: 'success',
        },
        'success',
        false,
        false,
      ],
      [
        'R8 empty',
        {
          ...base,
          queue: [],
          selectedReviewId: null,
          selectedSummary: null,
          evidence: null,
        },
        'empty',
        false,
        false,
      ],
    ])(
      '%s maps to a safe decision state',
      (_name, input, mode, canApprove, canReject) => {
        expect(deriveReviewPresentation(input)).toMatchObject({
          mode,
          canApprove,
          canReject,
        });
      },
    );

    it('requires exact selected evidence before enabling decisions', () => {
      expect(
        deriveReviewPresentation({
          ...base,
          evidence: { ...evidence, reviewId: 'another-review' },
        }),
      ).toMatchObject({
        mode: 'queue',
        canApprove: false,
        canReject: false,
      });
    });

    it('reports a removed selection without inventing evidence', () => {
      expect(
        deriveReviewPresentation({
          ...base,
          selectedSummary: null,
          evidence: null,
          selectionMissing: true,
        }),
      ).toMatchObject({
        mode: 'stale',
        selectedSummary: null,
        canApprove: false,
        canReject: false,
        conflictReason: 'SELECTION_MISSING',
      });
    });
  });
});
