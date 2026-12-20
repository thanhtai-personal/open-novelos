import {
  canonicalOutlineResolution,
  normalizeOutlineUnits,
  normalizeOutlineRefinements,
  validateOutlineDocumentRole,
  validateOutlineResolution,
  validateOutlineUnits,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';

const validUnits = [
  { stableId: 'arc-001', type: 'arc', title: 'Khởi đầu', order: 1 },
  {
    stableId: 'phase-001',
    type: 'phase',
    title: 'Biến cố',
    parentId: 'arc-001',
    order: 1,
  },
  {
    stableId: 'phase-002',
    type: 'phase',
    title: 'Lựa chọn',
    parentId: 'arc-001',
    order: 2,
  },
];

describe('outline semantic structure', () => {
  it('accepts and normalizes a stable, ordered hierarchy', () => {
    expect(validateOutlineUnits(validUnits)).toBeNull();
    expect(
      normalizeOutlineUnits(validUnits)?.map((unit) => unit.stableId),
    ).toEqual(['arc-001', 'phase-001', 'phase-002']);
  });

  it('allows a one-sided foreshadow endpoint while the other end is unresolved', () => {
    expect(
      validateOutlineUnits([
        {
          stableId: 'arc-foreshadow',
          type: 'arc',
          title: 'Gieo dấu',
          order: 1,
          references: [{ type: 'FORESHADOW_PLACEMENT', id: 'FS-001' }],
        },
      ]),
    ).toBeNull();
  });

  it('rejects duplicate primary foreshadow endpoints in the same resolution level', () => {
    expect(
      validateOutlineUnits([
        {
          stableId: 'arc-a',
          type: 'arc',
          title: 'Gieo A',
          order: 1,
          references: [{ type: 'FORESHADOW_PLACEMENT', id: 'FS-001' }],
        },
        {
          stableId: 'arc-b',
          type: 'arc',
          title: 'Gieo B',
          order: 2,
          references: [{ type: 'foreshadow-placement', id: 'FS-001' }],
        },
      ]),
    ).toContain('exactly one outline unit per resolution level');
  });

  it.each([
    [[], 'at least one structured unit'],
    [[validUnits[0], validUnits[0]], 'duplicate outline unit stableId'],
    [[{ ...validUnits[1], parentId: 'missing' }], 'references missing parent'],
    [
      [
        { stableId: 'a', type: 'phase', title: 'A', order: 1, parentId: 'b' },
        { stableId: 'b', type: 'phase', title: 'B', order: 1, parentId: 'a' },
      ],
      'contains a cycle',
    ],
    [[{ ...validUnits[0], order: 0 }], 'positive integer order'],
  ])('rejects an invalid outline: %s', (outlineUnits, message) => {
    expect(validateOutlineUnits(outlineUnits)).toContain(message);
    expect(normalizeOutlineUnits(outlineUnits)).toBeNull();
  });
});

describe('canonical outline resolution metadata', () => {
  it('keeps numeric depth separate from the branch-specific narrative content', () => {
    expect(canonicalOutlineResolution(1)).toEqual({
      resolutionLevel: 1,
      resolutionName: 'macro_story_direction',
    });
    for (const level of [2, 3, 4, 5, 6, 7]) {
      expect(canonicalOutlineResolution(level)).toEqual({
        resolutionLevel: level,
        resolutionName: 'semantic_refinement',
      });
    }
    expect(canonicalOutlineResolution(0)).toBeNull();
    expect(canonicalOutlineResolution(8)).toBeNull();
  });
});

describe('semantic outline resolution validation', () => {
  it('keeps chapter-shaped nodes out of the arc outline at every level', () => {
    expect(
      validateOutlineDocumentRole('ARC_OUTLINE', [
        {
          stableId: 'CO-LV7-CH01',
          type: 'chapter',
          title: 'Qua Môn',
          order: 1,
        },
      ]),
    ).toMatchObject({ code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' });
    expect(
      validateOutlineDocumentRole('CHAPTER_OUTLINE', [
        {
          stableId: 'CO-LV7-CH01',
          type: 'chapter',
          title: 'Qua Môn',
          order: 1,
        },
      ]),
    ).toBeNull();
  });

  it('keeps chapter-map payloads out of ARC_OUTLINE even when unit labels look broad', () => {
    expect(
      validateOutlineDocumentRole(
        'ARC_OUTLINE',
        [{ stableId: 'war-arc', type: 'arc', title: 'The war', order: 1 }],
        { chapters: [{ chapterNumber: 1, title: 'Opening' }] },
      ),
    ).toMatchObject({
      code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH',
      details: expect.objectContaining({ detectedChapterFields: ['chapters'] }),
    });
  });

  it('does not hide a chapter map in the ARC_OUTLINE Markdown companion', () => {
    expect(
      validateOutlineDocumentRole(
        'ARC_OUTLINE',
        validUnits,
        {},
        '# Dàn ý\n\n## Chương 1 — Qua Môn',
      ),
    ).toMatchObject({ code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' });
  });

  it('keeps each ARC_OUTLINE unit as one concise milestone without an internal timeline', () => {
    expect(
      validateOutlineDocumentRole('ARC_OUTLINE', [
        {
          stableId: 'arc-timeline',
          type: 'milestone',
          title: 'Cross the gate',
          order: 1,
          timeline: [{ before: 'At home' }, { after: 'Beyond the gate' }],
        },
      ]),
    ).toMatchObject({
      code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH',
      details: expect.objectContaining({
        internalTimelineUnitStableIds: ['arc-timeline'],
      }),
    });
  });

  it('rejects chapter-number titles even when an ARC unit has a generic ID and type', () => {
    expect(
      validateOutlineDocumentRole('ARC_OUTLINE', [
        {
          stableId: 'arc-one',
          type: 'arc',
          title: 'Chương 1 — Qua Môn',
          order: 1,
        },
      ]),
    ).toMatchObject({ code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' });
  });

  it('rejects chapter-scale detail hidden inside an L1 graph root', () => {
    const result = validateOutlineResolution(1, [
      {
        stableId: 'macro-arc',
        type: 'arc',
        title: 'Qua cửa Thiên Nam',
        order: 1,
        summary:
          'Chương 12, tại trạm Thiên Nam nhân vật nhận 3 lô linh thạch rồi gặp đối thủ ở vòng 2.',
      },
    ]);

    expect(result).toMatchObject({
      code: 'OUTLINE_RESOLUTION_OVERFLOW',
      details: { resolutionLevel: 1 },
    });
  });

  it('does not assume L4 is chapter-scale when a longer story plans deeper refinement', () => {
    expect(
      validateOutlineResolution(4, [
        {
          stableId: 'refinement-1',
          type: 'refinement',
          title: 'Thử thách',
          summary: 'Tam Sơn gặp khó khăn và trưởng thành.',
          order: 1,
        },
      ]),
    ).toBeNull();
  });

  it('allows broad causal intent in L1 without treating graph structure as resolution', () => {
    expect(
      validateOutlineResolution(1, [
        {
          stableId: 'root-a',
          type: 'direction',
          title: 'Rời chốn cũ',
          summary: 'Nhân vật rời đời phàm, dần bước vào thế giới tu hành.',
          order: 1,
        },
        {
          stableId: 'root-b',
          type: 'transformation',
          title: 'Gánh lấy lựa chọn',
          summary:
            'Mỗi bước trưởng thành làm thay đổi quan hệ với người thân và thế giới.',
          order: 2,
        },
      ]),
    ).toBeNull();
  });
});

describe('cross-level outline refinement references', () => {
  it('allows an L1 root without a refinement parent', () => {
    expect(normalizeOutlineRefinements(undefined, 1)).toEqual({
      references: [],
      error: null,
    });
  });

  it('requires L2-L7 to name an explicit parent outline and stable node', () => {
    for (const level of [2, 3, 4, 5, 6, 7]) {
      expect(normalizeOutlineRefinements(undefined, level).error).toContain(
        'refinesFrom',
      );
    }
  });

  it('normalizes exact previous-level parent references', () => {
    expect(
      normalizeOutlineRefinements(
        [{ outlineId: 'l1-outline', stableId: 'l1-root' }],
        2,
      ),
    ).toEqual({
      references: [
        { outlineId: 'l1-outline', stableId: 'l1-root', resolutionLevel: 1 },
      ],
      error: null,
    });
  });

  it('allows an explicit same-level L7 parent only for max-depth chapter packaging', () => {
    // A supplied sourceVersionId is accepted for backward compatibility but
    // dropped: links resolve to the parent node's current approved version,
    // never to a pinned version.
    expect(
      normalizeOutlineRefinements(
        [
          {
            outlineId: 'arc-l7',
            stableId: 'l7-beat',
            sourceVersionId: 'arc-l7-version',
            resolutionLevel: 7,
          },
        ],
        7,
        7,
      ),
    ).toEqual({
      references: [
        {
          outlineId: 'arc-l7',
          stableId: 'l7-beat',
          resolutionLevel: 7,
        },
      ],
      error: null,
    });

    expect(
      normalizeOutlineRefinements(
        [{ outlineId: 'arc-l7', stableId: 'l7-beat', resolutionLevel: 7 }],
        7,
      ).error,
    ).toContain('L6');
  });

  it('rejects references that claim the wrong semantic parent level', () => {
    expect(
      normalizeOutlineRefinements(
        [{ outlineId: 'l1-outline', stableId: 'l1-root', resolutionLevel: 1 }],
        3,
      ).error,
    ).toContain('L2');
  });

  it('rejects incomplete or duplicate parent references', () => {
    expect(
      normalizeOutlineRefinements([{ stableId: 'l1-root' }], 2).error,
    ).toContain('outlineId');
    expect(
      normalizeOutlineRefinements(
        [
          { outlineId: 'l1-outline', stableId: 'l1-root' },
          { outlineId: 'l1-outline', stableId: 'l1-root' },
        ],
        2,
      ).error,
    ).toContain('duplicate');
  });
});
