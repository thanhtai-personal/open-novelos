import {
  createService,
  baseDto,
  chapterDto,
  proseReviewForText,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('keeps machine-facing outline graph fields intact on an outline prose revision', async () => {
    const { service, records, resources } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'outline-document',
        sync_revision: 9,
        document_type: 'ARC_OUTLINE',
        slug: 'arc-outline',
        metadata_json: { graphId: 'graph-7' },
      },
      version: {
        id: 'outline-version',
        version_number: 4,
        content_json: {
          resolutionLevel: 1,
          outlineUnits: [
            {
              stableId: 'arc-root',
              type: 'arc',
              title: 'Story direction',
              order: 1,
            },
          ],
        },
      },
    } as never);
    const contentJson = {
      stableId: 'arc-root',
      resolutionLevel: 1,
      chapterSpanEvidence: [baseDto.contentJson.chapterSpanEvidence[0]].map(
        (item) => ({ ...item, stableId: 'arc-root' }),
      ),
      canonCoverage: baseDto.contentJson.canonCoverage,
      outlineUnits: [
        {
          stableId: 'arc-root',
          type: 'arc',
          title: 'Qua cửa đá',
          order: 1,
          objective: 'Find the path',
          conflict: 'The gate is sealed',
          stateChange: 'He accepts help',
        },
      ],
    };

    await service.createRevision('project-1', 'outline-prose-revision', {
      targetDocumentId: 'outline-document',
      title: 'A story-facing title',
      contentMd: 'Những dấu khắc dẫn hắn tới cánh cửa đá đã khóa.',
      contentJson,
      summary: 'Rewrite only the visible prose.',
      baseVersionId: 'outline-version',
      baseOwnerRevision: 9,
      knowledgeVersion: 'kv_7',
      usedResources: {
        skills: [{ id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392', version: 3 }],
      },
    });

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'ARC_OUTLINE',
        contentMd: 'Những dấu khắc dẫn hắn tới cánh cửa đá đã khóa.',
        contentJson: expect.objectContaining({
          stableId: 'arc-root',
          resolutionLevel: 1,
          canonCoverage: baseDto.contentJson.canonCoverage,
          outlineUnits: [
            expect.objectContaining({
              stableId: 'arc-root',
              type: 'arc',
              title: 'Qua cửa đá',
              order: 1,
            }),
          ],
        }),
        reviewType: 'OUTLINE_PROPOSAL',
        metadata: expect.objectContaining({ graphId: 'graph-7' }),
      }),
    );
    expect(resources.attachValidatedUsage).toHaveBeenCalledWith(
      'project-1',
      'DOCUMENT_VERSION',
      'version-1',
      { skills: [{ id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392', version: 3 }] },
    );
  });

  it('does not let the generic revision path change an outline semantic level', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'outline-document',
        sync_revision: 9,
        document_type: 'ARC_OUTLINE',
        slug: 'arc-outline',
        metadata_json: {},
      },
      version: {
        id: 'outline-version',
        version_number: 4,
        content_json: {
          resolutionLevel: 1,
          outlineUnits: [
            { stableId: 'arc-root', type: 'arc', title: 'Root', order: 1 },
          ],
        },
      },
    } as never);

    await expect(
      service.createRevision('project-1', 'outline-level-jump', {
        targetDocumentId: 'outline-document',
        title: 'Illegal level jump',
        contentMd: 'Attempt to turn the same owner into L7.',
        contentJson: {
          resolutionLevel: 7,
          outlineUnits: [
            { stableId: 'l7-node', type: 'arc', title: 'L7', order: 1 },
          ],
        },
        summary: 'Invalid level change.',
        baseVersionId: 'outline-version',
        baseOwnerRevision: 9,
        knowledgeVersion: 'kv_7',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'OUTLINE_LEVEL_REQUIRES_NEW_NODE',
      }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('rejects malformed lineage supplied on a chapter revision', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'chapter-document',
        sync_revision: 8,
        document_type: 'CHAPTER',
        slug: 'chapter-4',
        metadata_json: { chapterNumber: 4 },
      },
      version: { id: 'chapter-version', version_number: 2, content_json: {} },
    } as never);

    await expect(
      service.createRevision('project-1', 'chapter-revision-invalid-lineage', {
        targetDocumentId: 'chapter-document',
        title: 'Chapter 4 revision',
        contentMd: 'Revised chapter prose.',
        contentJson: { outlineLineage: { level8: ['invalid'] } },
        summary: 'Clarify the beat.',
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 8,
        knowledgeVersion: 'kv_7',
        worldDelta: chapterDto.worldDelta,
        proseReview: proseReviewForText('Revised chapter prose.'),
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
      }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('creates a reviewable project motif before an outline links it', async () => {
    const { service, records } = createService();

    await expect(
      service.createMotif('project-1', 'motif-proposal', {
        name: 'Sealed promise',
        summary: 'A promise whose delayed cost returns at the arc turn.',
        category: 'MYSTERY',
        tags: ['promise'],
        applicableContexts: ['outline'],
      }),
    ).resolves.toMatchObject({
      motifId: 'motif-id',
      reviewId: 'motif-review-id',
      status: 'PENDING_REVIEW',
    });

    expect(records.createMotifProposal).toHaveBeenCalledWith({
      projectId: 'project-1',
      sourceKey: 'motif.sealed-promise',
      sourceRef: 'motifs/sealed-promise.md',
      name: 'Sealed promise',
      summary: 'A promise whose delayed cost returns at the arc turn.',
      descriptionMd: undefined,
      category: 'MYSTERY',
      tags: ['promise'],
      applicableContexts: ['outline'],
      avoidContexts: undefined,
    });
  });

  it('creates a project motif as active craft material without a review', async () => {
    const { service, records, projects } = createService();

    const created = await service.createProjectMotif(
      'project-1',
      'project-motif-1',
      {
        name: 'Sealed promise',
        summary: 'A delayed promise payoff.',
        category: 'MYSTERY',
      },
    );
    expect(created).toMatchObject({ motifId: 'motif-id', status: 'ACTIVE' });
    expect(created).not.toHaveProperty('reviewId');

    expect(records.createProjectMotif).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        sourceKey: 'motif.sealed-promise',
        sourceRef: 'motifs/sealed-promise.md',
      }),
    );
    expect(records.createMotifProposal).not.toHaveBeenCalled();
    expect(projects.auditGpt).toHaveBeenCalledWith(
      'project-1',
      'story.gpt.project-motif.create',
      'MOTIF',
      'motif-id',
      expect.objectContaining({ status: 'ACTIVE' }),
    );
  });
});
