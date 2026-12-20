import {
  buildChapterIndex,
  buildOutlineTree,
} from '@server/root/modules/story-workflow/outline-tree.util';

const row = (
  id: string,
  type: string,
  level: number,
  outlineUnits: Record<string, unknown>[],
  extra: Record<string, unknown> = {},
) => ({
  document: { id, slug: `${id}-slug`, document_type: type, title: id },
  version: {
    id: `${id}-v1`,
    status: 'APPROVED',
    content_json: { resolutionLevel: level, outlineUnits, ...extra },
  },
});

const rows = [
  row('l1', 'ARC_OUTLINE', 1, [
    {
      stableId: 'spine',
      type: 'spine',
      title: 'Spine',
      summary: 'Hành trình. '.repeat(40),
    },
  ]),
  row('l2', 'ARC_OUTLINE', 2, [
    {
      stableId: 'phase-2',
      type: 'phase',
      title: 'Phase 2',
      order: 2,
      refinesFrom: [
        { outlineId: 'l1-slug', stableId: 'spine', sourceVersionId: 'l1-v1' },
      ],
    },
    {
      stableId: 'phase-1',
      type: 'phase',
      title: 'Phase 1',
      order: 1,
      refinesFrom: [{ outlineId: 'l1', stableId: 'spine' }],
    },
    {
      stableId: 'phase-1-detail',
      type: 'beat',
      title: 'Detail',
      parentId: 'phase-1',
    },
  ]),
  row('map', 'CHAPTER_OUTLINE', 3, [
    {
      stableId: 'ch-1',
      type: 'chapter-map',
      title: 'Chương 1',
      refinesFrom: [{ outlineId: 'l2', stableId: 'phase-1' }],
    },
    {
      stableId: 'orphan',
      type: 'chapter-map',
      title: 'Orphan',
      refinesFrom: [{ outlineId: 'gone', stableId: 'x' }],
    },
  ]),
];

// Unfiltered calls return the nested tree.
const treeOf = (result: ReturnType<typeof buildOutlineTree>) => {
  if (result.mode !== 'TREE') throw new Error('expected TREE mode');
  return result;
};

describe('buildOutlineTree', () => {
  it('nests L1 → L2 → chapter map across documents and within one document', () => {
    const { tree, nodeCount, truncated } = treeOf(buildOutlineTree(rows));

    expect(nodeCount).toBe(6);
    expect(truncated).toBe(false);
    expect(tree.map((node) => node.stableId)).toEqual(['spine', 'orphan']);
    const spine = tree[0];
    expect(spine.summary?.length).toBeLessThanOrEqual(200);
    expect(spine.children.map((node) => node.stableId)).toEqual([
      'phase-1',
      'phase-2',
    ]);
    expect(spine.children[1].parentRef).toEqual({
      outlineId: 'l1',
      stableId: 'spine',
      sourceVersionId: 'l1-v1',
      resolved: true,
    });
    const phase1 = spine.children[0];
    expect(phase1.children.map((node) => node.stableId)).toEqual([
      'phase-1-detail',
      'ch-1',
    ]);
    expect(phase1.children[1]).toMatchObject({
      documentId: 'map',
      versionId: 'map-v1',
      level: 3,
      type: 'CHAPTER_OUTLINE',
    });
    expect(tree[1].parentRef).toEqual({
      outlineId: 'gone',
      stableId: 'x',
      resolved: false,
    });
  });

  it('narrows by rootStableId and maxDepth and can omit summaries', () => {
    const subtree = treeOf(
      buildOutlineTree(rows, {
        rootStableId: 'phase-1',
        maxDepth: 1,
        includeSummaries: false,
      }),
    );
    expect(subtree.tree).toHaveLength(1);
    expect(subtree.tree[0].children).toEqual([]);
    expect(subtree.truncated).toBe(true);
    expect(
      treeOf(buildOutlineTree(rows, { includeSummaries: false })).tree[0]
        .summary,
    ).toBeUndefined();
    expect(buildOutlineTree(rows, { rootStableId: 'missing' })).toMatchObject({
      tree: [],
      rootNotFound: 'missing',
    });
  });
});

describe('buildOutlineTree filters', () => {
  it('returns a flat list of one level with parents resolved on the full tree', () => {
    const result = buildOutlineTree(rows, { levels: [2] });
    expect(result.mode).toBe('FLAT');
    if (result.mode !== 'FLAT') return;
    expect(result.nodes.map((node) => node.stableId)).toEqual([
      'phase-1',
      'phase-2',
      'phase-1-detail',
    ]);
    expect(result.nodes[0]).not.toHaveProperty('children');
    expect(result.nodes[0].parentRef).toMatchObject({
      outlineId: 'l1',
      stableId: 'spine',
      resolved: true,
    });
    expect(result.totalNodeCount).toBe(6);
  });

  it('filters by outline document type', () => {
    const result = buildOutlineTree(rows, {
      outlineTypes: ['CHAPTER_OUTLINE'],
    });
    expect(result.mode).toBe('FLAT');
    if (result.mode !== 'FLAT') return;
    expect(result.nodes.map((node) => node.stableId)).toEqual([
      'ch-1',
      'orphan',
    ]);
  });
});

describe('buildChapterIndex', () => {
  it('lists chapters by number with their current branches', () => {
    expect(
      buildChapterIndex([
        {
          id: 'c2',
          title: 'Chương 2',
          metadata_json: { chapterNumber: 2 },
          current_raw_version_id: 'r2',
        },
        {
          id: 'c1',
          title: 'Chương 1',
          metadata_json: { chapterNumber: 1 },
          current_raw_version_id: 'r1',
          current_edit_version_id: 'e1',
          current_public_version_id: 'p1',
        },
        { id: 'x', title: 'No number', metadata_json: {} },
      ]),
    ).toEqual([
      {
        documentId: 'c1',
        chapterNumber: 1,
        title: 'Chương 1',
        branches: ['RAW', 'EDIT', 'PUBLIC'],
      },
      {
        documentId: 'c2',
        chapterNumber: 2,
        title: 'Chương 2',
        branches: ['RAW'],
      },
    ]);
  });
});
