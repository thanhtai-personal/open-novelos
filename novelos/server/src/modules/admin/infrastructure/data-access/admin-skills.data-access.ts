import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';

export type AdminSkillRow = {
  id: string;
  project_id: string | null;
  slug: string;
  name: string;
  description: string;
  category: string;
  status: string;
  version: number;
  instruction_md?: string;
  retrieval_json: Record<string, unknown>;
  tags: string[];
  priority: number;
  source_ref: string | null;
  source_hash: string | null;
  created_by_type: string;
  created_by_gpt_credential_id: string | null;
  promotion_status: string;
  created_at: string;
  updated_at: string;
};
type AdminSystemSkillCollisionRow = {
  id: string;
  version: number;
  source_ref: string | null;
};
type AdminProjectSummaryRow = {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string | null;
};
type AdminSkillUsageRow = {
  resource_id: string;
  project_id: string;
  review_outcome: string | null;
};

type AdminSkillLoadRow = {
  resource_id: string;
  project_id: string;
};
type AdminSkillFeedbackRow = { resource_id: string; effect: string };

export type AdminSkillListFilters = {
  projectId?: string;
  ownerUserId?: string;
  category?: string;
  language?: string;
  genre?: string;
  runtimeStage?: string;
  status?: string;
  promotionStatus?: string;
  createdByType?: string;
  updatedFrom?: string;
  updatedTo?: string;
};

const CATALOG_FIELDS =
  'id,project_id,slug,name,description,category,status,version,retrieval_json,tags,priority,source_ref,source_hash,created_by_type,created_by_gpt_credential_id,promotion_status,created_at,updated_at';
const DETAIL_FIELDS = `${CATALOG_FIELDS},instruction_md`;

@Injectable()
export class AdminSkillsDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async list(filters: AdminSkillListFilters, scopeOwnerUserId?: string) {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = scopeOwnerUserId ?? filters.ownerUserId;
    let projectIds: string[] | null = null;

    if (ownerUserId) {
      const projects = await this.authRepository.listWorkspaceProjects(
        ownerUserId,
        false,
      );
      projectIds = projects
        .filter(
          (project) => !filters.projectId || project.id === filters.projectId,
        )
        .map((project) => project.id);
      if (!projectIds.length) return [];
    }

    let query = client.from('story_skills').select(CATALOG_FIELDS);
    if (projectIds) query = query.in('project_id', projectIds);
    else if (filters.projectId)
      query = query.eq('project_id', filters.projectId);
    if (filters.category) query = query.eq('category', filters.category);
    if (filters.language)
      query = query.contains('retrieval_json', {
        indexing: { languages: [filters.language] },
      });
    if (filters.genre)
      query = query.contains('retrieval_json', {
        indexing: { genres: [filters.genre] },
      });
    if (filters.runtimeStage)
      query = query.contains('retrieval_json', {
        indexing: { runtimeStages: [filters.runtimeStage] },
      });
    if (filters.status) query = query.eq('status', filters.status);
    else query = query.neq('status', 'ARCHIVED');
    if (filters.promotionStatus)
      query = query.eq('promotion_status', filters.promotionStatus);
    if (filters.createdByType)
      query = query.eq('created_by_type', filters.createdByType);
    if (filters.updatedFrom)
      query = query.gte('updated_at', `${filters.updatedFrom}T00:00:00.000Z`);
    if (filters.updatedTo)
      query = query.lte('updated_at', `${filters.updatedTo}T23:59:59.999Z`);
    const { data, error } = await query
      .order('updated_at', { ascending: false })
      .limit(500)
      .returns<AdminSkillRow[]>();
    if (error) throw new BadRequestException(error.message);
    return this.enrich(data ?? []);
  }

  async getDetail(skillId: string, scopeOwnerUserId?: string) {
    const client = this.supabase.createServiceRoleClient();
    const current = await client
      .from('story_skills')
      .select(DETAIL_FIELDS)
      .eq('id', skillId)
      .maybeSingle<AdminSkillRow>();
    if (current.error) throw new BadRequestException(current.error.message);
    if (!current.data) throw new NotFoundException('Skill was not found');
    const skill = current.data;

    let project: AdminProjectSummaryRow | null = null;
    if (skill.project_id) {
      project = await this.authRepository.getProjectOwner(skill.project_id);
      if (
        !project ||
        (scopeOwnerUserId && project.owner_user_id !== scopeOwnerUserId)
      )
        throw new NotFoundException('Project skill was not found');
    } else if (scopeOwnerUserId) {
      throw new NotFoundException('Project skill was not found');
    }

    const versionsQuery = client
      .from('story_skills')
      .select(CATALOG_FIELDS)
      .eq('slug', skill.slug)
      .order('version', { ascending: false });
    const scopedVersionsQuery = skill.project_id
      ? versionsQuery.eq('project_id', skill.project_id)
      : versionsQuery.is('project_id', null);
    const [
      versions,
      credential,
      collision,
      promotionNotes,
      usageRows,
      feedbackRows,
    ] = await Promise.all([
      scopedVersionsQuery.returns<AdminSkillRow[]>(),
      skill.created_by_gpt_credential_id
        ? this.authRepository
            .getPublisherCredentialSummary(skill.created_by_gpt_credential_id)
            .then((data) => ({ data, error: null }))
        : Promise.resolve({ data: null, error: null }),
      skill.project_id
        ? client
            .from('story_skills')
            .select('id,version,source_ref')
            .is('project_id', null)
            .eq('slug', skill.slug)
            .eq('status', 'ACTIVE')
            .order('version', { ascending: false })
            .limit(1)
            .maybeSingle<AdminSystemSkillCollisionRow>()
        : Promise.resolve({ data: null, error: null }),
      this.authRepository
        .listAuditLogEntityNotes('project_skill', skill.id, 'promotion', 50)
        .then((data) => ({ data, error: null })),
      this.listUsageRows([skill.id]),
      this.listFeedbackRows([skill.id]),
    ]);
    const failure =
      versions.error ??
      credential.error ??
      collision.error ??
      promotionNotes.error;
    if (failure) throw new BadRequestException(failure.message);
    const enrichedSkill = {
      ...skill,
      project,
      usageCount: usageRows.length,
      projectsUsingCount: new Set(
        usageRows.map((item) => item.project_id).filter(Boolean),
      ).size,
      approvalCount:
        usageRows.filter((item) => item.review_outcome === 'APPROVED').length +
        feedbackRows.filter((item) => item.effect === 'POSITIVE').length,
      rejectionCount:
        usageRows.filter((item) => item.review_outcome === 'REJECTED').length +
        feedbackRows.filter((item) => item.effect === 'NEGATIVE').length,
    };
    return {
      skill: enrichedSkill,
      versions: versions.data ?? [],
      credential: credential.data,
      systemCollision: collision.data,
      promotionNotes: promotionNotes.data ?? [],
    };
  }

  async listActiveSystemSkills() {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_skills')
      .select(DETAIL_FIELDS)
      .is('project_id', null)
      .eq('status', 'ACTIVE')
      .order('slug', { ascending: true })
      .order('version', { ascending: false })
      .returns<AdminSkillRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async getActiveSystemSkill(targetSkillId: string) {
    const client = this.supabase.createServiceRoleClient();
    const target = await client
      .from('story_skills')
      .select('id,slug,project_id')
      .eq('id', targetSkillId)
      .is('project_id', null)
      .maybeSingle<{ id: string; slug: string; project_id: null }>();
    if (target.error) throw new BadRequestException(target.error.message);
    if (!target.data) throw new NotFoundException('System skill was not found');
    const current = await client
      .from('story_skills')
      .select(DETAIL_FIELDS)
      .is('project_id', null)
      .eq('slug', target.data.slug)
      .eq('status', 'ACTIVE')
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle<AdminSkillRow>();
    if (current.error) throw new BadRequestException(current.error.message);
    if (!current.data)
      throw new NotFoundException('Active system skill was not found');
    return current.data;
  }

  async createVersion(input: {
    skillId?: string;
    expectedVersion: number;
    projectId: string | null;
    slug: string;
    name: string;
    description: string;
    instructionMd: string;
    category: string;
    tags: string[];
    retrieval: Record<string, unknown>;
    sourceRef: string;
    sourceHash: string;
    actorId: string;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('create_admin_skill_version', {
      p_skill_id: input.skillId ?? null,
      p_expected_version: input.expectedVersion,
      p_project_id: input.projectId,
      p_slug: input.slug,
      p_name: input.name,
      p_description: input.description,
      p_instruction_md: input.instructionMd,
      p_category: input.category,
      p_tags: input.tags,
      p_retrieval_json: input.retrieval,
      p_source_ref: input.sourceRef,
      p_source_hash: input.sourceHash,
      p_actor_id: input.actorId,
    });
    if (error) throw new BadRequestException(error.message);
    return data as AdminSkillRow;
  }

  async updatePromotion(skillId: string, status: string, reviewerId: string) {
    const client = this.supabase.createServiceRoleClient();
    const update: Record<string, unknown> = {
      promotion_status: status,
      promotion_reviewed_by_user_id: reviewerId,
      promotion_reviewed_at: new Date().toISOString(),
    };
    if (status === 'APPROVED_FOR_SYSTEM') {
      update.project_id = null;
      update.created_by_type = 'ADMIN_PROMOTION';
    }
    const { data, error } = await client
      .from('story_skills')
      .update(update)
      .eq('id', skillId)
      .eq('status', 'ACTIVE')
      .not('project_id', 'is', null)
      .select(DETAIL_FIELDS)
      .maybeSingle<AdminSkillRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Project skill was not found');
    return data;
  }

  async archive(skillId: string) {
    const client = this.supabase.createServiceRoleClient();
    const now = new Date().toISOString();
    const { data, error } = await client
      .from('story_skills')
      .update({ status: 'ARCHIVED', sync_deleted_at: now })
      .eq('id', skillId)
      .eq('status', 'ACTIVE')
      .not('project_id', 'is', null)
      .select(DETAIL_FIELDS)
      .maybeSingle<AdminSkillRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Project skill was not found');
    return data;
  }

  async restore(skillId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data: archived, error: lookupError } = await client
      .from('story_skills')
      .select('id,project_id,slug,status')
      .eq('id', skillId)
      .eq('status', 'ARCHIVED')
      .not('project_id', 'is', null)
      .maybeSingle<{
        id: string;
        project_id: string;
        slug: string;
        status: string;
      }>();
    if (lookupError) throw new BadRequestException(lookupError.message);
    if (!archived)
      throw new NotFoundException('Archived project skill was not found');
    const { data: active, error: activeError } = await client
      .from('story_skills')
      .select('id')
      .eq('project_id', archived.project_id)
      .eq('slug', archived.slug)
      .eq('status', 'ACTIVE')
      .limit(1);
    if (activeError) throw new BadRequestException(activeError.message);
    if (active?.length)
      throw new BadRequestException(
        'An active project skill already exists with this slug',
      );
    // Restore the original archived instructions and identity without promotion.
    const { data, error } = await client
      .from('story_skills')
      .update({ status: 'ACTIVE', sync_deleted_at: null })
      .eq('id', skillId)
      .eq('project_id', archived.project_id)
      .eq('status', 'ARCHIVED')
      .select(DETAIL_FIELDS)
      .maybeSingle<AdminSkillRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data)
      throw new NotFoundException('Archived project skill was not found');
    return data;
  }

  async audit(
    actorId: string,
    action: string,
    row: AdminSkillRow,
    metadata: Record<string, unknown>,
  ) {
    const payload = {
      projectId: row.project_id,
      slug: row.slug,
      version: row.version,
      ...metadata,
    };
    try {
      await this.authRepository.recordAuditLog(
        actorId,
        action,
        'project_skill',
        row.id,
        payload,
      );
    } catch {
      throw new BadRequestException('Could not record skill audit event');
    }
    return;
  }

  private async enrich(rows: AdminSkillRow[]) {
    if (!rows.length) return [];
    const projectIds = [
      ...new Set(
        rows
          .map((row) => row.project_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const skillIds = rows.map((row) => row.id);
    const [projects, usages, feedback, loadEvents] = await Promise.all([
      this.authRepository
        .listProjectSummariesByIds(projectIds)
        .then((data) => ({
          data,
          error: null,
        })),
      this.listUsageRows(skillIds),
      this.listFeedbackRows(skillIds),
      this.listLoadEventRows(skillIds),
    ]);
    const projectMap = new Map(
      (projects.data ?? []).map((row) => [row.id, row]),
    );
    const usageById = new Map<string, AdminSkillUsageRow[]>();
    const feedbackById = new Map<string, AdminSkillFeedbackRow[]>();
    const loadById = new Map<string, AdminSkillLoadRow[]>();
    for (const item of usages) {
      const bucket = usageById.get(item.resource_id) ?? [];
      bucket.push(item);
      usageById.set(item.resource_id, bucket);
    }
    for (const item of feedback) {
      const bucket = feedbackById.get(item.resource_id) ?? [];
      bucket.push(item);
      feedbackById.set(item.resource_id, bucket);
    }
    for (const item of loadEvents) {
      const bucket = loadById.get(item.resource_id) ?? [];
      bucket.push(item);
      loadById.set(item.resource_id, bucket);
    }
    return rows.map((row) => {
      const skillUsage = usageById.get(row.id) ?? [];
      const skillFeedback = feedbackById.get(row.id) ?? [];
      // A skill load (LOADED event) is a real use: the agent read the skill
      // to guide its work. Artifact-attached usage rows are only created when
      // a client declares usedResources in a proposal DTO, which most clients
      // never do, so counting usage rows alone leaves every skill at 0.
      const skillLoads = loadById.get(row.id) ?? [];
      return {
        ...row,
        project: row.project_id
          ? (projectMap.get(row.project_id) ?? null)
          : null,
        usageCount: skillUsage.length + skillLoads.length,
        projectsUsingCount: new Set(
          [...skillUsage, ...skillLoads]
            .map((item) => item.project_id)
            .filter(Boolean),
        ).size,
        approvalCount:
          skillUsage.filter((item) => item.review_outcome === 'APPROVED')
            .length +
          skillFeedback.filter((item) => item.effect === 'POSITIVE').length,
        rejectionCount:
          skillUsage.filter((item) => item.review_outcome === 'REJECTED')
            .length +
          skillFeedback.filter((item) => item.effect === 'NEGATIVE').length,
      };
    });
  }

  private async listUsageRows(
    skillIds: string[],
  ): Promise<AdminSkillUsageRow[]> {
    return this.listResourceRows<AdminSkillUsageRow>(
      'story_resource_usage',
      'resource_id,project_id,review_outcome',
      'SKILL',
      skillIds,
    );
  }

  private async listFeedbackRows(
    skillIds: string[],
  ): Promise<AdminSkillFeedbackRow[]> {
    return this.listResourceRows<AdminSkillFeedbackRow>(
      'story_resource_feedback',
      'resource_id,effect',
      'SKILL',
      skillIds,
    );
  }

  private async listLoadEventRows(
    skillIds: string[],
  ): Promise<AdminSkillLoadRow[]> {
    return this.listResourceRows<AdminSkillLoadRow>(
      'story_resource_events',
      'resource_id,project_id',
      'SKILL',
      skillIds,
      'LOADED',
    );
  }

  private async listResourceRows<T>(
    table:
      | 'story_resource_usage'
      | 'story_resource_feedback'
      | 'story_resource_events',
    fields: string,
    resourceType: 'SKILL',
    resourceIds: string[],
    eventType?: string,
  ): Promise<T[]> {
    if (!resourceIds.length) return [];
    const client = this.supabase.createServiceRoleClient();
    const rows: T[] = [];
    const pageSize = 500;
    for (let idOffset = 0; idOffset < resourceIds.length; idOffset += 100) {
      const idPage = resourceIds.slice(idOffset, idOffset + 100);
      for (let rowOffset = 0; ; rowOffset += pageSize) {
        let query = client
          .from(table)
          .select(fields)
          .eq('resource_type', resourceType)
          .in('resource_id', idPage);
        if (eventType) query = query.eq('event_type', eventType);
        const { data, error } = await query
          .order('id', { ascending: true })
          .range(rowOffset, rowOffset + pageSize - 1)
          .returns<T[]>();
        if (error) throw new BadRequestException(error.message);
        const page = data ?? [];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
    }
    return rows;
  }
}
