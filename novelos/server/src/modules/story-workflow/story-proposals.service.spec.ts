import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('outline node skill provenance persistence', () => {
  it('plans per-unit declarations before saving and persists only against the returned proposal version', async () => {
    const { service, records, resources } = createService();
    const declarations = [
      {
        stableId: 'arc-001',
        skillId: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
        version: 3,
        usageStage: 'GENERATION' as const,
        appliedReported: true,
      },
      {
        stableId: 'phase-001',
        skillId: 'b60707fd-5f32-5459-ac41-249581fd4142',
        version: 1,
        usageStage: 'CRITIQUE' as const,
      },
    ];
    const rows = [
      {
        stableId: 'arc-001',
        skillId: declarations[0].skillId,
        skillName: 'Outline craft',
        skillVersion: 3,
        skillScope: 'GLOBAL',
        usageStage: 'GENERATION',
        usageStatus: 'APPLIED_REPORTED',
        evidenceRef: null,
        runId: 'run-1',
        usedAt: '2026-10-14T00:00:00Z',
      },
    ];
    resources.planOutlineNodeSkillProvenance.mockResolvedValue(rows);
    await service.createOutline('project-1', 'skill-provenance-proposal', {
      ...baseDto,
      nodeSkillProvenance: declarations,
    });
    expect(resources.planOutlineNodeSkillProvenance).toHaveBeenCalledWith(
      expect.objectContaining({
        unitIds: ['arc-001', 'phase-001'],
        declarations,
      }),
    );
    expect(
      resources.planOutlineNodeSkillProvenance.mock.invocationCallOrder[0],
    ).toBeLessThan(records.createDocumentProposal.mock.invocationCallOrder[0]);
    expect(resources.addOutlineNodeSkillProvenance).toHaveBeenCalledWith(
      'project-1',
      'version-1',
      rows,
    );
  });
});

describe('AI ARC outline causal-scope advisory', () => {
  it('warns about explicit thin causal scope without blocking draft creation', async () => {
    const { service, records } = createService();
    await expect(
      service.createOutline('project-1', 'too-small-outline-node', {
        ...baseDto,
        contentJson: {
          ...baseDto.contentJson,
          chapterSpanEvidence: [
            { stableId: 'one-scene', scopeAssessment: 'THIN' },
          ],
        },
        outlineUnits: [
          {
            stableId: 'one-scene',
            type: 'sequence',
            title: 'Only the hand through a screen',
            order: 1,
          },
        ],
      } as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'OUTLINE_SCOPE_THIN',
          severity: 'ADVISORY',
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('keeps two-chapter Scrum maps independent from the ARC scope floor', async () => {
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
    await service.createOutline('project-1', 'partial-scrum-chapter-map', {
      ...baseDto,
      outlineId: 'new-scrum-map',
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
          title: 'First sprint chapter',
          order: 1,
        },
      ],
    } as never);
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });
});
