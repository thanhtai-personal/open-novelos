import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';
import type { ActiveDocuments } from '@server/root/modules/story-workflow/story-world-state-projection.util';

describe('StoryProposalsService structured outline proposal', () => {
  it('rejects a chapter map whose refinement parent belongs to a different current arc', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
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
        outlineId: 'outline-l1',
        versionId: 'outline-l1-version',
        status: 'APPROVED',
        contentJson: active[1].version.content_json,
      },
    ]);

    await expect(
      service.createOutline('project-1', 'map-with-unrelated-source', {
        ...baseDto,
        outlineId: 'wrong-source-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          sourceOutlineVersionId: otherArc.version.id,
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
      } as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('requires every intermediate approved refinement to reach the selected arc', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    const otherArc = structuredClone(active[1]);
    otherArc.document.id = 'other-arc';
    otherArc.document.slug = 'other-arc';
    otherArc.version.id = 'other-arc-version';
    const intermediate = structuredClone(active[1]);
    intermediate.document.id = 'intermediate-arc';
    intermediate.document.slug = 'intermediate-arc';
    intermediate.version.id = 'intermediate-version';
    intermediate.version.content_json = {
      resolutionLevel: 2,
      outlineUnits: [
        {
          stableId: 'middle',
          type: 'arc',
          title: 'Middle',
          order: 1,
          refinesFrom: [
            {
              outlineId: 'outline-l1',
              stableId: 'l1-root',
              sourceVersionId: 'outline-l1-version',
              resolutionLevel: 1,
            },
          ],
        },
      ],
    };
    active.push(otherArc, intermediate);
    records.listActiveDocuments.mockResolvedValue(active);
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: intermediate.document.id,
        versionId: intermediate.version.id,
        status: 'APPROVED',
        contentJson: intermediate.version.content_json,
      },
    ]);
    const map = {
      ...baseDto,
      outlineId: 'deep-chapter-map',
      outlineType: 'CHAPTER_OUTLINE',
      resolutionLevel: 3,
      contentJson: {
        ...baseDto.contentJson,
        sourceOutlineVersionId: 'outline-l1-version',
        refinesFrom: [{ outlineId: 'intermediate-arc', stableId: 'middle' }],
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
    };

    await service.createOutline('project-1', 'valid-deep-map', map as never);
    expect(records.createDocumentProposal).toHaveBeenCalled();

    records.createDocumentProposal.mockClear();
    intermediate.version.content_json.outlineUnits[0].refinesFrom[0] = {
      outlineId: 'other-arc',
      stableId: 'l1-root',
      sourceVersionId: 'other-arc-version',
      resolutionLevel: 1,
    };
    await expect(
      service.createOutline('project-1', 'unrelated-deep-map', map as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('does not let one chapter-map unit override the document source with another arc', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    const otherArc = structuredClone(active[1]);
    otherArc.document.id = 'other-arc';
    otherArc.document.slug = 'other-arc';
    otherArc.version.id = 'other-arc-version';
    active.push(otherArc);
    records.listActiveDocuments.mockResolvedValue(active);
    records.listOutlineRefinementCandidates.mockImplementation(
      (_projectId, outlineId) =>
        Promise.resolve([
          {
            outlineId,
            versionId:
              outlineId === 'other-arc'
                ? 'other-arc-version'
                : 'outline-l1-version',
            status: 'APPROVED',
            contentJson: active.find(
              (row: ActiveDocuments[number]) => row.document.id === outlineId,
            )?.version.content_json,
          },
        ]),
    );

    await expect(
      service.createOutline('project-1', 'map-with-unrelated-unit', {
        ...baseDto,
        outlineId: 'mixed-chapter-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          sourceOutlineVersionId: 'outline-l1-version',
          refinesFrom: [{ outlineId: 'outline-l1', stableId: 'l1-root' }],
          chapters: [
            { chapterNumber: 1, outlineUnitStableIds: ['chapter-1'] },
            { chapterNumber: 2, outlineUnitStableIds: ['chapter-2'] },
          ],
        },
        outlineUnits: [
          {
            stableId: 'chapter-1',
            type: 'chapter',
            title: 'Chapter 1',
            order: 1,
          },
          {
            stableId: 'chapter-2',
            type: 'chapter',
            title: 'Chapter 2',
            order: 2,
            refinesFrom: [{ outlineId: 'other-arc', stableId: 'l1-root' }],
          },
        ],
      } as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('warns when a chapter map names an obsolete arc source version', async () => {
    const { service, records } = createService();

    const result = await service.createOutline(
      'project-1',
      'chapter-map-old-arc',
      {
        ...baseDto,
        outlineId: 'new-chapter-map',
        outlineType: 'CHAPTER_OUTLINE',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          sourceOutlineVersionId: 'old-arc-version',
          refinesFrom: [{ outlineId: 'outline-l1', stableId: 'l1-root' }],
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
        expect.objectContaining({ code: 'CHAPTER_MAP_SOURCE_STALE' }),
      ]),
    );
    expect(records.createDocumentProposal).toHaveBeenCalled();
  });

  it('warns when a draft refines a pending outline level', async () => {
    const { service, records } = createService();
    records.listOutlineRefinementCandidates.mockResolvedValue([
      {
        outlineId: 'level-1-owner',
        versionId: 'pending-level-1',
        status: 'PENDING_REVIEW',
        reviewId: 'review-1',
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [
            { stableId: 'l1-root', type: 'arc', title: 'Root', order: 1 },
          ],
        },
      },
    ]);

    await expect(
      service.createOutline('project-1', 'pending-parent', {
        ...baseDto,
        outlineId: 'level-2-owner',
        resolutionLevel: 2,
        contentJson: {
          ...baseDto.contentJson,
          refinesFrom: [{ outlineId: 'level-1-owner', stableId: 'l1-root' }],
        },
      } as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_PARENT_UNRESOLVED' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('requires a new outline owner when AI changes semantic level', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'outline-owner',
        slug: 'active-outline',
        sync_revision: 4,
        document_type: 'ARC_OUTLINE',
        metadata_json: {},
      },
      version: {
        id: 'level-1-version',
        status: 'APPROVED',
        content_json: {
          resolutionLevel: 1,
          outlineUnits: baseDto.outlineUnits,
        },
      },
    } as never);

    await expect(
      service.createOutline('project-1', 'same-owner-next-level', {
        ...baseDto,
        resolutionLevel: 2,
        baseVersionId: 'level-1-version',
        baseOwnerRevision: 4,
        contentJson: {
          ...baseDto.contentJson,
          refinesFrom: [{ outlineId: 'active-outline', stableId: 'arc-001' }],
        },
      } as never),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'OUTLINE_LEVEL_REQUIRES_NEW_NODE',
      }),
    });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('creates a new canon owner from an explicit sourcePath without guessing targetId', async () => {
    const { service, records, projects } = createService();

    await expect(
      service.createCanonDocument('project-1', 'canon-new-owner-1', {
        sourcePath: 'canon/03-world/monastic-lineages.md',
        title: 'Tiên môn và phong mạch',
        ownerScope: 'world-building',
        reason: 'Define the canonical sect and lineage model.',
        proposedContentMd: '# Tiên môn và phong mạch\n\nNội dung canon.',
        knowledgeVersion: 'kv_7',
      } as never),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });

    expect(records.findCanonDocumentTarget).toHaveBeenCalledWith(
      'project-1',
      'canon/03-world/monastic-lineages.md',
      'canon-03-world-monastic-lineages',
    );
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'CANON',
        slug: 'canon-03-world-monastic-lineages',
        baseVersionId: null,
        metadata: expect.objectContaining({
          sourcePath: 'canon/03-world/monastic-lineages.md',
          ownerScope: 'world-building',
        }),
      }),
    );
    expect(projects.claimIdempotency).toHaveBeenCalledWith(
      'project-1',
      'canon-new-owner-1',
      'createCanonDocumentProposal',
    );
  });
});
