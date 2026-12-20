import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AdminSkillsDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-skills.data-access';
import {
  AdminCorrectionLearningDataAccess,
  type SkillSynthesisProposalRow,
  type SkillSynthesisRunRow,
} from '@server/root/modules/admin/infrastructure/data-access/admin-correction-learning.data-access';
import {
  CreateSkillSynthesisRunDto,
  SkillSynthesisApprovalPolicy,
} from '@server/root/modules/admin/dto/create-skill-synthesis-run.dto';
import {
  ReviewSkillSynthesisProposalDto,
  SkillSynthesisReviewDecision,
} from '@server/root/modules/admin/dto/review-skill-synthesis-proposal.dto';
import {
  buildSynthesisPrompt,
  parseSynthesisProposals,
} from '@server/root/modules/admin/correction-learning-synthesis.util';
import { AiExecutionService } from '@server/root/modules/ai/ai-execution.service';

@Injectable()
export class AdminCorrectionSynthesisService {
  constructor(
    private readonly auth: AuthService,
    private readonly data: AdminCorrectionLearningDataAccess,
    private readonly ai: AiExecutionService,
    private readonly skills: AdminSkillsDataAccess,
  ) {}

  async createRun(request: Request, dto: CreateSkillSynthesisRunDto) {
    const actor = await this.auth.requireAdmin(request);
    const run = await this.data.createSynthesisRun({
      requestedByUserId: actor.id,
      experienceIds: dto.experienceIds,
      selection: { experienceIds: dto.experienceIds },
      provider: dto.provider,
      model: dto.model.trim(),
      executionMode: dto.mode,
      billingProjectId: dto.billingProjectId ?? null,
      approvalPolicy: dto.approvalPolicy,
    });
    if (dto.approvalPolicy === SkillSynthesisApprovalPolicy.AI_ALLOWED) {
      await this.data.audit(
        actor.id,
        'correction_learning.ai_authority_granted',
        run.id,
        { runId: run.id, experienceIds: dto.experienceIds },
      );
    }

    await this.data.updateRun(run.id, {
      status: 'RUNNING',
      failure_code: null,
    });
    try {
      const [evidence, activeSkills] = await Promise.all([
        this.data.getRunExperiences(run.id),
        this.skills.listActiveSystemSkills(),
      ]);
      const allowedEvidenceIds = new Set(evidence.map((item) => item.id));
      if (!evidence.length) {
        throw new BadRequestException('SYNTHESIS_NO_ELIGIBLE_EVIDENCE');
      }
      const activeSkillsForPrompt = activeSkills.map((skill) => ({
        id: skill.id,
        slug: skill.slug,
        version: skill.version,
        description: skill.description,
        instructionMd: skill.instruction_md ?? '',
        retrieval: skill.retrieval_json,
      }));
      const result = await this.ai.execute(request, {
        ...(dto.mode === 'platform_credits' && dto.billingProjectId
          ? { projectId: dto.billingProjectId }
          : {}),
        requestId: `correction-synthesis:${run.id}`,
        provider: dto.provider,
        mode: dto.mode,
        model: dto.model,
        message:
          'Analyze the bounded private correction evidence and return only the requested synthesis JSON.',
        context: buildSynthesisPrompt(evidence, activeSkillsForPrompt),
        ...(dto.apiKey ? { apiKey: dto.apiKey } : {}),
        ...(dto.endpoint ? { endpoint: dto.endpoint } : {}),
        platformTermsAccepted: dto.platformTermsAccepted,
      });
      const proposals = parseSynthesisProposals(result.content);
      const activeSkillVersions = new Map(
        activeSkills.map((skill) => [skill.id, skill.version]),
      );
      for (const proposal of proposals) {
        if (proposal.evidenceIds.some((id) => !allowedEvidenceIds.has(id))) {
          throw new Error(
            'INVALID_SYNTHESIS_PROPOSAL: evidence is outside the frozen run',
          );
        }
        if (
          proposal.proposalType === 'IMPROVE_SKILL' &&
          activeSkillVersions.get(proposal.targetSkillId!) !==
            proposal.expectedVersion
        ) {
          throw new Error(
            'INVALID_SYNTHESIS_PROPOSAL: target skill is not the frozen active version',
          );
        }
      }
      await this.data.assertEvidenceEligible(evidence.map((item) => item.id));
      const stored = await this.data.insertProposals(
        run.id,
        proposals.map((proposal) => ({
          ...proposal,
          status: 'DRAFT' as const,
        })),
      );

      if (dto.approvalPolicy === SkillSynthesisApprovalPolicy.AI_ALLOWED) {
        for (const proposal of stored.filter(
          (item) => item.publish_recommended,
        )) {
          await this.data.assertEvidenceEligible(proposal.evidence_json);
          await this.autoApprove(actor.id, proposal);
        }
        await this.data.markRunCompletedWhenSettled(run.id);
      } else {
        await this.data.updateRun(run.id, {
          status: stored.length ? 'READY' : 'COMPLETED',
          failure_code: null,
        });
      }
      return mapRun(await this.data.getRun(run.id));
    } catch (error) {
      await this.data
        .updateRun(run.id, {
          status: 'FAILED',
          failure_code: 'AI_SYNTHESIS_FAILED',
        })
        .catch(() => undefined);
      throw error;
    }
  }

  async getRun(request: Request, runId: string) {
    await this.auth.requireAdmin(request);
    return mapRun(await this.data.getRun(runId));
  }

  async listProposals(request: Request, runId: string) {
    await this.auth.requireAdmin(request);
    await this.data.getRun(runId);
    return (await this.data.listProposals(runId)).map(mapProposal);
  }

  async reviewProposal(
    request: Request,
    proposalId: string,
    dto: ReviewSkillSynthesisProposalDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    const proposal = await this.data.getProposal(proposalId);
    if (proposal.status === 'PUBLISHED') return mapProposal(proposal);
    if (
      proposal.status === 'REJECTED' &&
      dto.decision === SkillSynthesisReviewDecision.APPROVE
    ) {
      throw new BadRequestException('REJECTED_SYNTHESIS_PROPOSAL');
    }
    const reviewedAt = new Date().toISOString();
    if (dto.decision === SkillSynthesisReviewDecision.REJECT) {
      if (proposal.status === 'REJECTED') return mapProposal(proposal);
      const rejected = await this.data.updateProposal(proposal.id, {
        status: 'REJECTED',
        reviewed_by_user_id: actor.id,
        reviewed_at: reviewedAt,
        review_note: dto.note ?? null,
      });
      await this.data.markRunCompletedWhenSettled(proposal.run_id);
      return mapProposal(rejected);
    }

    await this.data.assertEvidenceEligible(proposal.evidence_json);

    const approved = await this.data.updateProposal(proposal.id, {
      status: 'APPROVED',
      reviewed_by_user_id: actor.id,
      reviewed_at: reviewedAt,
      review_note: dto.note ?? null,
    });
    await this.data.audit(
      actor.id,
      'correction_learning.proposal_approved',
      proposal.id,
      auditMetadata(proposal),
    );
    const result =
      proposal.proposal_type === 'NO_CHANGE'
        ? approved
        : await this.publishProposal(actor.id, {
            ...proposal,
            status: 'APPROVED',
          });
    await this.data.markRunCompletedWhenSettled(proposal.run_id);
    return mapProposal(result);
  }

  private async autoApprove(
    actorId: string,
    proposal: SkillSynthesisProposalRow,
  ) {
    const reviewedAt = new Date().toISOString();
    const autoApproved = await this.data.updateProposal(proposal.id, {
      status: 'AUTO_APPROVED',
      reviewed_by_user_id: actorId,
      reviewed_at: reviewedAt,
      ai_decision_json: {
        publishRecommended: true,
        authorityScope: 'ONE_SYNTHESIS_RUN',
      },
    });
    await this.data.audit(
      actorId,
      'correction_learning.proposal_auto_approved',
      proposal.id,
      auditMetadata(proposal),
    );
    if (proposal.proposal_type === 'NO_CHANGE') return autoApproved;
    return this.publishProposal(actorId, {
      ...proposal,
      status: 'AUTO_APPROVED',
    });
  }

  private async publishProposal(
    actorId: string,
    proposal: SkillSynthesisProposalRow,
  ) {
    if (proposal.status === 'PUBLISHED') return proposal;
    const bundle = proposal.proposed_bundle_json as {
      slug: string;
      name: string;
      description: string;
      instructionMd: string;
      category: string;
      tags: string[];
      retrieval: Record<string, unknown>;
      sourceRef: string;
      sourceHash: string;
    } | null;
    if (!bundle)
      throw new BadRequestException('SYNTHESIS_SKILL_BUNDLE_MISSING');

    try {
      let skillId: string | undefined;
      let expectedVersion = 0;
      if (proposal.proposal_type === 'IMPROVE_SKILL') {
        const current = await this.skills.getActiveSystemSkill(
          proposal.target_skill_id!,
        );
        if (current.version !== proposal.expected_skill_version) {
          return this.markConflict(proposal);
        }
        skillId = current.id;
        expectedVersion = proposal.expected_skill_version!;
      }
      const published = await this.skills.createVersion({
        ...bundle,
        ...(skillId ? { skillId } : {}),
        projectId: null,
        expectedVersion,
        actorId,
      });
      const updated = await this.data.updateProposal(proposal.id, {
        status: 'PUBLISHED',
        published_skill_id: published.id,
      });
      await this.data.audit(
        actorId,
        'correction_learning.skill_published',
        proposal.id,
        {
          ...auditMetadata(proposal),
          publishedSkillId: published.id,
          publishedVersion: published.version,
        },
      );
      return updated;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        /SKILL_VERSION_CONFLICT|SKILL_NAME_CONFLICT|not found/iu.test(message)
      ) {
        return this.markConflict(proposal);
      }
      throw error;
    }
  }

  private markConflict(proposal: SkillSynthesisProposalRow) {
    return this.data.updateProposal(proposal.id, { status: 'CONFLICT' });
  }
}

function auditMetadata(proposal: SkillSynthesisProposalRow) {
  return {
    runId: proposal.run_id,
    proposalType: proposal.proposal_type,
    targetSkillId: proposal.target_skill_id,
    expectedVersion: proposal.expected_skill_version,
    evidenceIds: proposal.evidence_json,
  };
}

function mapRun(row: SkillSynthesisRunRow) {
  return {
    id: row.id,
    requestedByUserId: row.requested_by_user_id,
    selection: row.selection_json,
    provider: row.provider,
    model: row.model,
    executionMode: row.execution_mode,
    billingProjectId: row.billing_project_id,
    approvalPolicy: row.approval_policy,
    status: row.status,
    aiAuthorityGrantedByUserId: row.ai_authority_granted_by_user_id,
    aiAuthorityGrantedAt: row.ai_authority_granted_at,
    failureCode: row.failure_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapProposal(row: SkillSynthesisProposalRow) {
  return {
    id: row.id,
    runId: row.run_id,
    proposalType: row.proposal_type,
    targetSkillId: row.target_skill_id,
    expectedVersion: row.expected_skill_version,
    bundle: row.proposed_bundle_json,
    evidenceIds: row.evidence_json,
    rationale: row.rationale,
    publishRecommended: row.publish_recommended,
    status: row.status,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    aiDecision: row.ai_decision_json,
    publishedSkillId: row.published_skill_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
