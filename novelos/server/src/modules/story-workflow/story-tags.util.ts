import {
  Validate,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Story classification tags (canon tag taxonomy, draft).
 *
 * Shape: flat `dimension:value` strings, one per tag. A record may carry
 * several values on one dimension by joining them with `+`
 * (for example `chang:U1+U4`). Omit a dimension entirely when it does not
 * apply (`—` in the taxonomy table) or cannot be determined yet
 * (`[CHƯA XÁC MINH]`): absence means unverified, never guess a value.
 *
 * Unverified dimensions are the normal case, not an error: 118 of the 290
 * rows in the canon tag map (`canon-tag-map.md`, kv_172) carry at least one
 * `[CHƯA XÁC MINH]` cell, so partial tag sets are valid by design — the
 * validator never requires all 11 dimensions. Table-to-flat conversion
 * drops `[CHƯA XÁC MINH]` and `—` cells (no tag for that dimension); never
 * send the literal markers as tag values — they fail the charset check and
 * the whole proposal is rejected. The read side (`normalizeStoryTags`)
 * drops any non-conforming value instead of failing. The one legitimate
 * unverified token is `khoa:CHUA-XAC-MINH` (lock level assessed as
 * unverified, taxonomy T9); it is well-formed and accepted.
 *
 * The server enforces shape and the closed dimension set only. Tag VALUES
 * are not checked against the taxonomy vocabulary: the vocabulary lives in
 * the canon tag INDEX document and evolves, so the skill enforces the closed
 * vocabulary and the server stays permissive about values.
 *
 * Storage: tags ride in the proposal `metadata` object, which the proposal
 * RPCs store as the version row's `proposal_metadata_json`; on approval the
 * owner row's `metadata_json` is merged with it (migration 064). No DB
 * migration is needed. A revision that omits `tags` keeps the owner's
 * current tags; passing `tags: []` clears them.
 */
export const STORY_TAG_DIMENSIONS = [
  'he',
  'band',
  'stage',
  'nap',
  'vung',
  'phe',
  'chang',
  'loai',
  'khoa',
  'era',
  'biet',
] as const;

export type StoryTagDimension = (typeof STORY_TAG_DIMENSIONS)[number];

export const STORY_TAG_MAX_COUNT = 100;
export const STORY_TAG_MAX_LENGTH = 120;

const STORY_TAG_PATTERN = /^[a-z]+:[A-Za-z0-9][A-Za-z0-9+_-]*$/;

export function isStoryTag(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > STORY_TAG_MAX_LENGTH) return false;
  if (!STORY_TAG_PATTERN.test(value)) return false;
  const dimension = value.slice(0, value.indexOf(':'));
  return (STORY_TAG_DIMENSIONS as readonly string[]).includes(dimension);
}

export function normalizeStoryTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (!isStoryTag(entry)) continue;
    if (seen.has(entry)) continue;
    seen.add(entry);
    tags.push(entry);
  }
  return tags.slice(0, STORY_TAG_MAX_COUNT);
}

/** Read the `tags` array out of a proposal/owner metadata object. */
export function metadataTags(metadata: unknown): string[] {
  if (typeof metadata !== 'object' || metadata === null) return [];
  if (Array.isArray(metadata)) return [];
  return normalizeStoryTags((metadata as Record<string, unknown>).tags);
}

@ValidatorConstraint({ name: 'storyTags', async: false })
class StoryTagsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (!Array.isArray(value)) return false;
    if (value.length > STORY_TAG_MAX_COUNT) return false;
    return value.every((entry) => isStoryTag(entry));
  }

  defaultMessage(args: ValidationArguments): string {
    return (
      `${args.property} must be an array of at most ${STORY_TAG_MAX_COUNT} ` +
      `tags shaped dimension:value, each at most ${STORY_TAG_MAX_LENGTH} ` +
      `characters, with dimension one of ${STORY_TAG_DIMENSIONS.join(', ')}`
    );
  }
}

export function IsStoryTags(): PropertyDecorator {
  return Validate(StoryTagsConstraint);
}
