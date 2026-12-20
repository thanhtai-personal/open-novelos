import { AdminCorrectionSynthesisService } from '@server/root/modules/admin/admin-correction-synthesis.service';
import { SkillSynthesisApprovalPolicy } from '@server/root/modules/admin/dto/create-skill-synthesis-run.dto';
import { SkillSynthesisReviewDecision } from '@server/root/modules/admin/dto/review-skill-synthesis-proposal.dto';

const bundle = {
  slug: 'stable-pov',
  name: 'stable-pov',
  description: 'Keep point of view stable.',
  instructionMd: '# Stable POV',
  category: 'POV',
  tags: ['pov'],
  retrieval: {
    schemaVersion: '1.0',
    name: 'stable-pov',
    indexing: { category: 'POV' },
  },
  sourceRef: 'skills/stable-pov/SKILL.md',
  sourceHash: 'hash',
};

function proposalResponse(publishRecommended: boolean, name = 'stable-pov') {
  return {
    proposalType: 'CREATE_SKILL',
    bundle: {
      name,
      description: 'Keep point of view stable.',
      instructionMd: '# Stable POV',
      indexing: {
        category: 'POV',
        keywords: ['pov'],
        triggerPhrases: ['fix point of view'],
        negativeTriggers: [],
        taskTypes: ['prose_revise'],
        writingFacets: ['viewpoint'],
      },
    },
    evidenceIds: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
    rationale: 'Repeated POV drift.',
    publishRecommended,
  };
}

function createSubject(approvalPolicy: 'MANUAL' | 'AI_ALLOWED' = 'MANUAL') {
  const auth = {
    requireAdmin: jest
      .fn()
      .mockResolvedValue({ id: 'admin-id', role: 'admin' }),
  };
  const data = {
    createSynthesisRun: jest.fn().mockResolvedValue({
      id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
      approval_policy: approvalPolicy,
      status: 'PENDING',
    }),
    getRunExperiences: jest.fn().mockResolvedValue([
      {
        id: 'fd6d0fcd-39ed-5021-a69d-5b7b190944a4',
        authorPrompt: 'Sửa POV.',
      },
    ]),
    assertEvidenceEligible: jest.fn().mockResolvedValue(undefined),
    updateRun: jest.fn().mockResolvedValue(undefined),
    insertProposals: jest
      .fn()
      .mockImplementation(
        (_runId: string, proposals: Array<Record<string, unknown>>) =>
          Promise.resolve(
            proposals.map((proposal, index) => ({
              id: `00000000-0000-4000-8000-00000000020${index}`,
              run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
              proposal_type: proposal.proposalType,
              proposed_bundle_json: proposal.bundle,
              evidence_json: proposal.evidenceIds,
              rationale: proposal.rationale,
              publish_recommended: proposal.publishRecommended,
              status: proposal.status,
              target_skill_id: proposal.targetSkillId,
              expected_skill_version: proposal.expectedVersion,
            })),
          ),
      ),
    audit: jest.fn().mockResolvedValue(undefined),
    getRun: jest
      .fn()
      .mockResolvedValue({ id: 'ad424f67-5512-52f3-9bde-8332e7e9825e' }),
    getProposal: jest.fn(),
    updateProposal: jest
      .fn()
      .mockImplementation((id: string, update: Record<string, unknown>) =>
        Promise.resolve({ id, ...update }),
      ),
    listProposals: jest.fn().mockResolvedValue([]),
    markRunCompletedWhenSettled: jest.fn().mockResolvedValue(undefined),
  };
  const ai = { execute: jest.fn() };
  const skills = {
    listActiveSystemSkills: jest.fn().mockResolvedValue([]),
    getActiveSystemSkill: jest.fn(),
    createVersion: jest
      .fn()
      .mockResolvedValue({ id: 'published-skill', version: 1 }),
  };
  const service = new AdminCorrectionSynthesisService(
    auth as never,
    data as never,
    ai as never,
    skills as never,
  );
  return { auth, data, ai, skills, service };
}

function runDto(approvalPolicy: SkillSynthesisApprovalPolicy) {
  return {
    experienceIds: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
    approvalPolicy,
    provider: 'openai' as const,
    mode: 'byok' as const,
    model: 'gpt-5-mini',
    apiKey: 'test-key',
    platformTermsAccepted: false,
  };
}

describe('AdminCorrectionSynthesisService', () => {
  it('freezes run inputs before AI execution and leaves manual proposals in draft', async () => {
    const { service, data, ai } = createSubject('MANUAL');
    ai.execute.mockResolvedValue({
      content: JSON.stringify({ proposals: [proposalResponse(true)] }),
    });

    await service.createRun(
      {} as never,
      runDto(SkillSynthesisApprovalPolicy.MANUAL),
    );

    expect(data.createSynthesisRun.mock.invocationCallOrder[0]).toBeLessThan(
      ai.execute.mock.invocationCallOrder[0],
    );
    expect(data.insertProposals).toHaveBeenCalledWith(
      'ad424f67-5512-52f3-9bde-8332e7e9825e',
      [expect.objectContaining({ status: 'DRAFT' })],
    );
  });

  it('publishes only AI-recommended proposals when the admin grants one-run authority', async () => {
    const { service, ai, skills } = createSubject('AI_ALLOWED');
    ai.execute.mockResolvedValue({
      content: JSON.stringify({
        proposals: [
          proposalResponse(true, 'stable-pov'),
          proposalResponse(false, 'dialogue-rhythm'),
        ],
      }),
    });

    await service.createRun(
      {} as never,
      runDto(SkillSynthesisApprovalPolicy.AI_ALLOWED),
    );

    expect(skills.createVersion).toHaveBeenCalledTimes(1);
    expect(skills.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: null,
        expectedVersion: 0,
        slug: 'stable-pov',
        actorId: 'admin-id',
      }),
    );
  });

  it('does not invoke a provider if all frozen evidence became ineligible', async () => {
    const { service, data, ai, skills } = createSubject();
    data.getRunExperiences.mockResolvedValue([]);

    await expect(
      service.createRun(
        {} as never,
        runDto(SkillSynthesisApprovalPolicy.MANUAL),
      ),
    ).rejects.toThrow('SYNTHESIS_NO_ELIGIBLE_EVIDENCE');

    expect(ai.execute).not.toHaveBeenCalled();
    expect(skills.listActiveSystemSkills).toHaveBeenCalledTimes(1);
    expect(data.updateRun).toHaveBeenLastCalledWith(
      'ad424f67-5512-52f3-9bde-8332e7e9825e',
      expect.objectContaining({
        status: 'FAILED',
        failure_code: 'AI_SYNTHESIS_FAILED',
      }),
    );
  });

  it('does not approve a proposal after its evidence project opts out', async () => {
    const { service, data, skills } = createSubject();
    data.getProposal.mockResolvedValue({
      id: '2126decf-edde-532e-88a6-5efa9578f3ca',
      run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
      proposal_type: 'CREATE_SKILL',
      target_skill_id: null,
      expected_skill_version: null,
      proposed_bundle_json: bundle,
      evidence_json: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
      status: 'DRAFT',
    });
    data.assertEvidenceEligible.mockRejectedValue(
      new Error('SYNTHESIS_EVIDENCE_PROJECT_OPTED_OUT'),
    );

    await expect(
      service.reviewProposal(
        {} as never,
        '2126decf-edde-532e-88a6-5efa9578f3ca',
        { decision: SkillSynthesisReviewDecision.APPROVE },
      ),
    ).rejects.toThrow('SYNTHESIS_EVIDENCE_PROJECT_OPTED_OUT');

    expect(data.updateProposal).not.toHaveBeenCalled();
    expect(skills.createVersion).not.toHaveBeenCalled();
  });

  it('marks stale improvements as conflicts without mutating the active skill', async () => {
    const { service, data, skills } = createSubject('MANUAL');
    data.getProposal.mockResolvedValue({
      id: '2126decf-edde-532e-88a6-5efa9578f3ca',
      run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
      proposal_type: 'IMPROVE_SKILL',
      target_skill_id: '1783b35d-9cf9-5e73-a08c-488539186e93',
      expected_skill_version: 2,
      proposed_bundle_json: bundle,
      evidence_json: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
      status: 'DRAFT',
    });
    skills.getActiveSystemSkill.mockResolvedValue({
      id: 'skill-v3',
      version: 3,
    });

    await service.reviewProposal(
      {} as never,
      '2126decf-edde-532e-88a6-5efa9578f3ca',
      {
        decision: SkillSynthesisReviewDecision.APPROVE,
        note: 'Publish.',
      },
    );

    expect(skills.createVersion).not.toHaveBeenCalled();
    expect(data.updateProposal).toHaveBeenCalledWith(
      '2126decf-edde-532e-88a6-5efa9578f3ca',
      expect.objectContaining({ status: 'CONFLICT' }),
    );
  });

  it('appends a new global skill version for an approved current improvement', async () => {
    const { service, data, skills } = createSubject('MANUAL');
    data.getProposal.mockResolvedValue({
      id: '2126decf-edde-532e-88a6-5efa9578f3ca',
      run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
      proposal_type: 'IMPROVE_SKILL',
      target_skill_id: '1783b35d-9cf9-5e73-a08c-488539186e93',
      expected_skill_version: 2,
      proposed_bundle_json: bundle,
      evidence_json: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
      status: 'DRAFT',
    });
    skills.getActiveSystemSkill.mockResolvedValue({
      id: '1783b35d-9cf9-5e73-a08c-488539186e93',
      version: 2,
    });
    skills.createVersion.mockResolvedValue({
      id: '8a0ea34b-86fa-5b9d-9583-9b9fb40c1976',
      version: 3,
    });

    const result = await service.reviewProposal(
      {} as never,
      '2126decf-edde-532e-88a6-5efa9578f3ca',
      {
        decision: SkillSynthesisReviewDecision.APPROVE,
        note: 'Publish improvement.',
      },
    );

    expect(skills.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        skillId: '1783b35d-9cf9-5e73-a08c-488539186e93',
        projectId: null,
        expectedVersion: 2,
        actorId: 'admin-id',
      }),
    );
    expect(result).toMatchObject({
      status: 'PUBLISHED',
      publishedSkillId: '8a0ea34b-86fa-5b9d-9583-9b9fb40c1976',
    });
  });

  it('approves no-change without publishing and keeps published review idempotent', async () => {
    const { service, data, skills } = createSubject('MANUAL');
    data.getProposal
      .mockResolvedValueOnce({
        id: 'd62d0a13-f7a7-5842-9364-62b752e0e744',
        run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
        proposal_type: 'NO_CHANGE',
        target_skill_id: null,
        expected_skill_version: null,
        proposed_bundle_json: null,
        evidence_json: ['fd6d0fcd-39ed-5021-a69d-5b7b190944a4'],
        status: 'DRAFT',
      })
      .mockResolvedValueOnce({
        id: 'fdb6da21-8dd5-515a-8e89-ce650123cafc',
        run_id: 'ad424f67-5512-52f3-9bde-8332e7e9825e',
        proposal_type: 'CREATE_SKILL',
        status: 'PUBLISHED',
        published_skill_id: 'published-skill',
      });

    const noChange = await service.reviewProposal(
      {} as never,
      'd62d0a13-f7a7-5842-9364-62b752e0e744',
      { decision: SkillSynthesisReviewDecision.APPROVE },
    );
    const replay = await service.reviewProposal(
      {} as never,
      'fdb6da21-8dd5-515a-8e89-ce650123cafc',
      { decision: SkillSynthesisReviewDecision.APPROVE },
    );

    expect(noChange.status).toBe('APPROVED');
    expect(replay).toMatchObject({
      status: 'PUBLISHED',
      publishedSkillId: 'published-skill',
    });
    expect(skills.createVersion).not.toHaveBeenCalled();
  });
});
