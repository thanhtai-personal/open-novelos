import {
  chapterMapStableIdsForChapter,
  currentAiChapterNumbers,
  currentChapterNumbers,
  selectCurrentChapterMapRows,
} from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import {
  contentJsonOf,
  documentRowFixture,
  documentVersionRowFixture,
  metadataJsonOf,
} from '@server/root/modules/story-workflow/test-fixtures/document-row.fixture';

function outline(
  options: {
    ready?: boolean;
    createdAt?: string;
    knowledgeVersion?: number;
    resolutionLevel?: number;
  } = {},
) {
  return {
    document: documentRowFixture({
      id: 'outline-current',
      document_type: 'ARC_OUTLINE',
      slug: 'outline-current',
      title: 'outline-current',
      metadata_json: {
        sourcePath: 'canon/05-dan-y/current.md',
        sourceAuthority: 'CANON',
      },
    }),
    version: documentVersionRowFixture({
      id: 'outline-current-v1',
      document_id: 'outline-current',
      version_number: 1,
      status: 'APPROVED',
      content_md:
        options.ready === false
          ? 'Một trục truyện còn quá rộng.'
          : 'Goal: tiến lên. Pressure: bị ép. Turn: biến cố. Choice: lựa chọn. Price: cái giá. Carryover state change: trạng thái đổi.',
      content_json: {
        outlineDepth: 2,
        resolutionLevel: options.resolutionLevel ?? 1,
        outlineSufficiency: {
          readyForChapterMap: options.ready !== false,
          missingResolution:
            options.ready === false ? ['needs_more_semantic_detail'] : [],
          reasoningSummary:
            options.ready === false
              ? 'AI assessment says this branch needs more refinement.'
              : 'AI assessment says this branch is chapter-ready.',
        },
      },
      knowledge_version: options.knowledgeVersion ?? 10,
      created_at: options.createdAt ?? '2026-09-23T02:00:00.000Z',
    }),
  };
}

function chapterMap(
  options: {
    path?: string;
    createdAt?: string;
    knowledgeVersion?: number;
  } = {},
) {
  return {
    document: documentRowFixture({
      id: 'map-current',
      document_type: 'CHAPTER_OUTLINE',
      slug: 'map-current',
      title: 'map-current',
      metadata_json: {
        sourcePath: options.path ?? 'canon/06-danh-sach-chuong/current.md',
        sourceAuthority: 'CANON',
      },
    }),
    version: documentVersionRowFixture({
      id: 'map-current-v1',
      document_id: 'map-current',
      version_number: 1,
      status: 'APPROVED',
      content_md:
        '| Chương | Tiêu đề |\n| --- | --- |\n| 1 | Một |\n| 2 | Hai |',
      content_json: null,
      knowledge_version: options.knowledgeVersion ?? 10,
      created_at: options.createdAt ?? '2026-09-23T03:00:00.000Z',
    }),
  };
}

describe('CURRENT chapter-map policy', () => {
  it('stays LV0 when no CURRENT outline exists', () => {
    expect([...currentChapterNumbers([chapterMap()] as never)]).toEqual([]);
  });

  it('does not authorize AI chapter mapping from an unapproved CURRENT outline', () => {
    const pending = outline();
    pending.version.status = 'WORKING';
    expect(
      selectCurrentChapterMapRows([pending, chapterMap()] as never),
    ).toEqual([]);
  });

  it('does not authorize AI prose from an unapproved chapter map', () => {
    const pending = chapterMap();
    pending.version.status = 'WORKING';
    expect([...currentChapterNumbers([outline(), pending] as never)]).toEqual(
      [],
    );
  });

  it('does not chapterize before the CURRENT outline is sufficiently resolved', () => {
    expect([
      ...currentChapterNumbers([
        outline({ ready: false }),
        chapterMap(),
      ] as never),
    ]).toEqual([]);
  });

  it('does not revive a chapter map older than the CURRENT outline', () => {
    const rows = [
      outline({ createdAt: '2026-09-23T04:00:00.000Z', knowledgeVersion: 12 }),
      chapterMap({
        createdAt: '2026-09-23T03:00:00.000Z',
        knowledgeVersion: 11,
      }),
    ];
    expect(selectCurrentChapterMapRows(rows as never)).toEqual([]);
  });

  it('projects chapter numbers only from a map created after a chapter-ready outline', () => {
    const rows = [outline(), chapterMap()];
    expect([...currentChapterNumbers(rows as never)]).toEqual([1, 2]);
    expect([...currentAiChapterNumbers(rows as never)]).toEqual([]);
  });

  it('authorizes AI prose only from a map bound to the exact CURRENT outline version', () => {
    const source = outline();
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        { stableId: 'arc-1', type: 'arc', title: 'Arc', order: 1 },
      ],
    };
    const map = chapterMap();
    map.version.content_md = '';
    map.version.content_json = {
      sourceOutlineVersionId: 'outline-current-v1',
      resolutionLevel: 2,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'arc-1',
          sourceVersionId: source.version.id,
          resolutionLevel: 1,
        },
      ],
      chapters: [{ chapterNumber: 1 }],
      outlineUnits: [
        { stableId: 'chapter-1', type: 'chapter', title: 'One', order: 1 },
      ],
    };
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([1]);
    contentJsonOf(map).sourceOutlineVersionId = 'older-outline-v1';
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([]);
  });

  it('accepts an approved exact-source chapter map after a broad ARC is refined', () => {
    const source = outline({ ready: false });
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        { stableId: 'arc-1', type: 'arc', title: 'Arc', order: 1 },
      ],
    };
    const map = chapterMap();
    map.version.content_md = '';
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 2,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'arc-1',
          sourceVersionId: source.version.id,
          resolutionLevel: 1,
        },
      ],
      outlineUnits: [
        {
          stableId: 'chapter-1',
          type: 'chapter',
          chapterNumber: 1,
          title: 'One',
          order: 1,
        },
      ],
    };
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([1]);
    // Exact version matching remains mandatory.
    contentJsonOf(map).sourceOutlineVersionId = 'stale-version';
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([]);
  });

  it('does not let AI write from an old approved map whose units never refine its declared arc', () => {
    const source = outline();
    const map = chapterMap();
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 2,
      chapters: [{ chapterNumber: 1 }],
      outlineUnits: [
        { stableId: 'orphan-chapter', type: 'chapter', title: 'One', order: 1 },
      ],
    };

    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([]);
  });

  it('does not revive stale Markdown chapter numbers when the approved map has structured rows', () => {
    const source = outline();
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        { stableId: 'arc-1', type: 'arc', title: 'Arc', order: 1 },
      ],
    };
    const map = chapterMap();
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 2,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'arc-1',
          sourceVersionId: source.version.id,
          resolutionLevel: 1,
        },
      ],
      chapters: [{ chapterNumber: 1 }],
      outlineUnits: [
        { stableId: 'chapter-1', type: 'chapter', title: 'One', order: 1 },
      ],
    };

    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([1]);
    contentJsonOf(map).chapters = [{ chapterNumber: 'invalid' }];
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([]);
  });

  it('requires every step of an older approved chapter-map ancestry to reach the selected arc', () => {
    const source = outline();
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        { stableId: 'arc-1', type: 'arc', title: 'Arc', order: 1 },
      ],
    };
    const middle = chapterMap();
    middle.document.id = 'middle-outline';
    middle.document.document_type = 'ARC_OUTLINE';
    middle.version.id = 'middle-v1';
    middle.version.content_md =
      'A broad middle arc without chapter boundaries.';
    middle.version.content_json = {
      resolutionLevel: 2,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'arc-1',
          sourceVersionId: source.version.id,
          resolutionLevel: 1,
        },
      ],
      outlineUnits: [
        { stableId: 'middle-1', type: 'arc', title: 'Middle', order: 1 },
      ],
    };
    const map = chapterMap();
    map.version.content_md = '';
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 3,
      refinesFrom: [
        {
          outlineId: middle.document.id,
          stableId: 'middle-1',
          sourceVersionId: middle.version.id,
          resolutionLevel: 2,
        },
      ],
      chapters: [{ chapterNumber: 1 }],
      outlineUnits: [
        { stableId: 'chapter-1', type: 'chapter', title: 'One', order: 1 },
      ],
    };
    const rows = [source, middle, map];

    expect([...currentAiChapterNumbers(rows as never)]).toEqual([1]);
    contentJsonOf(middle).outlineUnits = [
      {
        stableId: 'middle-1',
        type: 'chapter',
        title: 'Chapter-shaped middle',
        order: 1,
      },
    ];
    expect([...currentAiChapterNumbers(rows as never)]).toEqual([]);
    contentJsonOf(middle).outlineUnits = [
      { stableId: 'middle-1', type: 'arc', title: 'Middle', order: 1 },
    ];
    contentJsonOf(middle).refinesFrom = [
      {
        outlineId: 'other-arc',
        stableId: 'other',
        sourceVersionId: 'other-v1',
        resolutionLevel: 1,
      },
    ];
    expect([...currentAiChapterNumbers(rows as never)]).toEqual([]);
  });

  it('accepts an exact current source arc even when another arc has higher global priority', () => {
    const primary = outline();
    primary.document.metadata_json = {
      ...primary.document.metadata_json,
      outlinePriority: 10,
    };
    const source = outline();
    source.document.id = 'outline-second';
    source.version.id = 'outline-second-v1';
    metadataJsonOf(source).sourcePath = 'canon/05-dan-y/second.md';
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        { stableId: 'arc-2', type: 'arc', title: 'Arc two', order: 1 },
      ],
    };
    const map = chapterMap();
    map.version.content_md = '';
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 2,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'arc-2',
          sourceVersionId: source.version.id,
          resolutionLevel: 1,
        },
      ],
      chapters: [{ chapterNumber: 2 }],
      outlineUnits: [
        { stableId: 'chapter-2', type: 'chapter', title: 'Two', order: 1 },
      ],
    };

    expect([
      ...currentAiChapterNumbers([primary, source, map] as never),
    ]).toEqual([2]);
    source.version.id = 'outline-second-v2';
    expect([
      ...currentAiChapterNumbers([primary, source, map] as never),
    ]).toEqual([]);
  });

  it('accepts L7 chapter packaging directly from the exact approved L7 arc', () => {
    const source = outline({ resolutionLevel: 7 });
    source.version.content_json = {
      ...contentJsonOf(source),
      outlineUnits: [
        {
          stableId: 'l7-beat',
          type: 'final_refinement',
          title: 'L7 beat',
          order: 1,
        },
      ],
    };
    const map = chapterMap();
    map.version.content_md = '';
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 7,
      refinesFrom: [
        {
          outlineId: source.document.id,
          stableId: 'l7-beat',
          sourceVersionId: source.version.id,
          resolutionLevel: 7,
        },
      ],
      chapters: [{ chapterNumber: 7, outlineUnitStableIds: ['chapter-7'] }],
      outlineUnits: [
        {
          stableId: 'chapter-7',
          type: 'chapter',
          title: 'Chapter 7',
          order: 1,
        },
      ],
    };

    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([7]);
  });

  it('rejects a same-level AI chapter map below the L7 ceiling', () => {
    const source = outline();
    const map = chapterMap();
    map.version.content_json = {
      sourceOutlineVersionId: source.version.id,
      resolutionLevel: 1,
      chapters: [{ chapterNumber: 2 }],
      outlineUnits: [
        { stableId: 'chapter-2', type: 'chapter', title: 'Two', order: 1 },
      ],
    };
    expect([...currentAiChapterNumbers([source, map] as never)]).toEqual([]);
  });

  it('keeps chapters from both approved Scrum branches when each map binds its own L4 arc', () => {
    const first = outline({ resolutionLevel: 4 });
    first.document.id = 'arc-opening';
    first.version.id = 'arc-opening-v1';
    first.version.content_json = {
      ...contentJsonOf(first),
      outlineUnits: [
        {
          stableId: 'opening-beat',
          type: 'scene_beat',
          title: 'Opening',
          order: 1,
        },
      ],
    };
    const second = outline({ resolutionLevel: 4 });
    second.document.id = 'arc-mobilization';
    second.version.id = 'arc-mobilization-v1';
    metadataJsonOf(second).sourcePath = 'canon/05-dan-y/mobilization.md';
    second.version.content_json = {
      ...contentJsonOf(second),
      outlineUnits: [
        {
          stableId: 'mobilization-beat',
          type: 'scene_beat',
          title: 'Mobilization',
          order: 1,
        },
      ],
    };
    const map = (arc: typeof first, beat: string, chapter: number) => {
      const result = chapterMap();
      result.document.id = `chapter-map-${chapter}`;
      result.version.id = `chapter-map-${chapter}-v1`;
      result.version.content_md = '';
      result.version.content_json = {
        sourceOutlineVersionId: arc.version.id,
        resolutionLevel: 5,
        refinesFrom: [
          {
            outlineId: arc.document.id,
            stableId: beat,
            sourceVersionId: arc.version.id,
            resolutionLevel: 4,
          },
        ],
        chapters: [{ chapterNumber: chapter }],
        outlineUnits: [
          {
            stableId: `chapter-${chapter}`,
            type: 'chapter',
            title: `Chapter ${chapter}`,
            order: 1,
          },
        ],
      };
      return result;
    };
    const firstMap = map(first, 'opening-beat', 1);
    const secondMap = map(second, 'mobilization-beat', 2);
    const rows = [first, second, firstMap, secondMap];

    expect(
      [...currentChapterNumbers(rows as never)].sort((a, b) => a - b),
    ).toEqual([1, 2]);
    expect(
      [...currentAiChapterNumbers(rows as never)].sort((a, b) => a - b),
    ).toEqual([1, 2]);

    second.version.id = 'arc-mobilization-v2';
    expect([...currentChapterNumbers(rows as never)]).toEqual([1]);
  });

  it('never counts the chapter-list README as a CURRENT map', () => {
    const rows = [
      outline(),
      chapterMap({ path: 'canon/06-danh-sach-chuong/README.md' }),
    ];
    expect([...currentChapterNumbers(rows as never)]).toEqual([]);
  });

  it('does not guess chapter ownership from an unbound multi-chapter map', () => {
    const map = chapterMap();
    map.version.content_json = {
      chapters: [{ chapterNumber: 4 }, { chapterNumber: 5 }],
      outlineUnits: [
        { stableId: 'four', type: 'chapter', title: 'Four', order: 1 },
        { stableId: 'five', type: 'chapter', title: 'Five', order: 2 },
      ],
    };
    expect(chapterMapStableIdsForChapter(map as never, 4)).toEqual([]);
  });

  it('uses only the stable IDs explicitly bound to the target chapter', () => {
    const map = chapterMap();
    map.version.content_json = {
      chapters: [
        { chapterNumber: 4, outlineUnitStableIds: ['four'] },
        { chapterNumber: 5, outlineUnitStableIds: ['five'] },
      ],
      outlineUnits: [
        { stableId: 'four', type: 'chapter', title: 'Four', order: 1 },
        { stableId: 'five', type: 'chapter', title: 'Five', order: 2 },
      ],
    };
    expect(chapterMapStableIdsForChapter(map as never, 4)).toEqual(['four']);
    expect(chapterMapStableIdsForChapter(map as never, 5)).toEqual(['five']);
  });
});
