import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService structured outline proposal', () => {
  it('accepts the selected routing anchor without requiring every routing index', async () => {
    const { service, records } = createService();
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'canon-readme',
          sync_revision: 7,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'canon-readme-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          content_json: null,
        },
      },
      {
        document: {
          id: 'source-index',
          sync_revision: 9,
          document_type: 'CANON',
          slug: 'source-index',
          title: 'Source index',
          metadata_json: { sourcePath: 'canon/INDEX_TRA_CUU_SOURCE.md' },
        },
        version: {
          id: 'source-index-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          content_json: null,
        },
      },
      {
        document: {
          id: 'outline-readme',
          sync_revision: 4,
          document_type: 'CANON',
          slug: 'outline-readme',
          title: 'Outline routing',
          metadata_json: { sourcePath: 'canon/05-dan-y/README.md' },
        },
        version: {
          id: 'outline-readme-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          content_json: null,
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-budgeted-routing', {
        ...baseDto,
        contentJson: {
          ...baseDto.contentJson,
          canonCoverage: {
            ...baseDto.contentJson.canonCoverage,
            routingSources: [
              {
                id: 'source-index',
                sourcePath: 'canon/INDEX_TRA_CUU_SOURCE.md',
                baseVersionId: 'source-index-version',
                baseOwnerRevision: 9,
              },
            ],
          },
        },
      }),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });
  });

  it('warns when a manifest omits an owner required by the active graph', async () => {
    const { service, records, graphPlanner } = createService();
    records.listActiveDocuments.mockResolvedValue([
      ...(await records.listActiveDocuments()),
      {
        document: {
          id: 'graph-owner',
          sync_revision: 4,
          document_type: 'CANON',
          slug: 'graph-owner',
          title: 'Graph owner',
          metadata_json: { sourcePath: 'canon/graph-owner.md' },
        },
        version: {
          id: 'graph-owner-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          content_json: null,
        },
      },
    ] as never);
    graphPlanner.plan.mockResolvedValue({
      policyVersion: 1,
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-9',
      graphKnowledgeVersion: 'kv_7',
      anchorNodeIds: ['outline-node'],
      requiredEdgeIds: ['outline-owner-edge'],
      requiredOwners: [
        {
          ownerId: 'graph-owner',
          ownerType: 'DOCUMENT',
          sourcePath: 'canon/graph-owner.md',
          baseVersionId: 'graph-owner-version',
          baseOwnerRevision: 4,
          nodeIds: ['canon-node'],
        },
      ],
      recommendedOwners: [],
      unresolvedRequiredSourcePaths: [],
      deferredNodeCount: 0,
      coverageComplete: true,
    });

    await expect(
      service.createOutline('project-1', 'outline-graph-omission', {
        ...baseDto,
        contentJson: {
          ...baseDto.contentJson,
          canonCoverage: {
            ...baseDto.contentJson.canonCoverage,
            graphEvidence: {
              snapshotId: 'snapshot-9',
              anchorNodeIds: ['outline-node'],
              requiredEdgeIds: ['outline-owner-edge'],
              requiredOwnerIds: [],
            },
          },
        },
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'GRAPH_COVERAGE_INCOMPLETE' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('warns when a required owner snapshot changed revision', async () => {
    const { service, records } = createService();
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 7,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
      {
        document: {
          id: 'character-owner',
          sync_revision: 12,
          document_type: 'CHARACTER_REFERENCE',
          slug: 'hero',
          title: 'Hero',
          metadata_json: { sourcePath: 'characters/hero.md' },
        },
        version: {
          id: 'character-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-stale-owner', {
        ...baseDto,
        contentJson: {
          ...baseDto.contentJson,
          canonCoverage: {
            ...baseDto.contentJson.canonCoverage,
            requiredOwnerIds: ['character-owner'],
            retrievedOwnerIds: ['character-owner'],
            ownerSnapshots: [
              {
                ownerId: 'character-owner',
                baseVersionId: 'character-version',
                baseOwnerRevision: 11,
              },
            ],
          },
        },
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'CANON_COVERAGE_STALE' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('rejects an outline without an explicit semantic resolution level', async () => {
    const { service, records } = createService();

    await expect(
      service.createOutline('project-1', 'outline-no-level', {
        ...baseDto,
        resolutionLevel: undefined,
      } as never),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'OUTLINE_LEVEL_SEMANTIC_MISMATCH',
      }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('warns about chapter-scale execution details inside a Level 1 proposal', async () => {
    const { service, records } = createService();

    await expect(
      service.createOutline('project-1', 'outline-overflow-l1', {
        ...baseDto,
        contentMd:
          'Chương 12: nhân vật nhận 3 lô linh thạch rồi đánh đối thủ ở vòng 2.',
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'OUTLINE_RESOLUTION_OVERFLOW',
          details: expect.objectContaining({
            resolutionLevel: 1,
            suggestedResolutionLevel: 2,
          }),
        }),
      ]),
    });

    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('rejects an ARC_OUTLINE without structured semantic units', async () => {
    const { service, records } = createService();

    await expect(
      service.createOutline('project-1', 'outline-1', {
        ...baseDto,
        outlineUnits: undefined,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('persists semantic units and a source owner path with the Markdown companion', async () => {
    const { service, records } = createService();

    await service.createOutline('project-1', 'outline-2', baseDto);

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'ARC_OUTLINE',
        contentMd: baseDto.contentMd,
        contentJson: {
          resolutionLevel: 1,
          resolutionName: 'macro_story_direction',
          resolutionPolicyVersion: 3,
          canonCoverage: baseDto.contentJson.canonCoverage,
          chapterSpanEvidence: baseDto.contentJson.chapterSpanEvidence,
          outlineUnits: [
            { ...baseDto.outlineUnits[0], parentId: null },
            baseDto.outlineUnits[1],
          ],
          outlineDepth: 2,
        },
        metadata: expect.objectContaining({
          externalId: 'active-outline',
          sourcePath: expect.stringMatching(/^outlines\/.+\.md$/u),
        }),
      }),
    );
  });

  it('warns on L2 proposals that omit explicit cross-level lineage', async () => {
    const { service, records } = createService();

    await expect(
      service.createOutline('project-1', 'outline-no-parent', {
        ...baseDto,
        resolutionLevel: 2,
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_LINEAGE_MISSING' }),
      ]),
    });

    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'active-outline',
    );
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });
});
