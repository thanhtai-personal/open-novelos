import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService structured outline proposal', () => {
  it('warns when the CURRENT arc is chapter-shaped', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    active[1].version.content_json.outlineUnits = [
      {
        stableId: 'CO-LV7-CH01',
        type: 'chapter',
        title: 'Chapter 1',
        order: 1,
      },
    ];
    records.listActiveDocuments.mockResolvedValue(active);

    const result = await service.createOutline(
      'project-1',
      'invalid-current-arc-map',
      {
        ...baseDto,
        outlineId: 'new-chapter-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          refinesFrom: [{ outlineId: 'outline-l1', stableId: 'CO-LV7-CH01' }],
          chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['chapter-1'] }],
        },
        outlineUnits: [
          {
            stableId: 'chapter-1',
            type: 'chapter',
            title: 'Chapter 1',
            order: 1,
          },
        ],
      } as never,
    );
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalled();
  });
  it('warns when the CURRENT arc outline is not chapter-ready', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    active[1].version.content_json.outlineSufficiency.readyForChapterMap = false;
    records.listActiveDocuments.mockResolvedValue(active);
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'outline-l1',
        versionId: 'outline-l1-version',
        status: 'APPROVED',
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [{ stableId: 'l1-root' }],
        },
      },
    ]);

    const result = await service.createOutline(
      'project-1',
      'chapter-map-before-ready',
      {
        ...baseDto,
        outlineId: 'new-chapter-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          refinesFrom: [{ outlineId: 'outline-l1', stableId: 'l1-root' }],
          chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['chapter-1'] }],
        },
        outlineUnits: [
          {
            stableId: 'chapter-1',
            type: 'chapter',
            title: 'Chapter 1',
            order: 1,
          },
        ],
      } as never,
    );
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'OUTLINE_NOT_READY_FOR_CHAPTER_MAP' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalled();
  });

  it('warns for a same-level chapter map below the L7 ceiling', async () => {
    const { service, records } = createService();

    const result = await service.createOutline(
      'project-1',
      'chapter-map-level-one',
      {
        ...baseDto,
        outlineId: 'new-chapter-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 1,
        contentJson: {
          ...baseDto.contentJson,
          chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['map-entry'] }],
        },
        outlineUnits: [
          {
            stableId: 'map-entry',
            type: 'event',
            title: 'Opening event',
            order: 1,
          },
        ],
      } as never,
    );
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'INVALID_REFINEMENT_LEVEL' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalled();
  });

  it('allows AI to propose a chapter map from an approved, chapter-ready CURRENT outline', async () => {
    const { service, records } = createService();
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'outline-l1',
        versionId: 'outline-l1-version',
        status: 'APPROVED',
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [{ stableId: 'l1-root' }],
        },
      },
    ]);

    await service.createOutline('project-1', 'chapter-map-after-ready', {
      ...baseDto,
      outlineId: 'new-chapter-map',
      outlineType: 'CHAPTER_OUTLINE',
      resolutionLevel: 2,
      contentJson: {
        ...baseDto.contentJson,
        refinesFrom: [{ outlineId: 'outline-l1', stableId: 'l1-root' }],
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['chapter-1'] }],
      },
      outlineUnits: [
        {
          stableId: 'chapter-1',
          type: 'chapter',
          title: 'Chapter 1',
          order: 1,
        },
      ],
    } as never);
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'CHAPTER_OUTLINE',
        contentJson: expect.objectContaining({
          sourceOutlineVersionId: 'outline-l1-version',
        }),
      }),
    );
  });

  it('allows an L7 chapter map to package the exact approved L7 arc without inventing L8', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    active[1].version.content_json = {
      resolutionLevel: 7,
      outlineSufficiency: {
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary:
          'AI says the L7 branch is ready for chapter packaging.',
      },
      outlineUnits: [
        {
          stableId: 'l7-beat',
          type: 'final_refinement',
          title: 'L7 beat',
          order: 1,
        },
      ],
    };
    records.listActiveDocuments.mockResolvedValue(active);
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: active[1].document.id,
        versionId: active[1].version.id,
        status: 'APPROVED',
        contentJson: active[1].version.content_json,
      },
    ]);

    await service.createOutline('project-1', 'chapter-map-l7-packaging', {
      ...baseDto,
      outlineId: 'chapter-map-l7',
      outlineType: 'CHAPTER_OUTLINE',
      resolutionLevel: 7,
      contentJson: {
        ...baseDto.contentJson,
        sourceOutlineVersionId: active[1].version.id,
        refinesFrom: [
          {
            outlineId: active[1].document.id,
            stableId: 'l7-beat',
            resolutionLevel: 7,
          },
        ],
        chapters: [{ chapterNumber: 7, outlineUnitStableIds: ['chapter-7'] }],
      },
      outlineUnits: [
        {
          stableId: 'chapter-7',
          type: 'chapter',
          title: 'Chapter 7',
          order: 1,
        },
      ],
    } as never);

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'CHAPTER_OUTLINE',
        contentJson: expect.objectContaining({
          resolutionLevel: 7,
          sourceOutlineVersionId: active[1].version.id,
          refinesFrom: [
            expect.objectContaining({
              stableId: 'l7-beat',
              sourceVersionId: active[1].version.id,
              resolutionLevel: 7,
            }),
          ],
        }),
      }),
    );
  });

  it('uses the exact selected current arc instead of the project-wide priority winner', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    active[1].document.metadata_json = { outlinePriority: 10 };
    const otherArc = structuredClone(active[1]);
    otherArc.document.id = 'outline-second';
    otherArc.document.slug = 'outline-second';
    otherArc.version.id = 'outline-second-version';
    otherArc.version.content_json.outlineUnits = [
      { stableId: 'second-root', type: 'arc', title: 'Second root', order: 1 },
    ];
    active.push(otherArc);
    records.listActiveDocuments.mockResolvedValue(active);
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: otherArc.document.id,
        versionId: otherArc.version.id,
        status: 'APPROVED',
        contentJson: otherArc.version.content_json,
      },
    ]);
    const chapterMap = {
      ...baseDto,
      outlineId: 'second-chapter-map',
      outlineType: 'CHAPTER_OUTLINE',
      resolutionLevel: 2,
      contentJson: {
        ...baseDto.contentJson,
        sourceOutlineVersionId: otherArc.version.id,
        refinesFrom: [
          { outlineId: otherArc.document.id, stableId: 'second-root' },
        ],
        chapters: [{ chapterNumber: 8, outlineUnitStableIds: ['chapter-8'] }],
      },
      outlineUnits: [
        {
          stableId: 'chapter-8',
          type: 'chapter',
          title: 'Chapter 8',
          order: 1,
        },
      ],
    };

    await service.createOutline(
      'project-1',
      'second-arc-chapter-map',
      chapterMap as never,
    );
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          sourceOutlineVersionId: otherArc.version.id,
        }),
      }),
    );

    records.createDocumentProposal.mockClear();
    const provisional = await service.createOutline(
      'project-1',
      'missing-second-arc-source',
      {
        ...chapterMap,
        contentJson: {
          ...chapterMap.contentJson,
          sourceOutlineVersionId: undefined,
        },
      } as never,
    );
    expect(provisional.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'CHAPTER_MAP_SOURCE_AMBIGUOUS' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.not.objectContaining({
          sourceOutlineVersionId: expect.anything(),
        }),
      }),
    );
  });
});
