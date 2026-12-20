import {
  chapterEditorCandidates,
  type ChapterEditorPointers,
} from '@server/root/modules/story-workflow/chapter-editor-selection.policy';

const CONTEXT_MARKER = /<!--\s*NOVELOS-CONTEXT:\s*([\s\S]*?)\s*-->/giu;

type ContextPolicy = {
  authorOnly: boolean;
  availableFromChapter: number | null;
  povRevealFromChapter: number | null;
};

export function storyChapterNumber(chapterId?: string | null): number | null {
  if (!chapterId) return null;
  const normalized = chapterId.replaceAll('\\', '/').trim();
  const match =
    /(?:^|[/_-])(?:chuong|chương|chapter)[-_ ]*0*(\d{1,6})(?=$|[-_./])/iu.exec(
      normalized,
    ) ?? /^0*(\d{1,6})$/u.exec(normalized);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isInteger(value) && value > 0 ? value : null;
}

export function visibleStoryMarkdown(
  content: string,
  chapterNumber: number | null = null,
): string {
  const matches = [...content.matchAll(CONTEXT_MARKER)];
  if (!matches.length) return content;

  const segments: Array<{ content: string; policy: ContextPolicy }> = [];
  let cursor = 0;
  let policy = defaultPolicy();

  for (const match of matches) {
    const index = match.index ?? 0;
    if (index > cursor)
      segments.push({ content: content.slice(cursor, index), policy });
    policy = parsePolicy(match[1]);
    cursor = index + match[0].length;
  }
  if (cursor < content.length) {
    segments.push({ content: content.slice(cursor), policy });
  }

  return segments
    .filter(({ policy: current }) => canReveal(current, chapterNumber))
    .map((segment) => segment.content)
    .join('')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

export function publicStoryData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(publicStoryData);
  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !key.startsWith('_'))
      .map(([key, child]) => [key, publicStoryData(child)]),
  );
}

export function isCurrentApprovedChapterManuscript(
  document: {
    document_type: string;
    current_approved_version_id?: string | null;
  },
  version: { id: string; version_kind?: string; status: string },
): boolean {
  return (
    document.document_type === 'CHAPTER' &&
    document.current_approved_version_id === version.id &&
    version.version_kind === 'APPROVED' &&
    version.status === 'APPROVED'
  );
}

// Callers pass the version already selected from the complete owner group
// by listActiveDocuments. With no Active/Public pointer that selected row is
// the highest-numbered RAW, even when the denormalized RAW pointer is absent.
export function isCurrentSettledChapterManuscript(
  document: { document_type: string } & ChapterEditorPointers,
  version: { id: string; version_kind?: string; status: string },
): boolean {
  if (document.document_type !== 'CHAPTER') return false;
  if (
    !document.current_author_view_version_id &&
    !document.current_public_version_id
  ) {
    return version.version_kind === 'RAW' && version.status === 'RAW';
  }
  const source = chapterEditorCandidates(document)[0];
  return Boolean(
    source &&
    source.id === version.id &&
    source.kinds.includes(version.version_kind ?? '') &&
    source.statuses.includes(version.status),
  );
}

export function chapterManuscriptAuthority(
  document: {
    document_type: string;
    current_approved_version_id?: string | null;
    metadata_json: Record<string, unknown> | null;
  },
  version: {
    id: string;
    version_kind?: string;
    status: string;
    created_by_type?: string;
  },
): string {
  if (document.document_type !== 'CHAPTER') {
    return storyAuthority(
      document.document_type,
      version.status,
      document.metadata_json,
    );
  }
  if (isCurrentApprovedChapterManuscript(document, version))
    return 'APPROVED_MANUSCRIPT';
  if (version.version_kind === 'RAW' && version.status === 'RAW') {
    return 'AI_RAW_MANUSCRIPT';
  }
  if (version.version_kind === 'EDIT' && version.status === 'DRAFT') {
    return 'AUTHOR_EDIT_MANUSCRIPT';
  }
  if (version.version_kind === 'WORKING') {
    return version.created_by_type === 'AUTHOR'
      ? 'AUTHOR_WORKING_MANUSCRIPT'
      : 'WORKING_MANUSCRIPT';
  }
  if (version.version_kind === 'PUBLIC' && version.status === 'PUBLISHED') {
    return 'PUBLIC_MANUSCRIPT';
  }
  return 'UNAPPROVED_MANUSCRIPT';
}

export function outlinePriority(
  metadata: Record<string, unknown> | null,
): number {
  const primary = metadata?.isPrimaryOutline === true ? 100 : 0;
  const level =
    typeof metadata?.outlineLevel === 'number'
      ? Number(metadata.outlineLevel)
      : null;
  const levelScore = level === 1 ? 30 : level === 2 ? 20 : level === 3 ? 10 : 0;
  return primary + levelScore;
}

export function storyAuthority(
  documentType: string,
  status: string,
  metadata: Record<string, unknown> | null,
): string {
  const sourceAuthority =
    typeof metadata?.sourceAuthority === 'string'
      ? metadata.sourceAuthority.toUpperCase()
      : '';
  if (sourceAuthority === 'REFERENCE') return 'REFERENCE';
  if (sourceAuthority === 'ARCHIVE') return 'ARCHIVE';
  if (documentType === 'CANON') return 'ACTIVE_CANON';
  if (['CHARACTER', 'WORLD', 'TIMELINE'].includes(documentType)) {
    return 'APPROVED_STATE';
  }
  if (documentType.includes('OUTLINE')) return 'APPROVED_OUTLINE';
  if (documentType === 'CHAPTER' && status === 'PUBLISHED') {
    return 'PUBLISHED_MANUSCRIPT';
  }
  if (documentType === 'CHAPTER') return 'APPROVED_MANUSCRIPT';
  if (['STYLE_GUIDE', 'PROMPT_RULE'].includes(documentType))
    return 'PROJECT_RULE';
  return 'APPROVED_STORY_DATA';
}

export function isAuthoritativeSource(
  metadata: Record<string, unknown> | null,
): boolean {
  const sourceAuthority =
    typeof metadata?.sourceAuthority === 'string'
      ? metadata.sourceAuthority.toUpperCase()
      : '';
  return sourceAuthority !== 'REFERENCE' && sourceAuthority !== 'ARCHIVE';
}

function canReveal(
  policy: ContextPolicy,
  chapterNumber: number | null,
): boolean {
  if (policy.authorOnly) return false;
  const threshold = Math.max(
    policy.availableFromChapter ?? 0,
    policy.povRevealFromChapter ?? 0,
  );
  if (threshold <= 0) return true;
  return chapterNumber !== null && chapterNumber >= threshold;
}

function parsePolicy(raw: string): ContextPolicy {
  const policy = defaultPolicy();
  for (const part of raw.split(';')) {
    const [rawKey, ...rest] = part.split('=');
    const key = rawKey.trim();
    const value = rest.join('=').trim();
    if (key === 'authorOnly') {
      policy.authorOnly = value.toLowerCase() === 'true';
    } else if (key === 'availableFromChapter') {
      policy.availableFromChapter = positiveInteger(value);
    } else if (key === 'povRevealFromChapter') {
      policy.povRevealFromChapter = positiveInteger(value);
    }
  }
  return policy;
}

function defaultPolicy(): ContextPolicy {
  return {
    authorOnly: false,
    availableFromChapter: null,
    povRevealFromChapter: null,
  };
}

function positiveInteger(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
