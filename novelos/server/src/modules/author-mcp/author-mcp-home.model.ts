import type {
  AuthorActivityKind,
  AuthorActivityStatus,
} from '@server/root/modules/author-mcp/author-mcp-activity.data-access';

export type AuthorWorkspaceId = 'outline' | 'chapters' | 'review';

export type AuthorHomeAction = {
  id: string;
  label: string;
  reason: string;
  workspace: AuthorWorkspaceId;
  targetId: string | null;
};

type ActivitySummary = {
  id: string;
  kind?: AuthorActivityKind;
  status: AuthorActivityStatus;
  title: string;
  targetId: string | null;
  targetType?: string | null;
  updatedAt?: string;
};

// prettier-ignore
export type AuthorHomePresentationMode = 'chapter' | 'running' | 'interrupted' | 'review' | 'new-project' | 'no-project' | 'switching-project';

export type AuthorHomePrimaryObject = {
  kind: 'chapter' | 'activity' | 'review' | 'outline' | 'project';
  id: string | null;
  title: string | null;
  status: string | null;
  chapterNumber: number | null;
  updatedAt: string | null;
  count: number | null;
};

export type AuthorHomeStudioAction = {
  id: 'open_studio';
  workspace: null;
  targetId: null;
  href: string;
};

export type AuthorHomePresentation = {
  mode: AuthorHomePresentationMode;
  primaryObject: AuthorHomePrimaryObject | null;
  primaryAction: AuthorHomeAction | AuthorHomeStudioAction | null;
  recentItem: ActivitySummary | null;
  reviewBadge: number | null;
};

export type AuthorHomePresentationInput = {
  project?: unknown;
  projectLoading?: boolean;
  studioUrl?: unknown;
  activities?: readonly ActivitySummary[];
  pendingReviewCount?: number;
  activeOutline?: unknown;
  outlineReadyForChapterMap?: boolean;
  currentChapter?: unknown;
  chapterizationStatus?: string;
  nextSuggestedChapterNumber?: number | null;
};

export type AuthorHomeActionInput = {
  activities: readonly ActivitySummary[];
  pendingReviewCount: number;
  activeOutline: { id: string; title?: string } | null;
  outlineReadyForChapterMap: boolean;
  currentChapter: { id: string; title?: string } | null;
  chapterizationStatus: string;
  nextSuggestedChapterNumber: number | null;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function studioUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

// prettier-ignore
function presentationObject(kind: AuthorHomePrimaryObject['kind'], value: unknown, overrides: Partial<AuthorHomePrimaryObject> = {}): AuthorHomePrimaryObject {
  const source = record(value);
  return {
    kind,
    id: optionalText(source.id),
    title: optionalText(source.title) ?? optionalText(source.name),
    status: optionalText(source.status) ?? optionalText(source.versionKind),
    chapterNumber: optionalNumber(source.chapterNumber),
    updatedAt: optionalText(source.updatedAt),
    count: null,
    ...overrides,
  };
}

export function deriveAuthorHomePresentation(
  input: AuthorHomePresentationInput,
): AuthorHomePresentation {
  if (input.projectLoading) {
    return {
      mode: 'switching-project',
      primaryObject: null,
      primaryAction: null,
      recentItem: null,
      reviewBadge: null,
    };
  }

  const project = record(input.project);
  if (!optionalText(project.id)) {
    const href = studioUrl(input.studioUrl);
    return {
      mode: 'no-project',
      primaryObject: null,
      primaryAction: href
        ? { id: 'open_studio', workspace: null, targetId: null, href }
        : null,
      recentItem: null,
      reviewBadge: null,
    };
  }

  const activities = [...(input.activities ?? [])];
  const running = activities.find((activity) => activity.status === 'RUNNING');
  const interrupted = activities.find(
    (activity) => activity.status === 'INTERRUPTED',
  );
  const active = running ?? interrupted ?? null;
  // prettier-ignore
  const recentItem = activities.find((activity) => activity.status !== 'RUNNING' && activity.status !== 'INTERRUPTED') ?? null;
  const reviewBadge = Number.isFinite(input.pendingReviewCount)
    ? Math.max(0, input.pendingReviewCount ?? 0)
    : null;
  const outline = record(input.activeOutline);
  const chapter = record(input.currentChapter);
  const outlineId = optionalText(outline.id);
  const chapterId = optionalText(chapter.id);
  // prettier-ignore
  const activeOutline = outlineId ? { id: outlineId, title: optionalText(outline.title) ?? undefined } : null;
  // prettier-ignore
  const currentChapter = chapterId ? { id: chapterId, title: optionalText(chapter.title) ?? undefined } : null;
  const actions = deriveAuthorHomeActions({
    activities,
    pendingReviewCount: reviewBadge ?? 0,
    activeOutline,
    outlineReadyForChapterMap: input.outlineReadyForChapterMap === true,
    currentChapter,
    chapterizationStatus: input.chapterizationStatus ?? 'UNCHAPTERIZED',
    nextSuggestedChapterNumber:
      optionalNumber(input.nextSuggestedChapterNumber) ?? null,
  });

  let mode: AuthorHomePresentationMode;
  let primaryObject: AuthorHomePrimaryObject;
  if (active) {
    mode = active.status === 'RUNNING' ? 'running' : 'interrupted';
    primaryObject = presentationObject('activity', active);
  } else if ((reviewBadge ?? 0) > 0) {
    mode = 'review';
    primaryObject = presentationObject('review', null, {
      count: reviewBadge,
    });
  } else if (!activeOutline || input.outlineReadyForChapterMap !== true) {
    mode = 'new-project';
    primaryObject = activeOutline
      ? presentationObject('outline', outline)
      : presentationObject('project', project);
  } else if (currentChapter) {
    mode = 'chapter';
    primaryObject = presentationObject('chapter', chapter);
  } else {
    mode = 'chapter';
    primaryObject = presentationObject('project', project);
  }

  return {
    mode,
    primaryObject,
    primaryAction: actions.primary,
    recentItem: recentItem ? { ...recentItem } : null,
    reviewBadge,
  };
}

export function buildAuthorHomeData(params: {
  progress: unknown;
  pendingReviews: unknown;
  chapters: unknown;
  currentChapter?: unknown;
  activities: ActivitySummary[];
  links: Record<string, string>;
}) {
  const progress = record(params.progress);
  const reviews = items(record(params.pendingReviews).reviews);
  const chapters = items(record(params.chapters).items);
  const currentChapter = Object.keys(record(params.currentChapter)).length
    ? record(params.currentChapter)
    : record(chapters[0]);
  const chapterization = record(progress.chapterization);
  const outlineSufficiency = record(progress.outlineSufficiency);
  const activeOutline = record(progress.activeOutline);
  const actions = deriveAuthorHomeActions({
    activities: params.activities,
    pendingReviewCount: reviews.length,
    activeOutline:
      typeof activeOutline.id === 'string'
        ? {
            id: activeOutline.id,
            ...(typeof activeOutline.title === 'string'
              ? { title: activeOutline.title }
              : {}),
          }
        : null,
    outlineReadyForChapterMap: outlineSufficiency.readyForChapterMap === true,
    currentChapter:
      typeof currentChapter.id === 'string'
        ? {
            id: currentChapter.id,
            ...(typeof currentChapter.title === 'string'
              ? { title: currentChapter.title }
              : {}),
          }
        : null,
    chapterizationStatus:
      typeof chapterization.status === 'string'
        ? chapterization.status
        : 'UNCHAPTERIZED',
    nextSuggestedChapterNumber:
      typeof progress.nextSuggestedChapterNumber === 'number'
        ? progress.nextSuggestedChapterNumber
        : null,
  });

  const data = {
    knowledgeVersion: progress.knowledgeVersion ?? null,
    project: record(progress.project),
    chapterization,
    chapterProgress: record(progress.chapterProgress),
    activeOutline: Object.keys(activeOutline).length ? activeOutline : null,
    outlineSufficiency,
    latestApprovedChapter: progress.latestApprovedChapter ?? null,
    nextSuggestedChapterNumber: progress.nextSuggestedChapterNumber ?? null,
    chapters,
    currentChapter: Object.keys(currentChapter).length ? currentChapter : null,
    pendingReviewCount: reviews.length,
    activities: params.activities,
    actions,
    links: params.links,
  };
  return {
    ...data,
    presentation: deriveAuthorHomePresentation({
      ...data,
      studioUrl: params.links.studio,
      nextSuggestedChapterNumber: optionalNumber(
        progress.nextSuggestedChapterNumber,
      ),
      outlineReadyForChapterMap: outlineSufficiency.readyForChapterMap === true,
      chapterizationStatus:
        typeof chapterization.status === 'string'
          ? chapterization.status
          : undefined,
    }),
  };
}

const PINNED_ACTIONS: readonly AuthorHomeAction[] = [
  {
    id: 'open_outline',
    label: 'Dàn ý',
    reason: 'Mở cấu trúc và độ phủ hiện tại.',
    workspace: 'outline',
    targetId: null,
  },
  {
    id: 'open_chapters',
    label: 'Danh sách chương',
    reason: 'Xem chương vừa viết, hiện tại và tiếp theo.',
    workspace: 'chapters',
    targetId: null,
  },
  {
    id: 'open_review',
    label: 'Chờ duyệt',
    reason: 'Xem bằng chứng trước khi quyết định.',
    workspace: 'review',
    targetId: null,
  },
];

function workspaceForActivity(kind?: AuthorActivityKind): AuthorWorkspaceId {
  if (kind === 'OUTLINE') return 'outline';
  if (kind === 'REVIEW') return 'review';
  return 'chapters';
}

export function deriveAuthorHomeActions(input: AuthorHomeActionInput): {
  primary: AuthorHomeAction;
  pinned: AuthorHomeAction[];
} {
  const active = input.activities.find(
    (activity) =>
      activity.status === 'RUNNING' || activity.status === 'INTERRUPTED',
  );
  let primary: AuthorHomeAction;

  if (active) {
    const interrupted = active.status === 'INTERRUPTED';
    primary = {
      id: interrupted ? 'retry_activity' : 'resume_activity',
      label: interrupted ? 'Thử lại công việc' : 'Tiếp tục công việc',
      reason: interrupted
        ? `“${active.title}” đã mất kết nối và có thể tiếp tục an toàn.`
        : `“${active.title}” đang chạy và cần được ưu tiên.`,
      workspace: workspaceForActivity(active.kind),
      targetId: active.targetId,
    };
  } else if (input.pendingReviewCount > 0) {
    primary = {
      id: 'review_pending',
      label: `Duyệt ${input.pendingReviewCount} thay đổi`,
      reason: 'Có proposal đang chờ quyết định của tác giả.',
      workspace: 'review',
      targetId: null,
    };
  } else if (!input.activeOutline) {
    primary = {
      id: 'start_outline',
      label: 'Bắt đầu dàn ý',
      reason: 'Dự án chưa có dàn ý CURRENT để dẫn đường cho chương.',
      workspace: 'outline',
      targetId: null,
    };
  } else if (!input.outlineReadyForChapterMap) {
    primary = {
      id: 'continue_outline',
      label: 'Hoàn thiện dàn ý',
      reason: 'Dàn ý hiện tại chưa đủ độ phủ để lập chapter map.',
      workspace: 'outline',
      targetId: input.activeOutline.id,
    };
  } else if (input.currentChapter) {
    primary = {
      id: 'continue_chapter',
      label: 'Tiếp tục chương hiện tại',
      reason: 'Có bản Working đang là điểm tiếp tục gần nhất.',
      workspace: 'chapters',
      targetId: input.currentChapter.id,
    };
  } else if (
    input.chapterizationStatus === 'CHAPTERIZED' &&
    input.nextSuggestedChapterNumber !== null
  ) {
    primary = {
      id: 'draft_next_chapter',
      label: `Chuẩn bị chương ${input.nextSuggestedChapterNumber}`,
      reason: 'Dàn ý đã sẵn sàng và không có chương Working đang mở.',
      workspace: 'chapters',
      targetId: null,
    };
  } else {
    primary = {
      id: 'open_outline',
      label: 'Kiểm tra workflow',
      reason: 'Mở dàn ý để xác nhận bước sáng tác tiếp theo.',
      workspace: 'outline',
      targetId: input.activeOutline.id,
    };
  }

  return { primary, pinned: PINNED_ACTIONS.map((action) => ({ ...action })) };
}
