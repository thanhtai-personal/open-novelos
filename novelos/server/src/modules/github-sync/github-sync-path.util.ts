import { BadRequestException } from '@nestjs/common';
import type { GithubSyncRecord } from '@server/root/modules/github-sync/github-sync-files.types';

type JsonObject = Record<string, unknown>;

const SAFE_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))(?!.*\\)[^\0]+$/u;

export function normalizeRootPath(value: string): string {
  const normalized = value.trim().replaceAll('\\', '/').replace(/^\.\//u, '');
  if (!normalized) return '';
  if (!SAFE_PATH.test(normalized) || normalized.endsWith('/')) {
    throw new BadRequestException('GITHUB_SYNC_ROOT_INVALID');
  }
  return normalized;
}

export function normalizeSourceRef(value: string): string {
  const normalized = value.trim().replaceAll('\\', '/').replace(/^\.\//u, '');
  if (!normalized || !SAFE_PATH.test(normalized)) {
    throw new BadRequestException('GITHUB_SYNC_PATH_INVALID');
  }
  return normalized;
}

export function normalizeRecordSourceRef(
  record: Pick<
    GithubSyncRecord,
    'recordType' | 'subtype' | 'sourceRef' | 'contentJson'
  >,
): string {
  const sourceRef = normalizeSourceRef(record.sourceRef);
  const markdownPatterns: Record<
    Exclude<GithubSyncRecord['recordType'], 'PROJECT_DATA' | 'SKILL'>,
    RegExp
  > = {
    DOCUMENT:
      /^(?:canon|outlines|timelines|writing-profile|manuscript\/(?:raw|drafts|ready))\/.+\.md$/iu,
    ENTITY: /^(?:characters|worlds)\/.+\.md$/iu,
    IDEA: /^ideas\/items\/.+\.md$/iu,
    MOTIF: /^motifs\/.+\.md$/iu,
  };
  const allowed =
    record.recordType === 'PROJECT_DATA'
      ? projectDataSourceAllowed(sourceRef, record.subtype, record.contentJson)
      : record.recordType === 'SKILL'
        ? /^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u.test(sourceRef)
        : markdownPatterns[record.recordType].test(sourceRef) ||
          (record.recordType === 'DOCUMENT' &&
            record.subtype === 'CHARACTER_REFERENCE' &&
            /^characters\/.+\.md$/iu.test(sourceRef));
  if (!allowed) {
    throw new BadRequestException('GITHUB_SYNC_PATH_NOT_ALLOWED');
  }
  return sourceRef;
}

function projectDataSourceAllowed(
  sourceRef: string,
  subtype: string,
  contentJson: JsonObject | null,
): boolean {
  if (!contentJson) return false;
  const allowed: Array<[RegExp, string]> = [
    [/^\.novelos\/plans\/scenes\/chapter-\d{4,6}\.json$/iu, 'SCENE_PLAN'],
    [/^\.novelos\/plans\/chapter-list\/draft\.json$/iu, 'CHAPTER_LIST_DRAFT'],
    [
      /^\.novelos\/plans\/chapter-list\/ready\/chapter-list-ready-\d+\.json$/iu,
      'CHAPTER_LIST_READY',
    ],
    [
      /^\.novelos\/plans\/chapters\/(?:chapter-)?\d{1,6}\.approved\.json$/iu,
      'CHAPTER_PLAN_APPROVED',
    ],
    [
      /^\.novelos\/plans\/chapters\/(?:chapter-)?\d{1,6}\.proposal\.json$/iu,
      'CHAPTER_PLAN_PROPOSAL',
    ],
    [/^\.novelos\/config\/novel-os\.json$/iu, 'PROJECT_SETTINGS'],
    [/^\.novelos\/state\/characters\/characters\.json$/iu, 'CHARACTER_STATE'],
    [/^\.novelos\/state\/timeline\/timeline\.json$/iu, 'TIMELINE_STATE'],
    [
      /^\.novelos\/state\/timeline\/chapter-state-timeline\.json$/iu,
      'CHAPTER_STATE_TIMELINE',
    ],
  ];
  return allowed.some(
    ([pattern, expectedSubtype]) =>
      pattern.test(sourceRef) && expectedSubtype === subtype,
  );
}
