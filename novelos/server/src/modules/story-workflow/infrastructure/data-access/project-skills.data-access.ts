import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

export type ProjectSkillMutationRow = {
  id: string;
  project_id: string;
  slug: string;
  name: string;
  description: string;
  domain: string;
  category: string;
  status: string;
  version: number;
  retrieval_json: Record<string, unknown>;
  tags: string[];
  priority: number;
  source_ref: string;
  source_hash: string;
  created_by_type: string;
  promotion_status: string;
  updated_at: string;
};

const MUTATION_FIELDS =
  'id,project_id,slug,name,description,domain,category,status,version,retrieval_json,tags,priority,source_ref,source_hash,created_by_type,promotion_status,updated_at';

type ProjectSkillRpcResult = {
  data: ProjectSkillMutationRow;
  error: { message?: string | null; code?: string | null } | null;
};

@Injectable()
export class ProjectSkillsDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async createVersion(input: {
    projectId: string;
    skillId?: string;
    expectedVersion: number;
    slug: string;
    name: string;
    description: string;
    instructionMd: string;
    category: string;
    tags: string[];
    retrieval: Record<string, unknown>;
    sourceRef: string;
    sourceHash: string;
    userId: string;
    credentialId: string | null;
  }): Promise<ProjectSkillMutationRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('create_project_skill_version', {
      p_project_id: input.projectId,
      p_skill_id: input.skillId ?? null,
      p_expected_version: input.expectedVersion,
      p_slug: input.slug,
      p_name: input.name,
      p_description: input.description,
      p_instruction_md: input.instructionMd,
      p_category: input.category,
      p_tags: input.tags,
      p_retrieval_json: input.retrieval,
      p_source_ref: input.sourceRef,
      p_source_hash: input.sourceHash,
      p_user_id: input.userId,
      p_credential_id: input.credentialId,
    })) as ProjectSkillRpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async archive(
    projectId: string,
    skillId: string,
  ): Promise<ProjectSkillMutationRow | null> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_skills')
      .update({ status: 'ARCHIVED', sync_deleted_at: new Date().toISOString() })
      .eq('id', skillId)
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .select(MUTATION_FIELDS)
      .maybeSingle<ProjectSkillMutationRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async requestPromotion(
    projectId: string,
    skillId: string,
  ): Promise<ProjectSkillMutationRow | null> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_skills')
      .update({ promotion_status: 'CANDIDATE' })
      .eq('id', skillId)
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .select(MUTATION_FIELDS)
      .maybeSingle<ProjectSkillMutationRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async audit(
    actorId: string,
    action: string,
    row: ProjectSkillMutationRow,
    credentialId: string | null,
    metadata: Record<string, unknown> = {},
  ) {
    const payload = {
      projectId: row.project_id,
      credentialId,
      slug: row.slug,
      toVersion: row.version,
      sourceHash: row.source_hash,
      ...metadata,
    };
    try {
      await this.authRepository.recordAuditLog(
        actorId,
        action,
        'project_skill',
        row.id,
        payload,
        { projectId: row.project_id },
      );
    } catch (error) {
      throw mapStoryDatabaseError(error);
    }
    return;
  }
}
