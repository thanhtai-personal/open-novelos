import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService structured outline proposal', () => {
  it('requires graph units for higher semantic levels even when stored as CHAPTER_OUTLINE', async () => {
    const { service, records } = createService();
    await expect(
      service.createOutline('project-1', 'outline-no-units', {
        ...baseDto,
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 5,
        outlineUnits: undefined,
        contentJson: {
          refinesFrom: [{ outlineId: 'l4-outline', stableId: 'l4-beat' }],
        },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('persists normalized explicit refinement references at the previous semantic level', async () => {
    const { service, records } = createService();
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'parent-document-id',
        versionId: 'parent-working-version-id',
        status: 'APPROVED',
        reviewId: null,
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [{ stableId: 'l1-root' }],
        },
      },
    ]);
    const dto = {
      ...baseDto,
      resolutionLevel: 2,
      contentJson: {
        canonCoverage: baseDto.contentJson.canonCoverage,
        chapterSpanEvidence: baseDto.contentJson.chapterSpanEvidence,
        refinesFrom: [{ outlineId: 'macro-outline', stableId: 'l1-root' }],
      },
    };

    await service.createOutline('project-1', 'outline-with-parent', dto);

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          resolutionLevel: 2,
          refinesFrom: [
            {
              outlineId: 'parent-document-id',
              stableId: 'l1-root',
              resolutionLevel: 1,
              sourceVersionId: 'parent-working-version-id',
            },
          ],
        }),
      }),
    );
  });

  it('resolves a refinement link to the current approved parent even when the supplied version is a stale proposal snapshot', async () => {
    const { service, records } = createService();
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'parent-document-id',
        versionId: 'parent-working-version-id',
        status: 'APPROVED',
        reviewId: null,
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [{ stableId: 'l1-root' }],
        },
      },
    ]);
    const dto = {
      ...baseDto,
      resolutionLevel: 2,
      contentJson: {
        canonCoverage: baseDto.contentJson.canonCoverage,
        chapterSpanEvidence: baseDto.contentJson.chapterSpanEvidence,
        // The proposal-snapshot id a client reads from the API
        // (contentVersionId) must never block resolution: the link resolves
        // by node identity to the parent's current approved version.
        refinesFrom: [
          {
            outlineId: 'macro-outline',
            stableId: 'l1-root',
            sourceVersionId: 'parent-proposal-snapshot-id',
          },
        ],
      },
    };

    const result = await service.createOutline(
      'project-1',
      'outline-stale-version-link',
      dto,
    );

    expect(result.warnings).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_PARENT_UNRESOLVED' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          refinesFrom: [
            {
              outlineId: 'parent-document-id',
              stableId: 'l1-root',
              resolutionLevel: 1,
              sourceVersionId: 'parent-working-version-id',
            },
          ],
        }),
      }),
    );
  });

  it('resolves a refinement link without any supplied version', async () => {
    const { service, records } = createService();
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'parent-document-id',
        versionId: 'parent-working-version-id',
        status: 'APPROVED',
        reviewId: null,
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [{ stableId: 'l1-root' }],
        },
      },
    ]);
    const dto = {
      ...baseDto,
      resolutionLevel: 2,
      contentJson: {
        canonCoverage: baseDto.contentJson.canonCoverage,
        chapterSpanEvidence: baseDto.contentJson.chapterSpanEvidence,
        refinesFrom: [{ outlineId: 'macro-outline', stableId: 'l1-root' }],
      },
    };

    await service.createOutline('project-1', 'outline-no-version-link', dto);

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          refinesFrom: [
            {
              outlineId: 'parent-document-id',
              stableId: 'l1-root',
              resolutionLevel: 1,
              sourceVersionId: 'parent-working-version-id',
            },
          ],
        }),
      }),
    );
  });

  it('warns on an outline reference without a real stable parent node', async () => {
    const { service, records } = createService();
    await expect(
      service.createOutline('project-1', 'outline-bad-parent', {
        ...baseDto,
        resolutionLevel: 2,
        contentJson: {
          refinesFrom: [
            { outlineId: 'missing-outline', stableId: 'missing-node' },
          ],
        },
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_PARENT_UNRESOLVED' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('warns on unit-local lineage at the wrong parent level', async () => {
    const { service, records } = createService();
    await expect(
      service.createOutline('project-1', 'outline-unit-bad-parent', {
        ...baseDto,
        resolutionLevel: 2,
        contentJson: {
          refinesFrom: [{ outlineId: 'macro-outline', stableId: 'l1-root' }],
        },
        outlineUnits: [
          {
            ...baseDto.outlineUnits[0],
            refinesFrom: [
              {
                outlineId: 'macro-outline',
                stableId: 'l1-root',
                resolutionLevel: 2,
              },
            ],
          },
        ],
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_LINEAGE_MISSING' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });
});
