import {
  buildAuthorHomeData,
  deriveAuthorHomeActions,
  deriveAuthorHomePresentation,
} from '@server/root/modules/author-mcp/author-mcp-home.model';

const base = {
  activities: [],
  pendingReviewCount: 0,
  activeOutline: null,
  outlineReadyForChapterMap: false,
  currentChapter: null,
  chapterizationStatus: 'UNCHAPTERIZED',
  nextSuggestedChapterNumber: null,
} as const;

describe('deriveAuthorHomeActions', () => {
  it.each([
    {
      name: 'running work',
      input: {
        ...base,
        activities: [
          {
            id: 'run-1',
            status: 'RUNNING' as const,
            title: 'Revise chapter 12',
            targetId: 'chapter-12',
          },
        ],
      },
      id: 'resume_activity',
      workspace: 'chapters',
    },
    {
      name: 'interrupted work',
      input: {
        ...base,
        activities: [
          {
            id: 'run-1',
            kind: 'OUTLINE' as const,
            status: 'INTERRUPTED' as const,
            title: 'Refine outline',
            targetId: 'outline-1',
          },
        ],
      },
      id: 'retry_activity',
      workspace: 'outline',
    },
    {
      name: 'pending review',
      input: { ...base, pendingReviewCount: 2 },
      id: 'review_pending',
      workspace: 'review',
    },
    {
      name: 'missing outline',
      input: base,
      id: 'start_outline',
      workspace: 'outline',
    },
    {
      name: 'outline gap',
      input: {
        ...base,
        activeOutline: { id: 'outline-1', title: 'Arc 1' },
      },
      id: 'continue_outline',
      workspace: 'outline',
    },
    {
      name: 'current chapter',
      input: {
        ...base,
        activeOutline: { id: 'outline-1', title: 'Arc 1' },
        outlineReadyForChapterMap: true,
        currentChapter: { id: 'chapter-8', title: 'Chapter 8' },
        chapterizationStatus: 'CHAPTERIZED',
      },
      id: 'continue_chapter',
      workspace: 'chapters',
    },
    {
      name: 'caught up',
      input: {
        ...base,
        activeOutline: { id: 'outline-1', title: 'Arc 1' },
        outlineReadyForChapterMap: true,
        chapterizationStatus: 'CHAPTERIZED',
        nextSuggestedChapterNumber: 9,
      },
      id: 'draft_next_chapter',
      workspace: 'chapters',
    },
  ])(
    'chooses the deterministic primary action for $name',
    ({ input, id, workspace }) => {
      const result = deriveAuthorHomeActions(input);
      expect(result.primary).toMatchObject({ id, workspace });
      expect(result.primary.reason).toBeTruthy();
      expect(result.pinned.map((action) => action.workspace)).toEqual([
        'outline',
        'chapters',
        'review',
      ]);
    },
  );

  it('uses stable activity kind mapping rather than model-generated ranking', () => {
    const result = deriveAuthorHomeActions({
      ...base,
      activities: [
        {
          id: 'run-1',
          kind: 'REVIEW',
          status: 'RUNNING' as const,
          title: 'Approve proposal',
          targetId: 'review-1',
        },
      ],
    });
    expect(result.primary).toMatchObject({
      id: 'resume_activity',
      workspace: 'review',
      targetId: 'review-1',
    });
  });

  it('builds a compact home projection without reviving historical chapters at LV0', () => {
    const result = buildAuthorHomeData({
      progress: {
        project: { id: 'project-1', name: 'Project' },
        chapterization: { status: 'UNCHAPTERIZED', chapterCount: 0 },
        nextSuggestedChapterNumber: null,
        activeOutline: null,
        outlineSufficiency: { readyForChapterMap: false },
      },
      pendingReviews: { reviews: [] },
      chapters: { items: [] },
      activities: [],
      links: { studio: 'https://app.example.com/projects/project-1/overview' },
    });

    expect(result.currentChapter).toBeNull();
    expect(result.nextSuggestedChapterNumber).toBeNull();
    expect(result.actions.primary.id).toBe('start_outline');
    expect(result.presentation).toMatchObject({
      mode: 'new-project',
      primaryAction: { id: 'start_outline' },
      reviewBadge: 0,
    });
  });
});

describe('deriveAuthorHomePresentation', () => {
  const presentationBase = {
    project: { id: 'project-1', name: 'Project' },
    projectLoading: false,
    studioUrl: 'https://app.example.com/projects',
    activities: [],
    pendingReviewCount: 0,
    activeOutline: { id: 'outline-1', title: 'Arc 1' },
    outlineReadyForChapterMap: true,
    currentChapter: {
      id: 'chapter-8',
      title: 'Chapter 8',
      chapterNumber: 8,
      updatedAt: '2026-10-08T08:00:00.000Z',
    },
    chapterizationStatus: 'CHAPTERIZED',
    nextSuggestedChapterNumber: 9,
  } as const;

  it.each([
    ['H1', presentationBase, 'chapter', 'continue_chapter', 'chapter'],
    [
      'H2',
      {
        ...presentationBase,
        pendingReviewCount: 3,
        activities: [
          {
            id: 'activity-1',
            status: 'RUNNING' as const,
            title: 'Draft chapter 9',
            targetId: 'chapter-9',
          },
        ],
      },
      'running',
      'resume_activity',
      'activity',
    ],
    [
      'H3',
      {
        ...presentationBase,
        activities: [
          {
            id: 'activity-2',
            status: 'INTERRUPTED' as const,
            title: 'Refine outline',
            targetId: 'outline-1',
          },
        ],
      },
      'interrupted',
      'retry_activity',
      'activity',
    ],
    [
      'H4',
      { ...presentationBase, pendingReviewCount: 2 },
      'review',
      'review_pending',
      'review',
    ],
    [
      'H5',
      {
        ...presentationBase,
        activeOutline: null,
        currentChapter: null,
        outlineReadyForChapterMap: false,
        chapterizationStatus: 'UNCHAPTERIZED',
        nextSuggestedChapterNumber: null,
      },
      'new-project',
      'start_outline',
      'project',
    ],
    [
      'H6',
      {
        ...presentationBase,
        project: null,
        currentChapter: null,
        activeOutline: null,
      },
      'no-project',
      'open_studio',
      null,
    ],
    [
      'H7',
      { ...presentationBase, projectLoading: true },
      'switching-project',
      null,
      null,
    ],
  ])(
    'maps %s to its deterministic minimal presentation',
    (_caseId, input, mode, actionId, objectKind) => {
      const result = deriveAuthorHomePresentation(input);
      expect(result.mode).toBe(mode);
      expect(result.primaryAction?.id ?? null).toBe(actionId);
      expect(result.primaryObject?.kind ?? null).toBe(objectKind);
    },
  );

  it('keeps priority deterministic and exposes at most one recent item', () => {
    const interrupted = {
      id: 'interrupted',
      status: 'INTERRUPTED' as const,
      title: 'Interrupted work',
      targetId: null,
    };
    const running = {
      id: 'running',
      status: 'RUNNING' as const,
      title: 'Running work',
      targetId: null,
    };
    const completed = {
      id: 'completed',
      status: 'COMPLETED' as const,
      title: 'Completed work',
      targetId: null,
    };
    const result = deriveAuthorHomePresentation({
      ...presentationBase,
      pendingReviewCount: 4,
      activities: [interrupted, completed, running],
    });

    expect(result.mode).toBe('running');
    expect(result.primaryObject?.id).toBe('running');
    expect(result.recentItem).toEqual(completed);
    expect(Array.isArray(result.recentItem)).toBe(false);
  });

  it('distinguishes unloaded counts and never invents chapter data', () => {
    const result = deriveAuthorHomePresentation({
      ...presentationBase,
      pendingReviewCount: undefined,
      currentChapter: { id: 'chapter-without-copy' },
    });

    expect(result.reviewBadge).toBeNull();
    expect(result.primaryObject).toMatchObject({
      id: 'chapter-without-copy',
      title: null,
      chapterNumber: null,
    });
    expect(
      deriveAuthorHomePresentation({
        ...presentationBase,
        pendingReviewCount: 0,
      }).reviewBadge,
    ).toBe(0);
  });

  it('uses only the server-provided Studio URL for the no-project CTA', () => {
    const result = deriveAuthorHomePresentation({
      ...presentationBase,
      project: null,
      studioUrl: 'https://app.example.com/projects',
    });

    expect(result.primaryAction).toMatchObject({
      id: 'open_studio',
      href: 'https://app.example.com/projects',
      workspace: null,
    });
  });
});
