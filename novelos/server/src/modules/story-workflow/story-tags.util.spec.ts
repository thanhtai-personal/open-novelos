import { IsOptional, validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  IsStoryTags,
  isStoryTag,
  metadataTags,
  normalizeStoryTags,
} from '@server/root/modules/story-workflow/story-tags.util';

class TagsHolder {
  @IsOptional()
  @IsStoryTags()
  tags?: string[];
}

async function validateTags(tags: unknown): Promise<string[]> {
  const dto = plainToInstance(TagsHolder, { tags });
  const errors = await validate(dto);
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('isStoryTag', () => {
  it('accepts dimension:value tags from the draft taxonomy', () => {
    expect(isStoryTag('chang:U1+U4')).toBe(true);
    expect(isStoryTag('he:hon-nguyen')).toBe(true);
    expect(isStoryTag('stage:tien-thu')).toBe(true);
    expect(isStoryTag('band:B1-B2')).toBe(true);
    expect(isStoryTag('khoa:KHOA')).toBe(true);
    expect(isStoryTag('era:E09-hau-tay-du')).toBe(true);
    // The one legitimate unverified token: lock level assessed as
    // unverified (taxonomy T9). Any other dimension's unverified state is
    // expressed by omitting that dimension, not by a marker value.
    expect(isStoryTag('khoa:CHUA-XAC-MINH')).toBe(true);
  });

  it('rejects unknown dimensions, bad shapes and overlong tags', () => {
    expect(isStoryTag('foo:bar')).toBe(false);
    expect(isStoryTag('chang')).toBe(false);
    expect(isStoryTag('chang:')).toBe(false);
    expect(isStoryTag('chang:U1:U4')).toBe(false);
    expect(isStoryTag('chang:U 1')).toBe(false);
    expect(isStoryTag(`chang:${'a'.repeat(120)}`)).toBe(false);
    expect(isStoryTag(42)).toBe(false);
    expect(isStoryTag(undefined)).toBe(false);
  });
});

describe('normalizeStoryTags', () => {
  it('keeps valid tags, drops invalid ones and dedupes', () => {
    expect(
      normalizeStoryTags(['chang:U1', 'chang:U1', 'foo:bar', 7, 'he:chan']),
    ).toEqual(['chang:U1', 'he:chan']);
    expect(normalizeStoryTags(undefined)).toEqual([]);
    expect(normalizeStoryTags('chang:U1')).toEqual([]);
  });

  it('drops literal [CHƯA XÁC MINH] markers instead of failing', () => {
    expect(
      normalizeStoryTags([
        'he:chan',
        'band:[CHƯA XÁC MINH]',
        'khoa:CHUA-XAC-MINH',
      ]),
    ).toEqual(['he:chan', 'khoa:CHUA-XAC-MINH']);
  });
});

describe('metadataTags', () => {
  it('reads tags from proposal/owner metadata', () => {
    expect(
      metadataTags({ tags: ['vung:thien-nam', 'phe:lac-hong'] }),
    ).toEqual(['vung:thien-nam', 'phe:lac-hong']);
    expect(metadataTags({})).toEqual([]);
    expect(metadataTags(null)).toEqual([]);
  });

  it('drops literal [CHƯA XÁC MINH] markers from stored metadata', () => {
    expect(
      metadataTags({ tags: ['he:chan', 'chang:[CHƯA XÁC MINH]'] }),
    ).toEqual(['he:chan']);
  });
});

describe('IsStoryTags', () => {
  it('accepts a valid tag list and rejects malformed tags', async () => {
    expect(await validateTags(['chang:U1+U4', 'he:chan'])).toEqual([]);
    expect(await validateTags(['foo:bar'])).toHaveLength(1);
    expect(await validateTags(undefined)).toEqual([]);
  });

  it('accepts partial tag sets: unverified dimensions are omitted, not rejected', async () => {
    // A doc with most dimensions still [CHƯA XÁC MINH] tags only what is
    // known — 118/290 rows in the canon tag map are partial like this.
    expect(await validateTags(['he:chan', 'vung:thien-nam'])).toEqual([]);
    expect(await validateTags(['khoa:CHUA-XAC-MINH'])).toEqual([]);
    expect(await validateTags([])).toEqual([]);
  });

  it('rejects more than 100 tags', async () => {
    expect(
      await validateTags(
        Array.from({ length: 101 }, (_, i) => `chang:U${i}`),
      ),
    ).toHaveLength(1);
  });
});
