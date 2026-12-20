import { Script } from 'node:vm';
import {
  CHAPTER_WORKSPACE_HTML,
  CHAPTER_WORKSPACE_RESOURCE_URI,
  buildChapterProposalContentPage,
  buildChapterRevisionLaunch,
  buildChapterWorkspaceData,
  deriveChapterPresentation,
} from '@server/root/modules/author-mcp/author-mcp-chapter-workspace';

describe('NovelOS chapter workspace', () => {
  it('publishes an isolated fullscreen two-region reader and AI launcher', () => {
    expect(CHAPTER_WORKSPACE_RESOURCE_URI).toBe(
      'ui://novelos/chapter-workspace-v3.html',
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain('workspace-layout-fullscreen');
    expect(CHAPTER_WORKSPACE_HTML).toContain(
      '.workspace-layout-fullscreen { min-height:0; }',
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain('.chapter-app { min-height:0;');
    expect(CHAPTER_WORKSPACE_HTML).toContain(
      '.chapter-regions { display:grid;',
    );
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('min-height:100vh');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain(
      'min-height:calc(100vh - 106px)',
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain('get_chapter_workspace_data');
    expect(CHAPTER_WORKSPACE_HTML).toContain('get_chapter_content_page');
    expect(CHAPTER_WORKSPACE_HTML).toContain('start_author_activity');
    expect(CHAPTER_WORKSPACE_HTML).toContain('createRevision');
    expect(CHAPTER_WORKSPACE_HTML).toContain('baseVersionId');
    expect(CHAPTER_WORKSPACE_HTML).toContain('baseOwnerRevision');
    expect(CHAPTER_WORKSPACE_HTML).toContain('class="chapter-prose"');
    expect(CHAPTER_WORKSPACE_HTML).toContain('data-compact-view="list"');
    expect(CHAPTER_WORKSPACE_HTML).toContain('data-compact-region="list"');
    expect(CHAPTER_WORKSPACE_HTML).toContain('data-compact-region="focus"');
    expect(CHAPTER_WORKSPACE_HTML).toContain('id="chapter-back"');
    expect(CHAPTER_WORKSPACE_HTML).toContain(
      "ws.setCompactView(content, 'focus')",
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain(
      "ws.setCompactView(content, 'list')",
    );
    expect(CHAPTER_WORKSPACE_HTML).not.toContain(
      'class="workspace-pane workspace-pane-right"',
    );
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('id="chapter-approve"');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('id="chapter-reject"');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('id="chapter-decision"');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('approveReview');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('rejectReview');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain(
      'grant_review_approval_permission',
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain('Có bản mới chờ duyệt');
    expect(CHAPTER_WORKSPACE_HTML).toContain('Xem bản chờ duyệt');
    expect(CHAPTER_WORKSPACE_HTML).toContain('show_review_workspace');
    expect(CHAPTER_WORKSPACE_HTML).toContain('selectedReviewId');
    expect(CHAPTER_WORKSPACE_HTML).toContain("source: 'CURRENT'");
    expect(CHAPTER_WORKSPACE_HTML).not.toContain(
      "review.reviewId ? 'PROPOSED' : 'CURRENT'",
    );
    expect(
      CHAPTER_WORKSPACE_HTML.match(/get_chapter_content_page/g),
    ).toHaveLength(1);
    const followUpCheck = CHAPTER_WORKSPACE_HTML.indexOf(
      "typeof host.sendFollowUpMessage !== 'function'",
    );
    const activityStart = CHAPTER_WORKSPACE_HTML.indexOf(
      "ws.callTool('start_author_activity'",
    );
    expect(followUpCheck).toBeGreaterThan(-1);
    expect(activityStart).toBeGreaterThan(followUpCheck);
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('<textarea');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('contenteditable');
    const script = CHAPTER_WORKSPACE_HTML.match(
      /<script>([\s\S]*)<\/script>/,
    )?.[1];
    expect(() => new Script(script!)).not.toThrow();
  });

  it('uses Vietnamese copy for the writing controls', () => {
    expect(CHAPTER_WORKSPACE_HTML).toContain('class="chapter-action"');
    expect(CHAPTER_WORKSPACE_HTML).toContain(
      'NovelOS gửi đúng chương, nhánh và phiên bản nền hiện tại; nội dung không được sửa trực tiếp trong bảng điều khiển này.',
    );
    expect(CHAPTER_WORKSPACE_HTML).toContain('AI viết lại / sửa chương');
    expect(CHAPTER_WORKSPACE_HTML).toContain('Có bản mới chờ duyệt');
    expect(CHAPTER_WORKSPACE_HTML).toContain('Xem bản chờ duyệt');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('Phê duyệt bản mới');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('Từ chối bản mới');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('WRITING CONTROL');
    expect(CHAPTER_WORKSPACE_HTML).not.toContain('Yêu cầu revise');
  });

  it('preserves paging and marks a removed selected chapter', () => {
    const result = buildChapterWorkspaceData({
      chapters: {
        items: [
          { id: 'chapter-2', chapterNumber: 2, versionKind: 'WORKING' },
          { id: 'chapter-1', versionKind: 'APPROVED' },
        ],
        page: 2,
        pageSize: 20,
        total: 41,
      },
      progress: { nextSuggestedChapterNumber: 3 },
      selectedChapter: null,
      pendingReviews: { reviews: [] },
      activities: [],
      selectedChapterId: 'removed',
    });
    expect(result.page).toEqual({ page: 2, pageSize: 20, total: 41 });
    expect(result.selectionMissing).toBe(true);
    expect(result.items.map((item) => item.branchLabel)).toEqual([
      'Đang viết',
      'Đã duyệt',
    ]);
  });

  it('keeps registry load metadata-only until a chapter is selected', () => {
    const result = buildChapterWorkspaceData({
      chapters: {
        items: [{ id: 'chapter-2', chapterNumber: 2, status: 'APPROVED' }],
      },
      progress: {
        chapterization: { level: 'CURRENT', status: 'CHAPTERIZED' },
      },
      pendingReviews: { reviews: [] },
      activities: [],
    });

    expect(result.selectedChapter).toBeNull();
    expect(result.presentation).toMatchObject({
      mode: 'registry',
      selectedChapter: null,
      primaryAction: { id: 'open_current', targetId: 'chapter-2' },
    });
  });

  it('attaches only the pending chapter review for the selected chapter', () => {
    const result = buildChapterWorkspaceData({
      chapters: {
        items: [
          { id: 'chapter-2', chapterNumber: 2, versionKind: 'WORKING' },
          { id: 'chapter-1', versionKind: 'APPROVED' },
        ],
      },
      progress: {},
      selectedChapter: {
        id: 'chapter-2',
        baseVersionId: 'version-2',
        baseOwnerRevision: 4,
      },
      pendingReviews: {
        reviews: [
          {
            reviewId: 'review-outline',
            targetId: 'chapter-2',
            reviewType: 'OUTLINE_PROPOSAL',
          },
          {
            reviewId: 'review-other-chapter',
            targetId: 'chapter-1',
            reviewType: 'CHAPTER_REVISION',
          },
          {
            reviewId: 'review-selected-chapter',
            targetId: 'chapter-2',
            targetVersionId: 'proposal-version-2',
            reviewType: 'CHAPTER_REVISION',
            stale: false,
          },
        ],
      },
      activities: [],
      selectedChapterId: 'chapter-2',
    });

    expect(result.pendingReview).toEqual(
      expect.objectContaining({
        reviewId: 'review-selected-chapter',
        targetVersionId: 'proposal-version-2',
      }),
    );
    expect(result.selectedChapter).toEqual(
      expect.objectContaining({ chapterNumber: 2, baseVersionId: 'version-2' }),
    );
    expect(result.presentation).toMatchObject({
      mode: 'pending-review',
      pendingReviewId: 'review-selected-chapter',
      primaryAction: { id: 'open_review' },
      canLaunchCreativeAction: false,
    });
  });

  it('pages proposed chapter content and rejects mismatched review evidence', () => {
    expect(
      buildChapterProposalContentPage({
        evidence: {
          reviewId: 'review-2',
          targetId: 'chapter-2',
          targetVersionId: 'proposal-version-2',
          expectedBaseVersionId: 'version-2',
          proposedContentMd: '123456789',
        },
        chapterId: 'chapter-2',
        reviewId: 'review-2',
        contentOffset: 3,
        maxChars: 4,
      }),
    ).toEqual({
      source: 'PROPOSED',
      reviewId: 'review-2',
      targetVersionId: 'proposal-version-2',
      baseVersionId: 'version-2',
      contentMd: '4567',
      contentOffset: 3,
      contentTotalChars: 9,
      nextContentOffset: 7,
    });

    expect(() =>
      buildChapterProposalContentPage({
        evidence: {
          reviewId: 'review-other',
          targetId: 'chapter-2',
          proposedContentMd: 'Nội dung',
        },
        chapterId: 'chapter-2',
        reviewId: 'review-2',
        contentOffset: 0,
      }),
    ).toThrow('CHAPTER_REVIEW_MISMATCH');
  });

  it('requires exact owner/version facts in an AI revision launch', () => {
    expect(
      buildChapterRevisionLaunch({
        id: 'chapter-7',
        branch: 'CURRENT',
        baseVersionId: 'version-7',
        baseOwnerRevision: 12,
      }),
    ).toEqual({
      chapterId: 'chapter-7',
      branch: 'CURRENT',
      baseVersionId: 'version-7',
      baseOwnerRevision: 12,
    });
    expect(() => buildChapterRevisionLaunch({ id: 'chapter-7' })).toThrow(
      'CHAPTER_BASE_REQUIRED',
    );
  });

  describe('deriveChapterPresentation', () => {
    const currentChapter = {
      id: 'chapter-7',
      chapterNumber: 7,
      title: 'Cửa thành',
      versionKind: 'WORKING',
      baseVersionId: 'version-7',
      baseOwnerRevision: 12,
    };
    const chapterized = {
      chapterization: { level: 'CURRENT', status: 'CHAPTERIZED' },
    };
    const base = {
      items: [currentChapter],
      progress: chapterized,
      selectedChapter: currentChapter,
      selectionMissing: false,
      selectionRequested: false,
      pendingReview: null,
      activities: [],
    };

    it.each([
      ['C1 registry', base, 'registry', 'open_current', false, null],
      [
        'C2 exact/current chapter',
        { ...base, selectionRequested: true },
        'chapter',
        'revise_chapter',
        true,
        null,
      ],
      [
        'C3 suggested next chapter',
        {
          ...base,
          items: [{ ...currentChapter, versionKind: 'APPROVED' }],
          selectedChapter: { ...currentChapter, versionKind: 'APPROVED' },
          progress: { ...chapterized, nextSuggestedChapterNumber: 8 },
        },
        'next',
        'prepare_next',
        true,
        null,
      ],
      [
        'C4 running revision',
        {
          ...base,
          selectionRequested: true,
          activities: [
            {
              id: 'activity-7',
              kind: 'CHAPTER_REVISION',
              status: 'RUNNING',
              targetId: 'chapter-7',
            },
          ],
        },
        'activity',
        'open_activity',
        false,
        null,
      ],
      [
        'C5 pending revision',
        {
          ...base,
          selectionRequested: true,
          pendingReview: {
            reviewId: 'review-chapter-7',
            reviewType: 'CHAPTER_REVISION',
            stale: false,
          },
        },
        'pending-review',
        'open_review',
        false,
        'review-chapter-7',
      ],
      [
        'C6 missing base',
        {
          ...base,
          selectionRequested: true,
          selectedChapter: { id: 'chapter-7', chapterNumber: 7 },
        },
        'stale',
        'refresh',
        false,
        null,
      ],
      [
        'C7 unchapterized',
        {
          ...base,
          items: [{ ...currentChapter, versionKind: 'APPROVED' }],
          selectedChapter: { ...currentChapter, versionKind: 'APPROVED' },
          progress: {
            chapterization: { level: 'LV0', status: 'UNCHAPTERIZED' },
            nextSuggestedChapterNumber: null,
          },
        },
        'unchapterized',
        'open_outline',
        false,
        null,
      ],
    ])(
      '%s maps to a safe author-facing state',
      (_name, input, mode, actionId, canLaunch, pendingReviewId) => {
        const result = deriveChapterPresentation(input);
        expect(result).toMatchObject({
          mode,
          canLaunchCreativeAction: canLaunch,
          pendingReviewId,
        });
        expect(result.primaryAction?.id ?? null).toBe(actionId);
      },
    );
  });
});
