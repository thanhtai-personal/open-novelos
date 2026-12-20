import {
  executeOutlineEngineeringChecks,
  planOutlineSkillProvenance,
} from '@server/root/modules/story-workflow/story-skill-provenance.policy';

const skills = [
  {
    id: 'skill-a',
    name: 'Outline craft',
    version: 2,
    resource_scope: 'GLOBAL',
  },
  {
    id: 'skill-b',
    name: 'Faction craft',
    version: 1,
    resource_scope: 'PROJECT',
  },
];

describe('outline skill provenance', () => {
  it('assigns multiple skills to their declared nodes and keeps a read distinct from a report', () => {
    const rows = planOutlineSkillProvenance({
      unitIds: ['l2-a', 'l2-b'],
      declarations: [
        {
          stableId: 'l2-a',
          skillId: 'skill-a',
          version: 2,
          usageStage: 'GENERATION',
          appliedReported: true,
        },
        {
          stableId: 'l2-a',
          skillId: 'skill-b',
          version: 1,
          usageStage: 'GENERATION',
        },
        {
          stableId: 'l2-b',
          skillId: 'skill-b',
          version: 1,
          usageStage: 'REVISION',
          appliedReported: true,
        },
      ],
      skills,
      reads: [
        {
          skill_id: 'skill-a',
          skill_version: 2,
          read_at: '2026-10-14T01:00:00Z',
        },
        {
          skill_id: 'skill-b',
          skill_version: 1,
          read_at: '2026-10-14T01:01:00Z',
        },
      ],
      readScope: {
        projectId: 'project-1',
        userId: 'author-1',
        oauthClientId: 'client-1',
        chatSessionHash: 'session-1',
      },
      runId: 'run-1',
    });
    expect(
      rows
        .filter((row) => row.stableId === 'l2-a')
        .map((row) => [row.skillId, row.usageStatus]),
    ).toEqual([
      ['skill-a', 'LOADED'],
      ['skill-a', 'APPLIED_REPORTED'],
      ['skill-b', 'LOADED'],
    ]);
    expect(
      rows
        .filter((row) => row.stableId === 'l2-b')
        .map((row) => [row.skillId, row.usageStatus]),
    ).toEqual([
      ['skill-b', 'LOADED'],
      ['skill-b', 'APPLIED_REPORTED'],
    ]);
    expect(rows.some((row) => row.usageStatus === 'EXECUTED')).toBe(false);
  });

  it('never turns an unverified read claim into LOADED', () => {
    const rows = planOutlineSkillProvenance({
      unitIds: ['l2-a'],
      declarations: [
        {
          stableId: 'l2-a',
          skillId: 'skill-a',
          version: 2,
          usageStage: 'GENERATION',
          appliedReported: true,
        },
      ],
      skills,
      reads: [],
      runId: 'run-2',
    });
    expect(rows.map((row) => row.usageStatus)).toEqual(['APPLIED_REPORTED']);
  });

  it('rejects a skill linked to an absent unit or wrong version', () => {
    const input = { unitIds: ['l2-a'], skills, reads: [], runId: 'run-3' };
    expect(() =>
      planOutlineSkillProvenance({
        ...input,
        declarations: [
          {
            stableId: 'l2-b',
            skillId: 'skill-a',
            version: 2,
            usageStage: 'GENERATION' as const,
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      planOutlineSkillProvenance({
        ...input,
        declarations: [
          {
            stableId: 'l2-a',
            skillId: 'skill-a',
            version: 3,
            usageStage: 'GENERATION' as const,
          },
        ],
      }),
    ).toThrow();
  });

  it('records EXECUTED only when the named outline engineering validator actually runs', () => {
    const declarations = [
      {
        stableId: 'l2-a',
        skillId: 'skill-a',
        version: 2,
        usageStage: 'VALIDATION',
      },
      {
        stableId: 'l2-a',
        skillId: 'skill-b',
        version: 1,
        usageStage: 'VALIDATION',
      },
    ] as const;
    const executed = executeOutlineEngineeringChecks({
      declarations: [...declarations],
      skills: [
        { ...skills[0], name: 'novelos-outline-engineering' },
        skills[1],
      ],
      runId: 'run-4',
      documentType: 'ARC_OUTLINE',
      resolutionLevel: 2,
      units: [{ stableId: 'l2-a', title: 'Arc A', type: 'arc', order: 1 }],
    });
    expect(executed).toHaveLength(1);
    expect(executed[0]).toMatchObject({
      skillId: 'skill-a',
      usageStatus: 'EXECUTED',
      usageStage: 'VALIDATION',
      evidence: { validator: 'outline-engineering-structure-v1' },
    });
    expect(executed[0].evidenceRef).toMatch(/^outline-check:/u);
  });
});
