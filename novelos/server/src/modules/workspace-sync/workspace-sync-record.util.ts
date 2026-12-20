import { BadRequestException } from '@nestjs/common';
import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';
import { hashWorkspaceSyncRecord } from '@server/root/modules/workspace-sync/workspace-sync-hash.util';

export type JsonObject = Record<string, unknown>;

export type CloudRecord = Omit<
  WorkspaceStorageRecord,
  'cloudId' | 'revision' | 'deleted' | 'localPath'
> & {
  cloudId: string;
  revision: number;
  deleted: boolean;
  versionId?: string;
  skillProvenanceSourceVersionId?: string | null;
  versionNumber?: number;
};

export function withHash(
  record: Omit<CloudRecord, 'contentHash'>,
): CloudRecord {
  return { ...record, contentHash: hashWorkspaceSyncRecord(record) };
}

export function metadataString(
  metadata: JsonObject | null,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

export function stringValue(value: JsonObject, key: string): string {
  const result = value[key];
  return typeof result === 'string' ? result : '';
}

export function optionalStringValue(
  value: JsonObject,
  key: string,
): string | undefined {
  const result = value[key];
  return typeof result === 'string' ? result : undefined;
}

export function numberValue(value: JsonObject, ...keys: string[]): number {
  for (const key of keys) {
    const result = Number(value[key]);
    if (Number.isFinite(result)) return result;
  }
  return 0;
}

export function optionalNumberValue(
  value: JsonObject,
  key: string,
): number | undefined {
  const result = Number(value[key]);
  return Number.isFinite(result) ? result : undefined;
}

export function fallbackSourceRef(
  recordType: CloudRecord['recordType'],
  subtype: string,
  slug: string,
): string {
  const fileName = slug.toLowerCase().endsWith('.md') ? slug : `${slug}.md`;
  if (recordType === 'IDEA') return `ideas/items/${fileName}`;
  if (recordType === 'MOTIF') return `motifs/${fileName}`;
  if (recordType === 'SKILL') return `skills/${slug}/SKILL.md`;
  if (recordType === 'ENTITY')
    return ['WORLD', 'LOCATION'].includes(subtype)
      ? `worlds/${fileName}`
      : `characters/${fileName}`;
  if (subtype === 'CHAPTER') return `manuscript/drafts/${fileName}`;
  if (subtype === 'STYLE_GUIDE') return `writing-profile/${fileName}`;
  if (subtype === 'TIMELINE') return `timelines/${fileName}`;
  if (subtype.includes('OUTLINE')) return `outlines/${fileName}`;
  return `canon/${fileName}`;
}

export function serializeSkillMarkdown(row: {
  name: string;
  description: string;
  instruction_md: string;
}): string {
  const description = row.description.replaceAll('"', '\\"');
  return `---\nname: ${row.name}\ndescription: "${description}"\n---\n\n${row.instruction_md.trim()}\n`;
}

export function assertProjectDataSource(
  sourceRef: string,
  subtype: string,
  contentJson: JsonObject | null | undefined,
): void {
  const normalized = sourceRef.replaceAll('\\', '/');
  const allowed = [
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
  if (
    !contentJson ||
    !allowed.some(
      ([pattern, expectedSubtype]) =>
        (pattern as RegExp).test(normalized) && expectedSubtype === subtype,
    )
  ) {
    throw new BadRequestException('PROJECT_DATA_SOURCE_INVALID');
  }
}
