import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import type { AdminCorrectionExperienceQueryDto } from '@server/root/modules/admin/dto/admin-correction-experience-query.dto';

export type AdminCorrectionExperienceRow = {
  id: string;
  project_id: string;
  author_user_id: string;
  request_id: string;
  task_type: string;
  document_kind: string;
  source_ref: string | null;
  provider: string | null;
  model: string | null;
  author_prompt?: string;
  analysis_json: Record<string, unknown> | null;
  change_set_json?: Array<Record<string, unknown>> | null;
  capture_status: string;
  is_truncated: boolean;
  failure_code: string | null;
  created_at: string;
  updated_at: string;
};

export type SkillSynthesisRunRow = {
  id: string;
  requested_by_user_id: string;
  selection_json: Record<string, unknown>;
  provider: string | null;
  model: string | null;
  execution_mode: string | null;
  billing_project_id: string | null;
  approval_policy: 'MANUAL' | 'AI_ALLOWED';
  status: 'PENDING' | 'RUNNING' | 'READY' | 'COMPLETED' | 'FAILED';
  ai_authority_granted_by_user_id: string | null;
  ai_authority_granted_at: string | null;
  failure_code: string | null;
  created_at: string;
  updated_at: string;
};

export type SkillSynthesisProposalRow = {
  id: string;
  run_id: string;
  proposal_type: 'CREATE_SKILL' | 'IMPROVE_SKILL' | 'NO_CHANGE';
  target_skill_id: string | null;
  expected_skill_version: number | null;
  proposed_bundle_json: Record<string, unknown> | null;
  evidence_json: string[];
  rationale: string;
  publish_recommended: boolean;
  status:
    | 'DRAFT'
    | 'APPROVED'
    | 'REJECTED'
    | 'AUTO_APPROVED'
    | 'PUBLISHED'
    | 'CONFLICT';
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  ai_decision_json: Record<string, unknown> | null;
  published_skill_id: string | null;
  created_at: string;
  updated_at: string;
};

const CATALOG_FIELDS = [
  'id',
  'project_id',
  'author_user_id',
  'request_id',
  'task_type',
  'document_kind',
  'source_ref',
  'provider',
  'model',
  'analysis_json',
  'capture_status',
  'is_truncated',
  'failure_code',
  'created_at',
  'updated_at',
].join(',');
const DETAIL_FIELDS = `${CATALOG_FIELDS},author_prompt,change_set_json`;

@Injectable()
export class AdminCorrectionLearningDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listExperiences(filters: AdminCorrectionExperienceQueryDto) {
    const page = filters.page ?? 1;
    const pageSize = Math.min(filters.pageSize ?? 25, 100);
    const from = (page - 1) * pageSize;
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('story_correction_experiences')
      .select(
        `${CATALOG_FIELDS},projects!inner(ai_supporter_learning_enabled)`,
        { count: 'exact' },
      )
      .eq('projects.ai_supporter_learning_enabled', true);
    if (filters.projectId) query = query.eq('project_id', filters.projectId);
    if (filters.authorUserId)
      query = query.eq('author_user_id', filters.authorUserId);
    if (filters.captureStatus)
      query = query.eq('capture_status', filters.captureStatus);
    if (filters.issueType)
      query = query.contains('analysis_json', {
        issueTypes: [filters.issueType],
      });
    if (filters.provider) query = query.eq('provider', filters.provider);
    if (filters.model) query = query.eq('model', filters.model);
    if (filters.createdFrom)
      query = query.gte('created_at', filters.createdFrom);
    if (filters.createdTo) query = query.lte('created_at', filters.createdTo);
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + pageSize - 1)
      .returns<AdminCorrectionExperienceRow[]>();
    if (error) throw new BadRequestException(error.message);
    return { items: data ?? [], page, pageSize, total: count ?? 0 };
  }

  async getExperience(experienceId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_correction_experiences')
      .select(`${DETAIL_FIELDS},projects!inner(ai_supporter_learning_enabled)`)
      .eq('projects.ai_supporter_learning_enabled', true)
      .eq('id', experienceId)
      .maybeSingle<AdminCorrectionExperienceRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data)
      throw new NotFoundException('Correction experience was not found');
    return data;
  }

  async createSynthesisRun(input: {
    requestedByUserId: string;
    experienceIds: string[];
    selection: Record<string, unknown>;
    provider: string;
    model: string;
    executionMode: string;
    billingProjectId: string | null;
    approvalPolicy: 'MANUAL' | 'AI_ALLOWED';
  }) {
    const client = this.supabase.createServiceRoleClient();
    const response = (await client.rpc('create_skill_synthesis_run', {
      p_requested_by_user_id: input.requestedByUserId,
      p_experience_ids: input.experienceIds,
      p_selection_json: input.selection,
      p_provider: input.provider,
      p_model: input.model,
      p_execution_mode: input.executionMode,
      p_billing_project_id: input.billingProjectId,
      p_approval_policy: input.approvalPolicy,
    })) as unknown as {
      data: unknown;
      error: { message?: string | null } | null;
    };
    if (response.error) {
      throw new BadRequestException(
        response.error.message ?? 'Synthesis run creation failed',
      );
    }
    return response.data as SkillSynthesisRunRow;
  }

  async getRunExperiences(runId: string) {
    const client = this.supabase.createServiceRoleClient();
    const links = await client
      .from('skill_synthesis_run_experiences')
      .select('experience_id')
      .eq('run_id', runId)
      .order('experience_id', { ascending: true })
      .returns<Array<{ experience_id: string }>>();
    if (links.error) throw new BadRequestException(links.error.message);
    const ids = (links.data ?? []).map((link) => link.experience_id);
    if (!ids.length) return [];
    const experiences = await client
      .from('story_correction_experiences')
      .select(`${DETAIL_FIELDS},projects!inner(ai_supporter_learning_enabled)`)
      .eq('projects.ai_supporter_learning_enabled', true)
      .eq('capture_status', 'CAPTURED')
      .in('id', ids)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .returns<AdminCorrectionExperienceRow[]>();
    if (experiences.error)
      throw new BadRequestException(experiences.error.message);
    return (experiences.data ?? []).map((row) => ({
      id: row.id,
      authorPrompt: row.author_prompt ?? '',
      analysis: row.analysis_json,
      changeSet: row.change_set_json ?? null,
      projectId: row.project_id,
      authorUserId: row.author_user_id,
      provider: row.provider,
      model: row.model,
      createdAt: row.created_at,
    }));
  }

  async assertEvidenceEligible(experienceIds: string[]) {
    const uniqueIds = [...new Set(experienceIds)];
    if (!uniqueIds.length)
      throw new BadRequestException('SYNTHESIS_NO_ELIGIBLE_EVIDENCE');
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_correction_experiences')
      .select('id,capture_status,projects!inner(ai_supporter_learning_enabled)')
      .eq('projects.ai_supporter_learning_enabled', true)
      .in('id', uniqueIds)
      .returns<Array<{ id: string; capture_status: string }>>();
    if (error) throw new BadRequestException(error.message);
    if ((data ?? []).length !== uniqueIds.length)
      throw new BadRequestException('SYNTHESIS_EVIDENCE_PROJECT_OPTED_OUT');
    if ((data ?? []).some((row) => row.capture_status !== 'CAPTURED'))
      throw new BadRequestException('SYNTHESIS_EVIDENCE_NOT_CAPTURED');
  }

  async updateRun(
    runId: string,
    update: Partial<Pick<SkillSynthesisRunRow, 'status' | 'failure_code'>>,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_runs')
      .update(update)
      .eq('id', runId)
      .select('*')
      .single<SkillSynthesisRunRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getRun(runId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_runs')
      .select('*')
      .eq('id', runId)
      .maybeSingle<SkillSynthesisRunRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Skill synthesis run was not found');
    return data;
  }

  async insertProposals(
    runId: string,
    proposals: Array<{
      proposalType: SkillSynthesisProposalRow['proposal_type'];
      targetSkillId: string | null;
      expectedVersion: number | null;
      bundle: Record<string, unknown> | null;
      evidenceIds: string[];
      rationale: string;
      publishRecommended: boolean;
      status: SkillSynthesisProposalRow['status'];
    }>,
  ) {
    if (!proposals.length) return [];
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_proposals')
      .insert(
        proposals.map((proposal) => ({
          run_id: runId,
          proposal_type: proposal.proposalType,
          target_skill_id: proposal.targetSkillId,
          expected_skill_version: proposal.expectedVersion,
          proposed_bundle_json: proposal.bundle,
          evidence_json: proposal.evidenceIds,
          rationale: proposal.rationale,
          publish_recommended: proposal.publishRecommended,
          status: proposal.status,
        })),
      )
      .select('*')
      .returns<SkillSynthesisProposalRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async listProposals(runId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_proposals')
      .select('*')
      .eq('run_id', runId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .returns<SkillSynthesisProposalRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async getProposal(proposalId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_proposals')
      .select('*')
      .eq('id', proposalId)
      .maybeSingle<SkillSynthesisProposalRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data)
      throw new NotFoundException('Skill synthesis proposal was not found');
    return data;
  }

  async updateProposal(
    proposalId: string,
    update: Partial<
      Pick<
        SkillSynthesisProposalRow,
        | 'status'
        | 'reviewed_by_user_id'
        | 'reviewed_at'
        | 'review_note'
        | 'ai_decision_json'
        | 'published_skill_id'
      >
    >,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('skill_synthesis_proposals')
      .update(update)
      .eq('id', proposalId)
      .select('*')
      .single<SkillSynthesisProposalRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async markRunCompletedWhenSettled(runId: string) {
    const proposals = await this.listProposals(runId);
    const unsettled = proposals.some(
      (proposal) =>
        proposal.status === 'DRAFT' ||
        (proposal.proposal_type !== 'NO_CHANGE' &&
          ['APPROVED', 'AUTO_APPROVED'].includes(proposal.status)),
    );
    return this.updateRun(runId, {
      status: unsettled ? 'READY' : 'COMPLETED',
      failure_code: null,
    });
  }

  async audit(
    actorId: string,
    action: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ) {
    try {
      await this.authRepository.recordAuditLog(
        actorId,
        action,
        'correction_learning',
        entityId,
        metadata,
      );
    } catch {
      throw new BadRequestException(
        'Could not record correction learning audit event',
      );
    }
    return;
  }
}
