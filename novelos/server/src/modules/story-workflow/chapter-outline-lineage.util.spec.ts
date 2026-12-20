import { parseChapterOutlineLineage } from '@server/root/modules/story-workflow/chapter-outline-lineage.util';

describe('parseChapterOutlineLineage', () => {
  it('normalizes stable IDs while keeping their semantic resolution levels', () => {
    expect(
      parseChapterOutlineLineage({
        level1: [' l1-root ', 'l1-root'],
        level2: ['l2-arc'],
        level4: ['l4-beat'],
      }),
    ).toEqual({
      lineage: {
        level1: ['l1-root'],
        level2: ['l2-arc'],
        level4: ['l4-beat'],
      },
    });
  });

  it('accepts an omitted lineage without requiring outline work', () => {
    expect(parseChapterOutlineLineage(undefined)).toEqual({
      lineage: undefined,
    });
  });

  it.each([
    ['unknown level', { level8: ['l8-node'] }],
    ['non-array level', { level2: 'l2-arc' }],
    ['empty stable ID', { level3: ['  '] }],
    ['non-string stable ID', { level1: [42] }],
  ])('rejects %s', (_label, input) => {
    expect(parseChapterOutlineLineage(input)).toMatchObject({
      error: expect.any(String),
    });
  });
});
