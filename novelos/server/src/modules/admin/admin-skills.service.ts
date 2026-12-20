import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AdminSkillQueryDto } from '@server/root/modules/admin/dto/admin-skill-query.dto';
import type { ReviewAdminSkillPromotionDto } from '@server/root/modules/admin/dto/review-admin-skill-promotion.dto';
import {
  AdminSkillsDataAccess,
  type AdminSkillRow,
} from '@server/root/modules/admin/infrastructure/data-access/admin-skills.data-access';
import type { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';
import type { CloneArchivedSkillDto } from '@server/root/modules/admin/dto/clone-archived-skill.dto';
import type { CreateProjectSkillVersionDto } from '@server/root/modules/story-workflow/dto/create-project-skill-version.dto';
import { validateProjectSkillBundle } from '@server/root/modules/story-workflow/project-skill-bundle';

type AdminCreateSkillDto = CreateProjectSkillDto & {
  projectId?: string | null;
};

@Injectable()
export class AdminSkillsService {
  constructor(
    private readonly auth: AuthService,
    private readonly data: AdminSkillsDataAccess,
  ) {}

  async list(request: Request, filters: AdminSkillQueryDto) {
    await this.auth.requireAdmin(request);
    return (await this.data.list(filters)).map(mapAdminSkill);
  }

  async detail(request: Request, skillId: string) {
    await this.auth.requireAdmin(request);
    const detail = await this.data.getDetail(skillId);
    return {
      skill: mapAdminSkill(detail.skill),
      versions: detail.versions.map(mapAdminSkill),
      credential: detail.credential
        ? {
            id: detail.credential.id,
            label: detail.credential.label,
            openId: detail.credential.open_id,
            tokenPrefix: detail.credential.token_prefix,
          }
        : null,
      promotionNotes: detail.promotionNotes ?? [],
      systemCollision: detail.systemCollision
        ? {
            id: detail.systemCollision.id,
            version: detail.systemCollision.version,
            sourceRef: detail.systemCollision.source_ref,
          }
        : null,
    };
  }

  async create(request: Request, dto: AdminCreateSkillDto) {
    const actor = await this.auth.requireAdmin(request);
    const projectId = this.optionalProjectId(dto.projectId);
    const bundle = validateProjectSkillBundle(dto);
    const row = await this.data.createVersion({
      ...bundle,
      projectId,
      expectedVersion: 0,
      actorId: actor.id,
    });
    await this.data.audit(actor.id, 'admin_skill.create', row, {
      scope: projectId ? 'PROJECT' : 'SYSTEM',
    });
    return mapAdminSkill(row);
  }

  async version(
    request: Request,
    skillId: string,
    dto: CreateProjectSkillVersionDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    const current = await this.data.getDetail(skillId);
    const bundle = validateProjectSkillBundle(dto);
    const row = await this.data.createVersion({
      ...bundle,
      skillId,
      projectId: current.skill.project_id,
      expectedVersion: this.expectedVersion(dto.expectedVersion),
      actorId: actor.id,
    });
    await this.data.audit(actor.id, 'admin_skill.version', row, {
      fromSkillId: current.skill.id,
      fromVersion: current.skill.version,
      scope: current.skill.project_id ? 'PROJECT' : 'SYSTEM',
    });
    return mapAdminSkill(row);
  }

  async reviewPromotion(
    request: Request,
    skillId: string,
    dto: ReviewAdminSkillPromotionDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    const before = await this.data.getDetail(skillId);
    const row = await this.data.updatePromotion(
      skillId,
      dto.decision,
      actor.id,
    );
    await this.data.audit(
      actor.id,
      `admin_project_skill.promotion_${promotionAction(dto.decision)}`,
      row,
      {
        note: dto.note ?? null,
        promotionStatus: dto.decision,
        projectId: before.skill.project_id,
        promotedToGlobal: dto.decision === 'APPROVED_FOR_SYSTEM',
      },
    );
    return mapAdminSkill(row);
  }

  async archive(request: Request, skillId: string) {
    const actor = await this.auth.requireAdmin(request);
    const row = await this.data.archive(skillId);
    await this.data.audit(actor.id, 'admin_project_skill.archive', row, {});
    return mapAdminSkill(row);
  }

  async restore(request: Request, skillId: string) {
    const actor = await this.auth.requireAdmin(request);
    const row = await this.data.restore(skillId);
    await this.data.audit(actor.id, 'admin_project_skill.restore', row, {
      projectId: row.project_id,
      preservedVersion: row.version,
    });
    return mapAdminSkill(row);
  }

  async cloneArchived(
    request: Request,
    skillId: string,
    dto: CloneArchivedSkillDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    const source = (await this.data.getDetail(skillId)).skill;
    if (!source.project_id || source.status !== 'ARCHIVED')
      throw new BadRequestException(
        'Only archived PROJECT skills can be cloned',
      );

    // Build a new identity while retaining the archived instruction body verbatim.
    // Legacy indexes may omit current retrieval fields; supply safe outline aliases.
    const original = source.retrieval_json?.indexing;
    const index =
      original && typeof original === 'object' && !Array.isArray(original)
        ? (original as Record<string, unknown>)
        : {};
    const strings = (key: string, fallback: string[]) =>
      Array.isArray(index[key])
        ? (index[key] as unknown[]).filter(
            (value): value is string => typeof value === 'string',
          )
        : fallback;
    const bundle = validateProjectSkillBundle({
      name: dto.name,
      description: source.description,
      instructionMd: source.instruction_md ?? '',
      indexing: {
        category: source.category,
        keywords: strings('keywords', [source.slug]),
        triggerPhrases: strings('triggerPhrases', ['dàn ý Demo Story']),
        negativeTriggers: strings('negativeTriggers', []),
        taskTypes: strings('taskTypes', [
          'outline_edit',
          'outline_generation',
          'create_outline_proposal',
          'outline_revision',
          'outline_regeneration',
          'outline_rewrite',
        ]),
        writingFacets: strings('writingFacets', []),
      },
    });
    // A new row is created; source ID, revision, text and ARCHIVED status are unchanged.
    const row = await this.data.createVersion({
      ...bundle,
      projectId: source.project_id,
      expectedVersion: 0,
      actorId: actor.id,
    });
    await this.data.audit(actor.id, 'admin_project_skill.clone_archived', row, {
      sourceSkillId: source.id,
      sourceVersion: source.version,
      sourceStatus: source.status,
      targetProjectId: source.project_id,
    });
    return mapAdminSkill(row);
  }

  async preparePromotionPackage(request: Request, skillId: string) {
    await this.auth.requireAdmin(request);
    const detail = await this.data.getDetail(skillId);
    const skill = detail.skill;
    return {
      skillId: skill.id,
      suggestedDestination: `novelos/skills/${skill.slug}/SKILL.md`,
      collision: detail.systemCollision,
      files: {
        'SKILL.md': skillMarkdown(skill),
        'skill.index.json': `${JSON.stringify(skill.retrieval_json, null, 2)}\n`,
        'provenance.json': `${JSON.stringify({ projectId: skill.project_id, project: skill.project, sourceSkillId: skill.id, version: skill.version, sourceRef: skill.source_ref, sourceHash: skill.source_hash, createdByType: skill.created_by_type }, null, 2)}\n`,
      },
      note: detail.systemCollision
        ? 'SYSTEM_SLUG_COLLISION_REQUIRES_MANUAL_MERGE'
        : 'RUN_REPOSITORY_SKILL_AUDITS_BEFORE_PROMOTION',
    };
  }

  private optionalProjectId(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null;
    if (
      typeof value !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
        value,
      )
    ) {
      throw new BadRequestException('projectId must be a UUID');
    }
    return value;
  }

  private expectedVersion(value: unknown): number {
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 2147483646
    ) {
      throw new BadRequestException(
        'expectedVersion must be a positive integer',
      );
    }
    return value;
  }
}

function promotionAction(status: string) {
  if (status === 'APPROVED_FOR_SYSTEM') return 'approve';
  if (status === 'REJECTED') return 'reject';
  return 'candidate';
}
function skillMarkdown(skill: {
  name: string;
  description: string;
  instruction_md?: string;
}) {
  return `---\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}\n---\n\n${String(skill.instruction_md ?? '').trim()}\n`;
}

export function mapAdminSkill(
  skill: AdminSkillRow & {
    project?: unknown;
    usageCount?: number;
    projectsUsingCount?: number;
    approvalCount?: number;
    rejectionCount?: number;
  },
) {
  const indexing = skill.retrieval_json?.indexing;
  return {
    id: skill.id,
    projectId: skill.project_id,
    project: skill.project ?? null,
    slug: skill.slug,
    name: skill.name,
    description: skill.description,
    category: skill.category,
    status: skill.status,
    version: skill.version,
    ...(skill.instruction_md === undefined
      ? {}
      : { instructionMd: skill.instruction_md }),
    indexing:
      indexing && typeof indexing === 'object' && !Array.isArray(indexing)
        ? indexing
        : {},
    tags: skill.tags,
    priority: skill.priority,
    sourceRef: skill.source_ref,
    sourceHash: skill.source_hash,
    createdByType: skill.created_by_type,
    promotionStatus: skill.promotion_status,
    createdAt: skill.created_at,
    updatedAt: skill.updated_at,
    usageCount: skill.usageCount ?? 0,
    projectsUsingCount: skill.projectsUsingCount ?? 0,
    approvalCount: skill.approvalCount ?? 0,
    rejectionCount: skill.rejectionCount ?? 0,
  };
}
