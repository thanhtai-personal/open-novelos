export type ChapterPresentationMode =
  | 'registry'
  | 'chapter'
  | 'next'
  | 'activity'
  | 'pending-review'
  | 'stale'
  | 'unchapterized';

export type ChapterPresentationAction = {
  id: string;
  label: string;
  disabled: boolean;
  targetId?: string;
  nextChapterNumber?: number;
};

export type ChapterPresentationInput = {
  items?: unknown;
  progress?: unknown;
  selectedChapter?: unknown;
  selectionMissing?: boolean;
  selectionRequested?: boolean;
  pendingReview?: unknown;
  activities?: unknown;
};

export type ChapterPresentation = {
  mode: ChapterPresentationMode;
  selectedChapter: Record<string, unknown> | null;
  primaryAction: ChapterPresentationAction | null;
  canLaunchCreativeAction: boolean;
  pendingReviewId: string | null;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function values(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isUnchapterized(progress: Record<string, unknown>): boolean {
  const chapterization = record(progress.chapterization);
  return (
    text(chapterization.level).toUpperCase() === 'LV0' ||
    text(chapterization.status).toUpperCase() === 'UNCHAPTERIZED'
  );
}

function isWorkingChapter(chapter: Record<string, unknown>): boolean {
  const branch = text(chapter.versionKind || chapter.branch).toUpperCase();
  return branch === 'WORKING' || branch === 'CURRENT';
}

function hasFreshBase(chapter: Record<string, unknown>): boolean {
  return (
    text(chapter.id).length > 0 &&
    text(chapter.baseVersionId).length > 0 &&
    Number.isFinite(chapter.baseOwnerRevision)
  );
}

function activeChapterActivity(value: unknown) {
  return values(value).find((activity) => {
    const kind = text(activity.kind).toUpperCase();
    const status = text(activity.status).toUpperCase();
    return (
      (kind === 'CHAPTER_DRAFT' || kind === 'CHAPTER_REVISION') &&
      (status === 'RUNNING' || status === 'INTERRUPTED')
    );
  });
}

export function deriveChapterPresentation(
  input: ChapterPresentationInput,
): ChapterPresentation {
  const progress = record(input.progress);
  if (isUnchapterized(progress)) {
    return {
      mode: 'unchapterized',
      selectedChapter: null,
      primaryAction: {
        id: 'open_outline',
        label: 'Mở dàn ý',
        disabled: false,
      },
      canLaunchCreativeAction: false,
      pendingReviewId: null,
    };
  }

  const selected = record(input.selectedChapter);
  const selectedChapter = Object.keys(selected).length ? selected : null;
  const review = record(input.pendingReview);
  if (input.selectionMissing || review.stale === true) {
    return {
      mode: 'stale',
      selectedChapter: input.selectionMissing ? null : selectedChapter,
      primaryAction: { id: 'refresh', label: 'Làm mới', disabled: false },
      canLaunchCreativeAction: false,
      pendingReviewId: null,
    };
  }

  const activity = activeChapterActivity(input.activities);
  if (activity) {
    return {
      mode: 'activity',
      selectedChapter,
      primaryAction: {
        id: 'open_activity',
        label:
          activity.status === 'INTERRUPTED'
            ? 'Tiếp tục công việc'
            : 'Xem trạng thái',
        disabled: false,
        ...(text(activity.id) ? { targetId: text(activity.id) } : {}),
      },
      canLaunchCreativeAction: false,
      pendingReviewId: null,
    };
  }

  const reviewId = text(review.reviewId);
  if (reviewId) {
    return {
      mode: 'pending-review',
      selectedChapter,
      primaryAction: {
        id: 'open_review',
        label: 'Xem bản chờ duyệt',
        disabled: false,
        targetId: reviewId,
      },
      canLaunchCreativeAction: false,
      pendingReviewId: reviewId,
    };
  }

  if (input.selectionRequested) {
    if (!hasFreshBase(selected)) {
      return {
        mode: 'stale',
        selectedChapter,
        primaryAction: { id: 'refresh', label: 'Làm mới', disabled: false },
        canLaunchCreativeAction: false,
        pendingReviewId: null,
      };
    }
    return {
      mode: 'chapter',
      selectedChapter,
      primaryAction: {
        id: 'revise_chapter',
        label: isWorkingChapter(selected)
          ? 'Tiếp tục viết'
          : 'Yêu cầu AI sửa chương',
        disabled: false,
        targetId: text(selected.id),
      },
      canLaunchCreativeAction: true,
      pendingReviewId: null,
    };
  }

  const items = values(input.items);
  const nextChapterNumber = progress.nextSuggestedChapterNumber;
  if (
    Number.isSafeInteger(nextChapterNumber) &&
    Number(nextChapterNumber) > 0 &&
    !items.some(isWorkingChapter) &&
    !isWorkingChapter(selected)
  ) {
    return {
      mode: 'next',
      selectedChapter: null,
      primaryAction: {
        id: 'prepare_next',
        label: `Chuẩn bị chương ${String(nextChapterNumber)}`,
        disabled: false,
        nextChapterNumber: Number(nextChapterNumber),
      },
      canLaunchCreativeAction: true,
      pendingReviewId: null,
    };
  }

  const current = items.find(isWorkingChapter) ?? items[0] ?? selectedChapter;
  return {
    mode: 'registry',
    selectedChapter: null,
    primaryAction:
      current && text(current.id)
        ? {
            id: 'open_current',
            label: 'Mở chương hiện tại',
            disabled: false,
            targetId: text(current.id),
          }
        : null,
    canLaunchCreativeAction: false,
    pendingReviewId: null,
  };
}
