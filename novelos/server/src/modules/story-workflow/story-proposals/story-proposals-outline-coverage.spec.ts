import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService structured outline proposal', () => {
  it('rejects a canon document proposal when the sourcePath or canonical slug is already owned', async () => {
    const { service, records } = createService();
    records.findCanonDocumentTarget.mockResolvedValue({
      document: {
        id: 'existing-canon',
        slug: 'canon-03-world-monastic-lineages',
        current_active_version_id: 'current-version-id',
      },
    } as never);

    await expect(
      service.createCanonDocument('project-1', 'canon-collision', {
        sourcePath: 'canon/03-world/monastic-lineages.md',
        title: 'Duplicate owner',
        reason: 'Try to create duplicate canon',
        proposedContentMd: '# Duplicate',
        knowledgeVersion: 'kv_7',
      } as never),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'CANON_DOCUMENT_TARGET_CONFLICT',
        details: expect.objectContaining({
          existingDocumentId: 'existing-canon',
          requiredNextAction:
            'read the existing canon owner and use createCanonProposal to revise it',
        }),
      }),
    });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('validates an outline candidate without creating a proposal or idempotency record', async () => {
    const { service, projects, records } = createService();

    await expect(
      service.validateOutlineCandidate('project-1', baseDto as never),
    ).resolves.toMatchObject({
      valid: true,
      resolutionLevel: 1,
      documentType: 'ARC_OUTLINE',
    });

    expect(projects.claimIdempotency).not.toHaveBeenCalled();
    expect(projects.completeIdempotency).not.toHaveBeenCalled();
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('keeps a deeper outline draft reviewable when node lineage is missing', async () => {
    const { service, records } = createService();
    const candidate = {
      ...baseDto,
      outlineId: 'partial-l2',
      resolutionLevel: 2,
      outlineUnits: [
        {
          stableId: 'l2-turn',
          type: 'arc',
          title: 'A new choice',
          order: 1,
          summary: 'The protagonist accepts a costly offer.',
        },
      ],
    };

    const validation = await service.validateOutlineCandidate(
      'project-1',
      candidate as never,
    );
    expect(validation).toMatchObject({
      valid: true,
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'REFINEMENT_LINEAGE_MISSING',
          severity: 'WARNING',
        }),
      ]),
    });
    await expect(
      service.createOutline('project-1', 'partial-l2', candidate as never),
    ).resolves.toMatchObject({
      status: 'PENDING_REVIEW',
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'REFINEMENT_LINEAGE_MISSING' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          creativeDiagnostics: expect.arrayContaining([
            expect.objectContaining({ code: 'REFINEMENT_LINEAGE_MISSING' }),
          ]),
        }),
      }),
    );
  });

  it('does not project document-level lineage onto each L2 unit', async () => {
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
    const candidate = {
      ...baseDto,
      resolutionLevel: 2,
      contentJson: {
        ...baseDto.contentJson,
        refinesFrom: [{ outlineId: 'outline-l1', stableId: 'l1-root' }],
      },
      outlineUnits: [
        { stableId: 'choice-a', type: 'arc', title: 'Choice A', order: 1 },
        { stableId: 'choice-b', type: 'arc', title: 'Choice B', order: 2 },
      ],
    };

    const result = await service.createOutline(
      'project-1',
      'document-only-lineage',
      candidate as never,
    );
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'REFINEMENT_UNIT_LINEAGE_MISSING',
          details: { stableId: 'choice-a' },
        }),
        expect.objectContaining({
          code: 'REFINEMENT_UNIT_LINEAGE_MISSING',
          details: { stableId: 'choice-b' },
        }),
      ]),
    );
    expect(
      records.createDocumentProposal.mock.calls[0][0].contentJson.outlineUnits,
    ).toEqual([
      expect.objectContaining({ stableId: 'choice-a', refinesFrom: [] }),
      expect.objectContaining({ stableId: 'choice-b', refinesFrom: [] }),
    ]);
  });

  it('preserves unresolved reference declarations and warns without inventing an edge', async () => {
    const { service, records, graphPlanner } = createService();
    graphPlanner.resolveOutlineReferences.mockResolvedValue({
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-7',
      references: [],
      issues: [
        {
          code: 'GRAPH_REFERENCE_NOT_FOUND',
          referenceIndex: 0,
          message:
            'The referenced graph node does not exist in the active snapshot.',
        },
      ],
    });
    const candidate = {
      ...baseDto,
      outlineUnits: [
        {
          stableId: 'arc-001',
          type: 'arc',
          title: 'The turn',
          order: 1,
          references: [
            {
              type: 'CHARACTER',
              ownerId: 'missing-owner',
              graphNodeId: 'fake-node',
              graphSnapshotId: 'stale-snapshot',
            },
          ],
        },
      ],
    };

    const result = await service.createOutline(
      'project-1',
      'unresolved-ref',
      candidate as never,
    );
    expect(result).toMatchObject({
      warnings: [
        expect.objectContaining({
          code: 'GRAPH_REFERENCE_NOT_FOUND',
          severity: 'WARNING',
        }),
      ],
    });
    const saved = records.createDocumentProposal.mock.calls[0][0].contentJson;
    expect(saved.outlineUnits[0].references[0]).toMatchObject({
      type: 'CHARACTER',
      ownerId: 'missing-owner',
      graphNodeId: 'fake-node',
      resolutionState: 'UNVERIFIED',
    });
    expect(saved.outlineUnits[0].references[0].graphSnapshotId).toBeUndefined();
  });

  it('uses current session read receipts and persists resolved graph links for an AI outline', async () => {
    const { service, projects, records, graphPlanner } = createService();
    const heroOwner = {
      document: {
        id: 'hero-owner',
        sync_revision: 11,
        document_type: 'CHARACTER_REFERENCE',
        slug: 'hero',
        title: 'Hero',
        metadata_json: { sourcePath: 'characters/hero.md' },
      },
      version: { id: 'hero-version', version_number: 1, status: 'APPROVED' },
    };
    records.listActiveDocuments.mockResolvedValue([
      ...(await records.listActiveDocuments()),
      heroOwner,
    ] as never);
    projects.listGptReadReceipts.mockResolvedValue([
      {
        story_target_type: 'DOCUMENT',
        story_target_id: 'routing-document',
        payload_json: {
          baseVersionId: 'routing-version',
          baseOwnerRevision: 7,
        },
      },
      {
        story_target_type: 'DOCUMENT',
        story_target_id: 'hero-owner',
        payload_json: { baseVersionId: 'hero-version', baseOwnerRevision: 11 },
      },
    ] as never);
    graphPlanner.resolveOutlineReferences.mockResolvedValue({
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-7',
      issues: [],
      references: [
        {
          type: 'CHARACTER',
          id: 'hero-node',
          graphNodeId: 'hero-node',
          graphSnapshotId: 'snapshot-7',
          ownerId: 'hero-owner',
          ownerType: 'DOCUMENT',
          ownerSourcePath: 'characters/hero.md',
          ownerVersionId: 'hero-version',
          ownerRevision: 11,
          targetKind: 'character',
        },
      ],
    });
    graphPlanner.plan.mockResolvedValue({
      policyVersion: 1,
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-7',
      graphKnowledgeVersion: 'kv_7',
      anchorNodeIds: ['hero-node'],
      requiredEdgeIds: [],
      requiredOwners: [],
      recommendedOwners: [],
      unresolvedRequiredSourcePaths: [],
      deferredNodeCount: 0,
      coverageComplete: true,
    });

    const candidate = {
      ...baseDto,
      contentJson: {
        chapterSpanEvidence: baseDto.contentJson.chapterSpanEvidence,
      },
      outlineUnits: [
        {
          stableId: 'arc-001',
          type: 'milestone',
          title: 'The hero crosses the gate',
          order: 1,
          summary: 'The crossing commits the hero to the new conflict.',
          references: [{ type: 'CHARACTER', ownerId: 'hero-owner' }],
        },
      ],
    };
    const readSession = {
      chatSessionHash: 'session-hash',
      oauthClientId: 'client-1',
    };

    const validation = await service.validateOutlineCandidate(
      'project-1',
      candidate as never,
      readSession,
    );
    expect(validation).toEqual(expect.objectContaining({ valid: true }));

    expect(projects.listGptReadReceipts).toHaveBeenCalledWith(
      'project-1',
      readSession,
    );
    expect(records.createDocumentProposal).not.toHaveBeenCalled();

    await service.createOutline(
      'project-1',
      'session-evidence-outline',
      candidate as never,
      readSession,
    );

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          canonCoverage: expect.objectContaining({
            routingRequired: false,
            routingRead: false,
            coverageComplete: true,
            requiredOwnerIds: ['hero-owner'],
            retrievedOwnerIds: ['hero-owner'],
          }),
          outlineGraphLinksPolicyVersion: 1,
          outlineUnits: [
            expect.objectContaining({
              stableId: 'arc-001',
              references: [
                expect.objectContaining({
                  id: 'hero-node',
                  graphNodeId: 'hero-node',
                  ownerId: 'hero-owner',
                }),
              ],
            }),
          ],
        }),
      }),
    );
  });
});
